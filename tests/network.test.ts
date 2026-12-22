import test from 'node:test'
import assert from 'node:assert/strict'
import { Network } from '../packages/sim/network/engine.ts'
import { EventQueue } from '../packages/sim/network/events.ts'
import { Measurements, percentile } from '../packages/sim/network/metrics.ts'
import { contracts, Trial } from '../packages/sim/network/missions.ts'
import { defaults, limits, type Config, type Kind, type Link, type Node, type Topology } from '../packages/sim/network/schema.ts'
import { B, cell, key, type Cell } from '../packages/sim/voxel/blocks.ts'
import { createSave, Game } from '../packages/sim/voxel/game.ts'
import { facilities, validateBlueprint } from '../packages/sim/voxel/infrastructure.ts'
import { validateSave } from '../packages/sim/voxel/save.ts'

const node=(id:string,kind:Kind,config:Partial<Config>={},powered=true):Node=>({id,kind,powered,config:{...defaults(kind),...config}})
const link=(from:string,to:string,delay=22):Link=>({from,to,delay,connected:true})
const run=(e:Network,ms:number)=>{for(let remaining=ms;remaining>0;remaining-=1000)e.advance(Math.min(1000,remaining));return e}
const simple=(input:Partial<Config>={},compute:Partial<Config>={}):Topology=>({nodes:[node('client','client',{workload:'reads',...input}),node('server','compute',compute)],links:[link('client','server')]})
const conservation=(e:Network)=>{const r=e.report();assert.equal(r.generated,r.completed+r.failed+r.inFlight)}

test('discrete events are ordered by virtual time and insertion order',()=>{
  const events=new EventQueue(), result:number[]=[]
  events.push(12,()=>result.push(1));events.push(4,()=>result.push(2));events.push(12,()=>result.push(3));events.push(3,()=>result.push(4))
  while(events.size)events.pop()!.run()
  assert.deepEqual(result,[4,2,1,3]);assert.equal(events.next,undefined)
})

test('serial request round trip matches exact service and network latency',()=>{
  const e=new Network(714,simple({rate:1,retries:0}))
  assert.equal(e.report().p95,null)
  run(e,213);assert.equal(e.report().inFlight,1)
  run(e,1);assert.equal(e.report().average,164)
  const r=e.report()
  assert.equal(r.completed,1);assert.equal(r.p95,164);assert.equal(r.p99,164);assert.equal(r.watts,97)
  assert.equal(e.inspect('server')?.completed,1);conservation(e)
  assert.ok(e.packets.some(p=>p.reply&&p.from==='client'&&p.to==='server'))
})

test('measurement windows, misses, empty samples and nearest rank agree with fixtures',()=>{
  const m=new Measurements()
  m.record(100,10,true,'');m.record(500,20,true,'');m.record(7000,30,true,'');m.record(9999,50,false,'timeout')
  const r=m.report(10200,0)
  assert.equal(r.p95,30);assert.equal(r.median,20);assert.equal(r.average,25);assert.equal(r.throughput,.2)
  assert.ok(Math.abs(r.errorRate!-1/3)<1e-9)
  assert.equal(percentile([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20],.95),19)
  assert.equal(m.report(20_000,0).errorRate,null)
})

test('seeded workload replay is identical across frame batches and stepping',()=>{
  const g=simple({rate:13,workload:'archive'}, {capacity:2,service:230})
  const a=run(new Network(714,g),8000), b=new Network(714,g)
  for(let i=0;i<320;i++)b.advance(25)
  assert.deepEqual(a.report(),b.report());assert.deepEqual(a.inspect('server'),b.inspect('server'))
  const c=new Network(714,g)
  assert.ok(c.step());assert.equal(c.time,50);assert.equal(c.report().generated,1);conservation(a)
})

test('finite capacity and retries conserve logical requests through timeouts',()=>{
  const e=run(new Network(2,simple({rate:24,timeout:300,retries:2},{capacity:1,backlog:1,service:800})),8000)
  assert.ok(e.report().failed>0&&e.report().timeouts>0&&e.report().retries>0)
  assert.ok(e.inspect('server')!.peak<=1);assert.ok(e.inspect('server')!.busy<=1)
  e.generating=false;run(e,5000);assert.equal(e.report().inFlight,0);conservation(e)
})

function balanced(policy:Config['policy']) {
  return {nodes:[node('client','client',{rate:20,workload:'reads',retries:0}),node('router','balancer',{policy,health:250}),
    node('a','compute',{capacity:4,service:500,weight:1}),node('b','compute',{capacity:6,service:55,weight:3})],
    links:[link('client','router'),link('router','a'),link('router','b')]}
}

test('round robin, least connections and weights change dispatch under load',()=>{
  const totals=(policy:Config['policy'])=>run(new Network(7,balanced(policy)),6000).inspect('router')!.dispatch
  const rr=totals('round robin'), weighted=totals('weighted round robin'), least=totals('least connections')
  assert.ok(Math.abs(rr.a!-rr.b!)<=1);assert.ok(weighted.b!>weighted.a!*2.8)
  assert.ok(least.b!>least.a!*2)
})

test('power and cable interruptions alter failover, traffic and recovery',()=>{
  const g=balanced('round robin'), e=run(new Network(123,g),2000)
  const first=e.inspect('router')!.dispatch
  e.update({...g,nodes:g.nodes.map(n=>n.id==='a'?{...n,powered:false}:n)})
  run(e,1500)
  const fault=e.inspect('router')!.dispatch
  assert.ok(fault.a!-first.a!<5);assert.ok(fault.b!-first.b!>20);assert.ok(e.report().failed>0)
  assert.equal(e.inspect('a')!.online,false)
  e.update({...g,links:g.links.map(l=>l.from==='client'?{...l,connected:false}:l)})
  run(e,1000)
  const total=e.report().completed;assert.ok(e.report().errors.disconnected)
  e.update(g);run(e,1500)
  assert.ok(e.report().completed>total+20&&e.inspect('a')!.online);conservation(e)
})

function cacheGraph(config:Partial<Config>,useCache=true):Topology {
  const a=node('request','client',{rate:14,workload:'reads',keyspace:4,retries:0}), db=node('store','database',{capacity:1,service:130,backlog:3})
  return useCache?{nodes:[a,node('cache','cache',config),db],links:[link('request','cache'),link('cache','store')]}:{nodes:[a,db],links:[link('request','store')]}
}
test('cache TTL and LRU change underlying query volume and latency',()=>{
  const fast=run(new Network(76,cacheGraph({entries:8,ttl:25_000})),9000)
  const small=run(new Network(76,cacheGraph({entries:1,ttl:25_000})),9000)
  const expiry=run(new Network(76,cacheGraph({entries:8,ttl:100})),9000)
  const baseline=run(new Network(76,cacheGraph({},false)),9000)
  assert.ok(fast.inspect('cache')!.hits>95&&fast.inspect('cache')!.misses>=4)
  assert.ok(fast.inspect('store')!.reads<baseline.inspect('store')!.reads/5)
  assert.ok(fast.report().p95!<baseline.report().p95!)
  assert.ok(small.inspect('cache')!.evictions>20);assert.ok(expiry.inspect('store')!.reads>fast.inspect('store')!.reads)
})

test('failed primary can leave pending replica writes behind and backup serves only reads',()=>{
  const a=node('client','client',{workload:'write heavy',rate:14}), server=node('server','compute',{capacity:8,service:60}), db=node('db','database',{capacity:8,service:100,replication:550}), replica=node('backup','backup')
  const g={nodes:[a,server,db,replica],links:[link('client','server'),link('server','db'),link('server','backup'),link('db','backup')]}
  const e=run(new Network(4,g),2500)
  assert.ok(e.inspect('db')!.writes>0&&e.inspect('backup')!.replicas>0)
  assert.ok(e.inspect('backup')!.replicas<e.inspect('db')!.writes)
  const baseline=e.inspect('backup')!.replicas
  e.update({...g,nodes:[{...a,config:{...a.config,workload:'reads'}},server,{...db,powered:false},replica]})
  run(e,2500)
  assert.equal(e.inspect('backup')!.replicas,baseline)
  assert.ok(e.inspect('backup')!.reads>5&&e.inspect('db')!.droppedReplicas>0)
  conservation(e)
})

function queueGraph(workers:number,service:number):Topology {
  const pool=Array.from({length:workers},(_,i)=>node(`w${i}`,'worker',{service,capacity:2}))
  return {nodes:[node('client','client',{workload:'background',rate:18,retries:0}),node('queue','queue',{backlog:4}),...pool],links:[link('client','queue'),...pool.map(w=>link('queue',w.id))]}
}
test('queue backpressure rejects overflow and worker completions control throughput',()=>{
  const slow=run(new Network(12,queueGraph(1,650)),8000), fast=run(new Network(12,queueGraph(2,170)),8000)
  assert.ok(slow.report().errors.backpressure!>20);assert.equal(slow.inspect('queue')!.peak,4)
  assert.ok(fast.inspect('w0')!.completed>0&&fast.inspect('w1')!.completed>0)
  assert.ok(fast.report().completed>4*slow.report().completed);conservation(slow);conservation(fast)
})

test('invalid graph ports and over-budget clients are rejected and full-scale event queues stay bounded',()=>{
  assert.throws(()=>new Network(1,{...simple(),links:[link('server','client')]}),/port/)
  assert.throws(()=>new Network(1,{...simple(),nodes:[node('a','client',{rate:32}),node('b','client',{rate:32}),node('c','client',{rate:1})]}),/budget/)
  const nodes=[node('c1','client',{rate:32}),node('c2','client',{rate:32}),node('r','balancer'),...Array.from({length:45},(_,i)=>node(`s${i}`,'compute',{service:2500,capacity:8}))]
  const links=[link('c1','r'),link('c2','r'),...nodes.slice(3).map(n=>link('r',n.id))]
  const e=new Network(80,{nodes,links})
  for(let at=0;at<100;at++){e.advance(1000);assert.ok(e.pendingEvents<=limits.events&&e.report().inFlight<=limits.inFlight);conservation(e)}
})

const winning=(id:string):Topology=>{
  if(id==='first'||id==='traffic'||id==='budget') return {...simple({}, {capacity:6,service:70}),extraCost:60}
  if(id==='balanced'||id==='flash')return {...balanced('round robin'),nodes:balanced('round robin').nodes.map(n=>n.kind==='compute'?{...n,config:{...n.config,capacity:6,service:70}}:n),extraCost:60}
  if(id==='cache'||id==='cascade')return cacheGraph({entries:12,ttl:25_000})
  if(id==='queue')return queueGraph(3,210)
  if(id==='database')return {nodes:[node('c','client'),node('s','compute',{capacity:8,service:50}),node('db','database',{capacity:8,service:80}),node('b','backup',{capacity:8,service:80})],links:[link('c','s'),link('s','db'),link('s','b'),link('db','b')]}
  return {nodes:[node('c','client'),node('g','gateway'),node('s','compute',{capacity:8,service:50}),node('d','database',{capacity:8,service:60}),
    node('n','cache',{capacity:6,ttl:25_000}),node('q','queue'),node('w','worker',{service:150})],links:[link('c','g'),link('g','s'),link('g','q'),link('q','w'),link('s','n'),link('n','d')]}
}

test('all engineering contracts fail on an empty site and pass with measured winning layouts',()=>{
  for(const contract of contracts)for(const seed of [714,91251,3]) {
    const empty=new Trial(contract,seed,{nodes:[],links:[]}), good=new Trial(contract,seed,winning(contract.id))
    empty.advance(13_000);good.advance(13_000)
    assert.equal(empty.score().passed,false)
    assert.equal(good.score().passed,true,`${contract.name} seed ${seed} ${JSON.stringify(good.score().checks)}`)
    conservation(good.engine)
  }
})

function put(g:Game,p:Cell,b:B) {
  g.save.inventory[0]={item:b,count:1}
  assert.equal(g.place({point:cell(p.x,p.y-1,p.z),normal:cell(0,1,0),block:g.terrain.get(p.x,p.y-1,p.z),distance:2}),true,`Couldn't place ${B[b]} at ${key(p)}`)
}

test('physical conduit discovery, save migration, reversible outage and blueprint replay',()=>{
  const legacy=createSave('legacy',714,'Phase 02 harbor','creative')
  const {infrastructure:oldExtension,...old}=legacy
  assert.equal(oldExtension.version,1);old.terrain={'1,15,8':B.Planks}
  assert.deepEqual(validateSave(old).terrain,old.terrain)
  const g=new Game(createSave('network',714,'Network test','creative',true)), nw=g.infrastructure
  const a=cell(9,15,-8), s=cell(11,15,-8), wire=cell(10,15,-8)
  put(g,a,B.Client);put(g,s,B.Compute);put(g,cell(9,15,-7),B.Generator);put(g,cell(10,15,-7),B.Cable);put(g,cell(11,15,-7),B.Cable)
  assert.equal(nw.patch(key(a),key(s),true),false)
  put(g,wire,B.DataCable);assert.equal(nw.patch(key(a),key(s),true),true)
  assert.equal(nw.patch(key(s),key(a),true),false)
  run(nw.engine,2400);assert.ok(nw.engine.report().completed>3)
  assert.equal(g.mine({point:wire,normal:cell(0,1,0),block:B.DataCable,distance:2}),true)
  run(nw.engine,900);assert.ok(nw.engine.report().errors.disconnected)
  assert.equal(g.undo(),true);assert.equal(nw.paths.size,1)
  const plan=validateBlueprint(JSON.parse(JSON.stringify(nw.blueprint())))
  assert.equal(plan.links.length,1)
  assert.throws(()=>validateBlueprint({...plan,links:[{from:'0,0,0',to:'__proto__'}]}),/coordinates/)
  assert.throws(()=>validateBlueprint({...plan,blocks:[...plan.blocks,plan.blocks[0]]}),/duplicate/)
  assert.throws(()=>validateBlueprint({...plan,blocks:plan.blocks.filter(b=>b.block!==B.DataCable)}),/without conduit/)
  assert.match(g.placeBlueprint(plan,a)??'',/empty/)
  assert.equal(g.placeBlueprint(plan,cell(14,15,-8)),undefined)
  assert.equal(g.undo(),true)
  assert.equal(g.infrastructure.paths.size,1)
  assert.equal(g.placeBlueprint(plan,cell(14,15,-8)),undefined)
  const recovered=new Game(validateSave(JSON.parse(JSON.stringify(g.save))))
  assert.equal(recovered.infrastructure.engine.report().generated,0)
  assert.equal(recovered.infrastructure.paths.size,2)
  assert.equal(Object.keys(recovered.save.infrastructure.nodes).length,4)
  run(recovered.infrastructure.engine,2400);assert.ok(recovered.infrastructure.engine.report().completed>6)
})

test('survival kit and commissioning unlock progression while Axle walks an authorized repair route',()=>{
  const g=new Game(createSave('lab',714,'Facility','creative',true));g.repair()
  const p=cell(11,15,-6), id=key(p)
  g.save.robot.p=cell(8.5,15,-6.5)
  put(g,p,B.Compute);g.infrastructure.isolate(id,true)
  const prepared=g.prepareRobot('emit inspect input(5), input(6), input(7)\nif input(9) == 1 goto isolated\nreturn 0\nisolated:\nemit repair input(5), input(6), input(7)')
  assert.equal(prepared.run.error,undefined);g.program(prepared.orders)
  for(let i=0;i<350;i++)g.tick(1/60)
  assert.equal(g.save.infrastructure.nodes[id]!.isolated,false)
  assert.ok(g.robotLog.some(note=>note.startsWith('Move to')))
  g.infrastructure.isolate(id,true);g.save.infrastructure.patrol=true
  for(let i=0;i<350;i++)g.tick(1/60)
  assert.equal(g.save.infrastructure.nodes[id]!.isolated,false)
  assert.equal(validateSave(g.save).infrastructure.patrol,true)
  const survival=new Game(createSave('survival-net',714,'Facility trial','survival'))
  survival.save.player={...survival.save.player,x:8.5,z:-5.5}
  assert.equal(survival.constructionKit('relay'),true);assert.equal(survival.constructionKit('relay'),false)
  const g2=new Game(createSave('creative-net',714,'Commission','creative',true))
  put(g2,cell(10,15,-7),B.Client);put(g2,cell(11,15,-7),B.Compute);put(g2,cell(10,15,-8),B.Generator);put(g2,cell(11,15,-8),B.Cable)
  g2.infrastructure.patch('10,15,-7','11,15,-7',true)
  assert.equal(g2.startContract('first','relay'),true);g2.infrastructure.trial!.advance(13_000)
  assert.equal(g2.claimContract('relay'),true);assert.equal(g2.claimContract('relay'),false)
  assert.equal(g2.terrain.at(facilities.relay.signal),B.Crystal);assert.equal(g2.save.infrastructure.completed.first,1)
})
