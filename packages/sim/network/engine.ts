import { EventQueue } from './events.ts'
import { Measurements, windowMs } from './metrics.ts'
import { hardware, limits, linkId, validateTopology, type Link, type Node, type RequestType, type Topology } from './schema.ts'

type ErrorCode = 'offline'|'no route'|'disconnected'|'overload'|'backpressure'|'timeout'|'simulation limit'|'read only'|'client offline'
type Reply = { version: number } | ErrorCode
type Done = (reply: Reply) => void
type Request = { origin: string; type: RequestType; key: number; start: number; attempt: number; tries: number; timeout: number; retries: number; live: boolean }
type Work = { request: Request; attempt: number; done: Done }
type CacheEntry = { version: number; expires: number }
type Sample = {time:number; arrivals:number; served:number; busy:number; online:number; capacity:number}
type Runtime = {
  spec: Node; outage: number; next: number; busy: number; reserved: number; inflight: number; cursor: number;
  waiting: Work[]; values: Map<number,number>; cache: Map<number,CacheEntry>;
  health: Map<string,{at:number; online:boolean}>; samples: Sample[]; arrivals:number; served:number;
  completed:number; failures:number; hits:number; misses:number; reads:number; writes:number;
  replicas:number; droppedReplicas:number; evictions:number; peak:number; last:number; failedAt:number;
  dispatch: Map<string,number>; serviceTime:number; serviceCount:number;
}
export type Packet = { from: string; to: string; type: RequestType; start: number; end: number; reply: boolean }
const online = (node: Runtime | undefined) => !!node?.spec.powered&&!node.spec.isolated
const active = (work: Work) => work.request.live&&work.request.attempt===work.attempt
const result = (version=0): Reply => ({version})
const newRuntime = (spec:Node): Runtime => ({spec,outage:0,next:0,busy:0,reserved:0,inflight:0,cursor:0,waiting:[],values:new Map(),cache:new Map(),health:new Map(),samples:[],
  arrivals:0,served:0,completed:0,failures:0,hits:0,misses:0,reads:0,writes:0,replicas:0,droppedReplicas:0,evictions:0,peak:0,last:-Infinity,failedAt:-Infinity,
  dispatch:new Map(),serviceTime:0,serviceCount:0})

export class Network {
  time=0
  generating=true
  surge=1
  private seed: number
  private readonly events = new EventQueue()
  private readonly measurements = new Measurements()
  private readonly nodes = new Map<string,Runtime>()
  private readonly links = new Map<string,Link>()
  private readonly outgoing = new Map<string,Link[]>()
  private active=0
  private version=0
  private replication=0
  private extraCost=0
  private energy=0
  private readonly traffic: Packet[]=[]
  constructor(seed: number, graph: Topology) {
    this.seed=seed>>>0
    this.update(graph)
    this.events.push(50,()=>this.pulse())
  }
  private random() {
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
    return this.seed/0x100000000
  }
  update(graph: Topology) {
    validateTopology(graph)
    this.extraCost=graph.extraCost??0
    const ids=new Set(graph.nodes.map(n=>n.id))
    for(const [id,node] of this.nodes) if(!ids.has(id)) {
      this.nodes.delete(id)
      this.flush(node,'offline')
    }
    for(const spec of graph.nodes) {
      const node=this.nodes.get(spec.id)
      if(!node||node.spec.kind!==spec.kind) {if(node)this.flush(node,'offline');this.nodes.set(spec.id,newRuntime(spec));continue}
      const powered=online(node)
      node.spec=spec
      if(powered&&!online(node)) {node.outage++;this.flush(node,'offline')}
      while(node.waiting.length>spec.config.backlog) node.waiting.pop()!.done('backpressure')
      while(node.cache.size>spec.config.entries) this.evict(node)
    }
    const previous=new Map(this.links)
    this.links.clear();this.outgoing.clear()
    for(const link of graph.links) {
      const id=linkId(link.from,link.to), old=previous.get(id)
      const current=old&&old.delay===link.delay&&old.connected===link.connected&&old.path===link.path?old:link
      if(current!==old) this.nodes.get(link.from)?.health.delete(link.to)
      this.links.set(id,current)
      const edges=this.outgoing.get(link.from)??[]
      edges.push(current);this.outgoing.set(link.from,edges)
    }
    for(const [id,node] of this.nodes) {
      const targets=new Set((this.outgoing.get(id)??[]).map(link=>link.to))
      for(const key of node.dispatch.keys()) if(!targets.has(key)) node.dispatch.delete(key)
      for(const key of node.health.keys()) if(!targets.has(key)) node.health.delete(key)
    }
  }
  private schedule(delay: number, run: ()=>void) {
    if(this.events.size>=limits.events-1) return false
    this.events.push(this.time+delay,run)
    return true
  }
  advance(ms: number) {
    const end=this.time+Math.max(0,Math.min(1000,Math.floor(ms)))
    for(let n=0;n<4096&&(this.events.next??Infinity)<=end;n++) this.step()
    if((this.events.next??Infinity)>end) this.time=end
  }
  step() {
    const event=this.events.pop()
    if(!event) return false
    this.time=event.time;event.run()
    return true
  }
  get pendingEvents() { return this.events.size }
  get packets(): readonly Packet[] { return this.traffic }
  report() {
    const nodes=[...this.nodes.values()]
    return {...this.measurements.report(this.time,this.active),time:this.time,
      watts:nodes.reduce((sum,n)=>sum+(online(n)?hardware[n.spec.kind].watts:0),0),energy:this.energy,
      cost:this.extraCost+nodes.reduce((sum,n)=>sum+hardware[n.spec.kind].cost,0)}
  }
  inspect(id: string) {
    const n=this.nodes.get(id)
    if(!n) return undefined
    const count=n.samples.length, seconds=count*.25
    const sum=(key:keyof Sample)=>n.samples.reduce((total,s)=>total+s[key],0)
    const allCapacity=sum('capacity')
    return {online:online(n),busy:n.busy,waiting:n.waiting.filter(active).length,peak:n.peak,capacity:n.spec.config.capacity,
      hits:n.hits,misses:n.misses,hitRate:n.hits+n.misses?n.hits/(n.hits+n.misses):null,evictions:n.evictions,reads:n.reads,writes:n.writes,
      stored:n.values.size,replicas:n.replicas,droppedReplicas:n.droppedReplicas,cacheSize:n.cache.size,completed:n.completed,failures:n.failures,
      recentFailure:this.time-n.failedAt<700,activity:this.time-n.last<320,arrivals:seconds?sum('arrivals')/seconds:0,
      processing:seconds?sum('served')/seconds:0,utilization:allCapacity?sum('busy')/allCapacity:null,
      availability:count?sum('online')/count:null,meanService:n.serviceCount?n.serviceTime/n.serviceCount:null,dispatch:Object.fromEntries(n.dispatch)}
  }
  indicator(id: string) {
    const node=this.nodes.get(id)
    return node&&{ online:online(node), busy:node.busy>0||this.time-node.last<300,
      overloaded:this.time-node.failedAt<700 || node.waiting.length>0 && node.waiting.length>=node.spec.config.backlog,
      backlog:node.waiting.length }
  }
  private pulse() {
    this.measurePower()
    if(this.time%250===0) this.sample()
    const clients=[...this.nodes.values()].filter(n=>n.spec.kind==='client'&&n.spec.config.rate>0)
    const scale=Math.min(this.surge,limits.rate/Math.max(1,clients.reduce((sum,n)=>sum+n.spec.config.rate,0)))
    // Rotating the first client prevents an equal-rate client from always winning a simultaneous slot.
    for(let i=0;i<clients.length;i++) {
      const node=clients[(i+Math.floor(this.time/50))%clients.length]!
      if(this.generating&&online(node)&&node.next<=this.time) {
        const interval=1000/(node.spec.config.rate*scale)
        do {
          this.generate(node)
          node.next+=interval
          if(node.next<this.time-50) node.next=this.time+interval
        } while(node.next<=this.time)
      } else if(!this.generating||!online(node)) node.next=this.time+50
    }
    for(const node of this.nodes.values()) if(node.spec.kind==='queue'&&online(node)) this.dispatchJobs(node)
    this.events.push(this.time+50,()=>this.pulse())
    while(this.traffic[0]&&this.traffic[0].start<this.time-1000) this.traffic.shift()
  }
  private measurePower() {
    for(const node of this.nodes.values()) if(online(node)) this.energy+=hardware[node.spec.kind].watts*50/3600000
  }
  private sample() {
    for(const node of this.nodes.values()) {
      if(node.spec.kind==='cache')for(const [key,entry] of node.cache)if(entry.expires<=this.time)node.cache.delete(key)
      const {capacity}=node.spec.config
      node.samples.push({time:this.time,arrivals:node.arrivals,served:node.served,busy:Math.min(node.busy,capacity),capacity,online:+online(node)})
      while(node.samples[0]&&node.samples[0].time<=this.time-windowMs) node.samples.shift()
      node.arrivals=node.served=0
    }
  }
  private generate(node: Runtime) {
    const {workload,keyspace,timeout,retries}=node.spec.config, choice=this.random()
    const type: RequestType=workload==='background'?'job':workload==='reads'?'read':workload==='archive'?(choice<.25?'write':'read'):workload==='write heavy'?(choice<.8?'write':'read'):
      workload==='mixed'?(choice<.6?'read':choice<.82?'write':'job'):(choice<.95?'read':'write')
    const key=Math.floor(this.random()*keyspace)
    this.measurements.generated++
    if(this.active>=limits.inFlight||this.events.size>=limits.events-64) {
      this.measurements.record(this.time,0,false,'simulation limit');return
    }
    const request={origin:node.spec.id,type,key,start:this.time,attempt:0,tries:0,timeout,retries,live:true}
    this.active++
    this.tryRequest(request)
  }
  private finish(request: Request, reply: Reply) {
    request.live=false
    this.active--
    this.measurements.record(this.time,this.time-request.start,typeof reply!=='string',typeof reply==='string'?reply:'')
    const client=this.nodes.get(request.origin)
    if(client) {
      if(typeof reply==='string') this.failNode(client)
      else {client.completed++;client.served++;client.last=this.time}
    }
  }
  private tryRequest(request: Request) {
    const client=this.nodes.get(request.origin)
    if(!client||!online(client)) {this.finish(request,'client offline');return}
    const attempt=++request.attempt
    const tries=++request.tries
    let pending=true
    const done=(reply:Reply)=>{
      if(!pending||!request.live||request.attempt!==attempt)return
      pending=false
      if(typeof reply==='string'&&tries<=request.retries&&reply!=='read only'&&reply!=='no route') {
        request.attempt++ // Invalidate queued and in-flight work immediately.
        if(this.schedule(100*tries,()=>this.tryRequest(request))) {this.measurements.retries++;return}
      }
      this.finish(request,reply)
    }
    if(!this.schedule(request.timeout,()=>{if(pending&&request.live) {this.measurements.timeouts++;done('timeout')}})) {done('simulation limit');return}
    this.route(client,{request,attempt,done},this.choices(client,request.type))
  }
  private failNode(node: Runtime) {node.failures++;node.failedAt=this.time}
  private flush(node: Runtime, reason: ErrorCode) {
    const jobs=node.waiting.splice(0)
    for(const work of jobs) if(active(work)) work.done(reason)
  }
  private choices(node: Runtime,type: RequestType) {
    const edges=this.outgoing.get(node.spec.id)??[]
    return edges.filter(edge=>{
      const kind=this.nodes.get(edge.to)?.spec.kind
      if(node.spec.kind==='database') return false
      if(type==='job') return kind==='queue'||kind==='gateway'||kind==='worker'||node.spec.kind!=='gateway'&&(kind==='balancer'||kind==='compute')
      if(kind==='queue'||kind==='worker'||kind==='backup'&&type==='write')return false
      return true
    })
  }
  private healthy(node: Runtime, edge: Link) {
    if(!edge.connected) return false
    const old=node.health.get(edge.to)
    if(old&&this.time-old.at<node.spec.config.health) return old.online
    const seen=online(this.nodes.get(edge.to))
    node.health.set(edge.to,{at:this.time,online:seen})
    return seen
  }
  private route(node: Runtime, work: Work, choices: Link[]) {
    const eligible=choices.filter(edge=>this.healthy(node,edge))
    const primary=eligible.filter(e=>this.nodes.get(e.to)?.spec.kind!=='backup')
    const links=primary.length?primary:eligible
    if(!links.length) {this.failNode(node);work.done(choices.length?(choices.some(e=>e.connected)?'offline':'disconnected'):'no route');return}
    let selected=links[0]!
    if(node.spec.kind==='balancer') {
      if(node.spec.config.policy==='least connections') {
        const start=node.cursor++%links.length
        selected=links[start]!
        for(let i=1;i<links.length;i++) {
          const candidate=links[(start+i)%links.length]!
          if(this.nodes.get(candidate.to)!.inflight<this.nodes.get(selected.to)!.inflight) selected=candidate
        }
      } else {
        const weighted=node.spec.config.policy==='weighted round robin'
        const pool=weighted?links.flatMap(e=>Array<Link>(this.nodes.get(e.to)!.spec.config.weight).fill(e)):links
        selected=pool[node.cursor++%pool.length]!
      }
    }
    this.send(node,selected,work)
  }
  private packet(edge: Link, type:RequestType, delay:number, reply=false) {
    if(this.traffic.length>=64) this.traffic.shift()
    this.traffic.push({from:edge.from,to:edge.to,type,start:this.time,end:this.time+Math.max(delay,260),reply})
  }
  private send(sender: Runtime, edge: Link, work: Work, reserved=false) {
    const target=this.nodes.get(edge.to)!
    const valid=()=>this.links.get(linkId(edge.from,edge.to))===edge&&edge.connected
    const id=edge.to
    sender.dispatch.set(id,(sender.dispatch.get(id)??0)+1)
    sender.last=this.time
    target.inflight++
    const arrive=()=>{
      if(reserved) target.reserved--
      if(!active(work)) {target.inflight--;work.done('timeout');return}
      if(!valid()||!online(target)) {target.inflight--;this.failNode(target);work.done(valid()?'offline':'disconnected');return}
      this.receive(target,{...work,done:reply=>{
        target.inflight--
        if(!active(work)) {work.done('timeout');return}
        if(!valid()) {work.done('disconnected'); return}
        this.packet(edge,work.request.type,edge.delay,true)
        if(!this.schedule(edge.delay,()=>{
          work.done(!active(work)?'timeout':!valid()?'disconnected':!online(sender)?'offline':reply)
        })) work.done('simulation limit')
      }})
    }
    if(this.schedule(edge.delay,arrive)) this.packet(edge,work.request.type,edge.delay)
    else {if(reserved)target.reserved--;target.inflight--;work.done('simulation limit')}
  }
  private receive(node: Runtime, work: Work) {
    const kind=node.spec.kind
    node.arrivals++;node.last=this.time
    if(kind==='queue') {
      this.prune(node)
      if(node.waiting.length>=node.spec.config.backlog) {this.failNode(node);work.done('backpressure');return}
      node.waiting.push(work);node.peak=Math.max(node.peak,node.waiting.length)
      this.dispatchJobs(node)
    } else if(kind==='balancer'||kind==='gateway') this.route(node,work,this.choices(node,work.request.type))
    else if(node.busy<node.spec.config.capacity) this.service(node,work)
    else {
      this.prune(node)
      if(node.waiting.length>=node.spec.config.backlog) {this.failNode(node);work.done('overload');return}
      node.waiting.push(work);node.peak=Math.max(node.peak,node.waiting.length)
    }
  }
  private prune(node: Runtime) {
    const current=node.waiting, valid=current.filter(active)
    // Discarding stale work still releases bookkeeping at the calling hop.
    node.waiting=valid
    for(const work of current) if(!active(work)) work.done('timeout')
  }
  private dispatchJobs(node: Runtime) {
    this.prune(node)
    const edges=this.choices(node,'job').filter(e=>e.connected&&online(this.nodes.get(e.to)))
    for(const edge of edges) {
      const worker=this.nodes.get(edge.to)!
      while(node.waiting.length&&worker.busy+worker.reserved<worker.spec.config.capacity) {
        const job=node.waiting.shift()!
        worker.reserved++
        this.send(node,edge,{...job,done:reply=>{if(typeof reply==='string')this.failNode(node);else {node.completed++;node.served++}job.done(reply)}},true)
      }
    }
  }
  private service(node: Runtime,work: Work) {
    const {spec:{kind,config}}=node
    const duration=config.service+(kind==='database'&&work.request.type==='write'?Math.floor(config.service*.5):0)
    const began=this.time, outage=node.outage
    node.busy++
    const complete=(limit=false)=>{
      node.busy--
      if(!active(work)) work.done('timeout')
      else if(limit||!online(node)||node.outage!==outage||this.nodes.get(node.spec.id)!==node) {this.failNode(node);work.done(limit?'simulation limit':'offline')}
      else {
        node.served++;node.last=this.time;node.serviceCount++;node.serviceTime+=this.time-began
        this.process(node,{...work,done:reply=>{if(active(work)){if(typeof reply==='string')this.failNode(node);else node.completed++}work.done(reply)}})
      }
      this.prune(node)
      while(online(node)&&node.busy<node.spec.config.capacity&&node.waiting.length) this.service(node,node.waiting.shift()!)
    }
    if(!this.schedule(duration,()=>complete())) complete(true)
  }
  private evict(node: Runtime) {
    const first=node.cache.keys().next().value
    if(first!==undefined) {node.cache.delete(first);node.evictions++}
  }
  private process(node: Runtime,work: Work) {
    const {type,key}=work.request, {kind,config}=node.spec, edges=this.choices(node,type)
    if(kind==='cache') {
      const cached=node.cache.get(key)
      if(type==='read'&&cached&&cached.expires>this.time) {
        node.hits++;node.cache.delete(key);node.cache.set(key,cached);work.done(result(cached.version));return
      }
      node.cache.delete(key)
      if(type==='read') node.misses++
      this.route(node,{...work,done:reply=>{
        if(!active(work)) {work.done('timeout');return}
        if(type==='write') node.cache.delete(key)
        if(type==='read'&&typeof reply!=='string'&&online(node)) {
          if(!node.cache.has(key)&&node.cache.size>=config.entries) this.evict(node)
          node.cache.delete(key);node.cache.set(key,{version:reply.version,expires:this.time+config.ttl})
        }
        work.done(reply)
      }},edges)
    } else if(kind==='database'||kind==='backup') {
      if(type==='read') {node.reads++;work.done(result(node.values.get(key)??0))}
      else if(kind==='backup') work.done('read only')
      else {node.writes++;const v=++this.version;node.values.set(key,v);this.replicate(node,key,v);work.done(result(v))}
    } else if(kind==='compute'&&(edges.length||type==='job'||this.outgoing.get(node.spec.id)?.some(edge=>this.nodes.get(edge.to)?.spec.kind==='backup'))) this.route(node,work,edges)
    else work.done(result())
  }
  private replicate(primary: Runtime,key:number,version:number) {
    for(const edge of this.outgoing.get(primary.spec.id)??[]) {
      const backup=this.nodes.get(edge.to)
      if(!edge.connected||!backup||this.replication>=256) {primary.droppedReplicas++;continue}
      const duration=primary.spec.config.replication+edge.delay
      if(!this.schedule(duration,()=>{
        this.replication--
        if(this.links.get(linkId(edge.from,edge.to))!==edge||!online(backup)||!online(primary)) {primary.droppedReplicas++;return}
        backup.values.set(key,Math.max(version,backup.values.get(key)??0));backup.replicas++
      })) {primary.droppedReplicas++;continue}
      this.replication++;this.packet(edge,'write',duration)
    }
  }
}
