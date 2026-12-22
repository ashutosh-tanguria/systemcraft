import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { adventureLayout, pumpPoints, storm, veinPoint } from '../packages/sim/voxel/adventure.ts'
import { B, add, cell, center, key, spread, type Cell } from '../packages/sim/voxel/blocks.ts'
import { createSave, findPath, Game, type GameEvent } from '../packages/sim/voxel/game.ts'
import { quantity, store } from '../packages/sim/voxel/items.ts'
import { validateSave } from '../packages/sim/voxel/save.ts'

const go = (game: Game,p: Cell) => { Object.assign(game.save.player,p,{ grounded:true, velocity:0 }) }
const pulse = (game:Game,seconds:number) => { for(let i=0;i<Math.round(seconds*20);i++) game.tick(.05) }
const create = (difficulty: 'peaceful' | 'normal' | 'hard' = 'normal') => new Game(createSave('campaign',714,'Coast','survival',false,difficulty))
function place(game: Game, p:Cell, item:B) {
  const selected = game.save.selected
  game.save.selected = 8
  const old = game.save.inventory[8]
  game.save.inventory[8] = { item, count:1 }
  const placed=game.place({point:add(p,cell(0,-1,0)),normal:cell(0,1,0),block:game.terrain.at(add(p,cell(0,-1,0))),distance:2})
  game.save.inventory[8]=old ?? null
  game.save.selected=selected
  assert.ok(placed,`could not place ${B[item]} at ${key(p)}`)
}

test('Survival handles damage, sprinting, forage, shelter and safe respawn in the three presets',()=>{
  const peaceful=create('peaceful'), hard=create('hard'), g=create(), s=g.save.adventure
  peaceful.adventure.hurt(75,'test'); peaceful.adventure.sprint(true,1)
  assert.equal(peaceful.save.adventure.health,100); assert.equal(peaceful.save.adventure.energy,100)
  hard.adventure.hurt(20,'test'); g.adventure.hurt(20,'test')
  assert.equal(hard.save.adventure.health,71); assert.equal(s.health,80)
  assert.equal(g.adventure.sprint(true,1),true)
  assert.ok(s.energy<100)
  s.ticks=1319; pulse(g,.25); assert.ok(storm(s)); assert.ok(s.food<100)
  const marsh=g.adventure.sites.marsh
  go(g,add(center(marsh),cell(0,-.5,-1)))
  assert.ok(g.adventure.forage(add(marsh,cell(-2,0,0))))
  assert.equal(g.adventure.forage(add(marsh,cell(-2,0,0))),false)
  assert.ok(g.adventure.snack()); assert.equal(quantity(g.save.inventory,'berries'),2)
  const cot=add(marsh,cell(1,0,-1))
  place(g,cot,B.CampKit)
  assert.ok(g.adventure.camp(cot))
  assert.equal(s.health,100); assert.equal(s.energy,100)
  const starting={...s.camp}
  s.ticks+=20; go(g,cell(.5,15,8.5)); g.adventure.hurt(300,'test')
  assert.deepEqual({x:g.save.player.x,y:g.save.player.y,z:g.save.player.z},starting)
  assert.ok(s.health===100 && s.food>0)
  assert.deepEqual(validateSave(JSON.parse(JSON.stringify(g.save))).adventure.camp,starting)
})

test('bounded creatures telegraph ahead of damage, move in range, and the Warden can be restored safely',()=>{
  const events:GameEvent[]=[]
  const g=new Game(createSave('boss',714,'Boss','survival'),e=>events.push(e))
  const { warden }=g.adventure.sites, s=g.save.adventure
  const fern=g.adventure.creatures[0]!, old={...fern.p}
  pulse(g,1)
  assert.ok(spread(fern.p,old)>0)
  assert.equal(g.adventure.creatures.length,5)
  s.chapter=3; s.starter=s.shipment=true
  go(g,add(center(warden),cell(1.5,-.5,0)))
  pulse(g,.25)
  assert.ok(events.some(e=>e.type==='notice'&&e.message.includes('Warden charging')))
  assert.equal(s.health,100)
  pulse(g,2.5);assert.ok(s.health<100)
  const [left,right]=pumpPoints(warden)
  go(g,add(center(left),cell(0,-.5,1)));assert.ok(g.adventure.use(left));assert.equal(g.adventure.use(left),false)
  go(g,add(center(right),cell(0,-.5,1)));assert.ok(g.adventure.use(right))
  go(g,add(center(warden),cell(0,-.5,1)))
  assert.equal(g.adventure.use(warden),false)
  store(g.save.inventory,B.Alloy,1)
  assert.ok(g.adventure.use(warden)); pulse(g,.25)
  assert.equal(s.chapter,4)
  assert.equal(g.adventure.creatures.find(c=>c.kind==='warden')?.phase,'restored')
  assert.equal(g.terrain.at(add(warden,cell(0,3,0))),B.Crystal)
  assert.equal(quantity(g.save.inventory,B.Alloy),0)
})

test('the real factory buffers, backpressures, conserves one finite vein, and reads the powered monitor',()=>{
  const g=create(), {foundry}=g.adventure.sites, s=g.save.adventure
  go(g,add(center(foundry),cell(0,-.5,1)))
  const drill=add(veinPoint(foundry),cell(0,1,0)), belt=add(drill,cell(1,0,0)), press=add(belt,cell(1,0,0)), locker=add(press,cell(1,0,0))
  const gen=add(drill,cell(0,0,-1)), monitor=add(press,cell(0,0,2)), data=add(press,cell(0,0,1))
  for (const [point,block] of [[drill,B.Extractor],[belt,B.Conveyor],[press,B.Processor],[locker,B.Crate],[gen,B.Generator],
    [add(belt,cell(0,0,-1)),B.Cable],[add(press,cell(0,0,-1)),B.Cable],[data,B.DataCable],[monitor,B.Monitor],
    [add(monitor,cell(-1,0,0)),B.Cable],[add(data,cell(-1,0,0)),B.Cable]] as const) place(g,point,block)
  assert.ok(g.factory.configure(key(drill),0,null)); assert.ok(g.factory.configure(key(belt),0,null))
  assert.ok(g.factory.configure(key(press),0,2))
  assert.equal(g.factory.status(key(press)),'Waiting for powered monitor')
  pulse(g,7)
  const machines=g.save.machines
  assert.equal(g.terrain.at(veinPoint(foundry)),B.Stone)
  assert.equal(quantity(machines[key(press)]!.stock,'copper'),8)
  assert.ok(g.powered.has(key(press)))
  const join=add(belt,cell(0,-1,0))
  const genCable=add(gen,cell(0,-1,0))
  for (const p of [genCable,add(genCable,cell(1,0,0)),join,add(join,cell(0,0,1))]) {
    // Power can be routed in a separate layer. Controls use the data connection above.
    const old=g.terrain.at(p)
    assert.ok(g.mine({point:p,normal:cell(0,1,0),block:old,distance:2}))
    place(g,p,B.Cable)
  }
  assert.ok(g.powered.has(key(monitor)))
  pulse(g,10)
  assert.equal(quantity(machines[key(locker)]!.stock,B.Alloy),2)
  assert.ok(s.shipment)
  assert.equal(quantity(machines[key(press)]!.stock,'copper'),6)
  machines[key(locker)]!.stock[0]=null
  pulse(g,8)
  assert.equal(quantity(machines[key(locker)]!.stock,B.Alloy),2)
  assert.ok(g.factory.configure(key(press),3,null))
  pulse(g,11); assert.equal(g.factory.status(key(press)),'Output blocked')
  assert.equal(quantity(machines[key(press)]!.stock,B.Alloy),4)
  assert.ok((machines[key(belt)]!.stock[0]?.count??0)<=4)
  assert.ok(g.factory.configure(key(press),0,null));pulse(g,3)
  assert.equal(quantity(machines[key(locker)]!.stock,B.Alloy),6)
  const loaded=new Game(validateSave(JSON.parse(JSON.stringify(g.save))))
  pulse(loaded,20)
  assert.equal(quantity(loaded.save.machines[key(locker)]!.stock,B.Alloy),6)
  assert.throws(()=>validateSave({...g.save,machines:{...machines,[key(belt)]:{...machines[key(belt)],output:400}}}),/factory output/)
})

test('the connected campaign carries real parts and both relays retain their travel unlock',()=>{
  const g=create('peaceful'), {marsh,ridge,vault,foundry,warden}=g.adventure.sites, s=g.save.adventure
  store(g.save.inventory,B.Planks,2);store(g.save.inventory,'copper',1);assert.ok(g.repair())
  const cot=add(marsh,cell(1,0,-1))
  go(g,add(center(marsh),cell(0,-.5,-1)));place(g,cot,B.CampKit);place(g,add(cot,cell(0,3,0)),B.Planks)
  assert.ok(g.adventure.camp(cot)); assert.equal(s.chapter,1)
  go(g,add(center(vault),cell(1,-.5,0))); assert.equal(g.adventure.use(vault),false)
  store(g.save.inventory,B.Crystal,1);assert.ok(g.adventure.use(vault));assert.equal(s.chapter,2)
  go(g,add(center(foundry),cell(0,-.5,1)));assert.ok(g.adventure.use(foundry));assert.equal(g.adventure.use(foundry),false)
  assert.equal(quantity(g.save.inventory,B.Extractor),1)
  s.shipment=true;assert.ok(g.adventure.use(foundry));assert.equal(s.chapter,3)
  const [left,right]=pumpPoints(warden)
  go(g,add(center(left),cell(0,-.5,1)));assert.ok(g.adventure.use(left))
  g.save.robot.p=add(center(right),cell(0,-.5,1));g.program([{command:'Repair machine',target:right}]);pulse(g,1)
  assert.equal(g.save.robot.status,'Spillway station restored')
  store(g.save.inventory,B.Alloy,3)
  go(g,add(center(warden),cell(0,-.5,1)));assert.ok(g.adventure.use(warden))
  go(g,add(center(marsh),cell(0,-.5,1)));assert.ok(g.adventure.use(marsh));assert.equal(g.adventure.travel(marsh),false)
  go(g,add(center(ridge),cell(0,-.5,1)));assert.ok(g.adventure.use(ridge));assert.equal(s.chapter,5)
  const restored=new Game(validateSave(JSON.parse(JSON.stringify(g.save))))
  assert.ok(restored.adventure.travel(ridge))
  assert.ok(spread(restored.save.player,marsh)<2.1)
})

test('a genuine 0.4.0 snapshot migrates and an occupied survey plot blocks installation atomically',()=>{
  const old=JSON.parse(gunzipSync(readFileSync('tests/fixtures/phase03-save.json.gz')).toString('utf8'))
  const upgraded=validateSave(old), g=new Game(upgraded)
  assert.equal(upgraded.adventure.installed,false)
  assert.equal(upgraded.adventure.difficulty,'peaceful')
  assert.deepEqual(upgraded.terrain,old.terrain)
  assert.deepEqual(upgraded.inventory,old.inventory)
  assert.deepEqual(upgraded.engineering,old.engineering)
  assert.deepEqual(upgraded.infrastructure,old.infrastructure)
  assert.equal(upgraded.infrastructure.completed.first,1)
  assert.ok(upgraded.engineering.completed.bfs)
  const plot=adventureLayout(g.save.seed).find(({p,block})=>block===B.SignalDesk&&g.terrain.at(p)===B.Air)!
  g.terrain.set(plot.p,B.Planks)
  const before=structuredClone(upgraded.terrain)
  assert.equal(g.adventure.install(),false)
  assert.deepEqual(upgraded.terrain,before)
  assert.equal(g.adventure.creatures.length,0)
  const clear=new Game(validateSave(old))
  assert.ok(clear.adventure.install())
  assert.equal(clear.terrain.at(cell(2,15,7)),B.Planks)
})

test('representative survey plots have a navigable ramp and save-valid terrain on varied seeds',()=>{
  for (const seed of [714,0,1,42,999,0xffffffff]) {
    const g=new Game(createSave('grid',seed,'Coast','creative'))
    assert.ok(g.adventure.starts)
    validateSave(g.save)
    for (const id of ['foundry','warden','ridge','marsh'] as const) {
      const p=g.adventure.sites[id], sign=id==='marsh'?-1:1
      const z=p.z+sign*(id==='marsh'||id==='ridge'?5:8)
      const y=Array.from({length:13},(_,i)=>p.y+6-i).find(y=>[B.Brick,B.Stone,B.Planks].includes(g.terrain.get(p.x,y-1,z))&&g.terrain.get(p.x,y,z)===B.Air)
      assert.notEqual(y,undefined,`ramp start ${seed} ${id}`)
      const route=findPath(g.terrain,cell(p.x+.5,y!,z+.5),q=>spread(q,p)<2.1,p)
      assert.ok(route.length>0 && spread(route.at(-1)!,p)<2.1,`inaccessible ${seed} ${id}`)
    }
  }
})
