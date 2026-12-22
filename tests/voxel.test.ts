import assert from 'node:assert/strict'
import { test } from 'node:test'
import { B, cell, key } from '../packages/sim/voxel/blocks.ts'
import { createSave, findPath, Game, powerNetwork } from '../packages/sim/voxel/game.ts'
import { blank, craft, quantity, recipes, store } from '../packages/sim/voxel/items.ts'
import { collides, look, trace, walk } from '../packages/sim/voxel/physics.ts'
import { validateSave } from '../packages/sim/voxel/save.ts'
import { generate, Terrain } from '../packages/sim/voxel/terrain.ts'

test('seeded chunks reproduce across load order; sparse edits survive resetting the cache', () => {
  const world = new Terrain(714, {})
  const chunk = world.chunk(-1, 0)
  world.chunk(0, 0)
  assert.deepEqual(chunk, generate(714, -1, 0))
  assert.notDeepEqual(chunk, generate(921, -1, 0))
  const p = cell(-1, 14, 4)
  const old = world.at(p)
  world.set(p, B.Brick)
  world.prune(10, 10, 1)
  assert.equal(world.at(p), B.Brick)
  world.set(p, old)
  assert.deepEqual(world.changes, {})
})

test('first-person walker slides, collides, clears a step by jumping and crouches under a low ceiling', () => {
  const game = new Game(createSave('test',714,'Walk','survival'))
  const p = { x:.5,y:15,z:7.5,velocity:0,grounded:true,crouch:false }
  game.terrain.set(cell(0,15,5),B.Brick)
  const input = { forward:1,sideways:0,sprint:true,jump:false,crouch:false }
  for (let i=0;i<70;i++) walk(game.terrain,p,input,0,1/60)
  assert.ok(p.z >= 6.288 && p.z < 6.4, String(p.z))
  assert.equal(p.y,15)
  walk(game.terrain,p,{ ...input,jump:true },0,1/60)
  for(let i=0;i<22;i++) walk(game.terrain,p,input,0,1/60)
  assert.ok(p.y>16.0 && p.z<6)
  p.x=.5; p.y=15; p.z=7.5; p.velocity=0
  game.terrain.set(cell(0,16,6),B.Brick)
  assert.equal(collides(game.terrain,{...p,z:6.5},1.78),true)
  game.terrain.set(cell(0,16,6),B.Air)
  walk(game.terrain,p,{ ...input,crouch:true },0,1/60)
  assert.equal(p.crouch,true)
})

test('DDA returns the surface normal and Creative placement/undo protects the player',()=>{
  const game=new Game(createSave('test',714,'Build','creative'))
  const hit=trace(game.terrain,cell(.5,16.63,8.5),look(0,-1.1),6)
  assert.ok(hit)
  assert.deepEqual(hit.normal,cell(0,1,0))
  assert.equal(hit.block,B.Gravel)
  assert.equal(game.place({...hit,point:cell(0,14,8)}),false)
  assert.equal(game.place({...hit,point:cell(0,14,7)}),true)
  assert.equal(game.terrain.at(cell(0,15,7)),B.Planks)
  assert.equal(game.undo(),true)
  assert.equal(game.terrain.at(cell(0,15,7)),B.Air)
})

test('atomic recipes do not consume ingredients when full, and save validation rejects unknown data',()=>{
  const backpack=blank(1)
  store(backpack,B.Log,2)
  assert.equal(craft(backpack,recipes[0]!,false),false)
  assert.equal(quantity(backpack,B.Log),2)
  const backup=createSave('test',714,'World','survival')
  assert.equal(validateSave(backup).schemaVersion,2)
  assert.throws(()=>validateSave({...backup,terrain:{'__proto__,0,0':B.Planks}}),/Invalid world backup/)
  assert.throws(()=>validateSave({...backup,robot:{...backup.robot, orders:[{command:'Run arbitrary code'}]}}),/Axle command/)
  assert.throws(()=>validateSave({...backup,equipment:[{item:B.Stone,count:1}]}),/belt light/)
})

test('placing a bus cable powers only its connected terminals and the loaded generator',()=>{
  const g=new Game(createSave('test',714,'Power','survival'))
  const station=key(cell(1,15,-17)), charger=key(cell(3,15,-17)), lamp=key(cell(2,15,-18))
  assert.equal(g.powered.has(charger),false)
  assert.equal(powerNetwork(g.save.machines,false).loaded.has(station),false)
  g.save.inventory[0]={item:B.Cable,count:1}
  assert.equal(g.place({point:cell(2,14,-17),normal:cell(0,1,0),block:B.Planks,distance:2}),true)
  assert.equal(g.powered.has(charger),true)
  assert.equal(g.powered.has(lamp),true)
  assert.equal(powerNetwork(g.save.machines,false).loaded.has(station),true)
  assert.equal(validateSave(g.save).machines[charger]!.id,B.Charger)
})

test('Axle takes a bounded route, removes a log and stores the resource',()=>{
  const g=new Game(createSave('test',714,'Robot','survival'))
  const start=cell(.5,15,5.5)
  const log=cell(2,15,5)
  g.terrain.set(log,B.Log)
  g.save.robot.p={...start}
  g.save.inventory[0]={item:B.Planks,count:2}
  g.save.inventory[1]={item:'copper',count:1}
  assert.equal(g.repair(),true)
  assert.ok(findPath(g.terrain,start,p=>p.x===1&&p.z===5).length)
  g.program([{command:'Gather wood'}])
  for(let i=0;i<240;i++) g.tick(1/60)
  assert.notDeepEqual(g.save.robot.p,start)
  assert.equal(g.terrain.at(log),B.Air)
  assert.equal(quantity(g.save.robot.cargo,B.Log),1)
  assert.equal(g.save.robot.status,'Wood collected')
})

test('Explore holds a single destination across movement and persisted dispatch', () => {
  const g = new Game(createSave('test',714,'Survey','creative'))
  g.save.robot.p=cell(.5,15,7.5)
  assert.equal(g.repair(),true)
  g.program([{command:'Explore'}])
  g.tick(1/60)
  const goal = structuredClone(g.save.robot.orders[0]?.target)
  assert.ok(goal)
  for (let i=0;i<6*60;i++) g.tick(1/60)
  assert.deepEqual(g.save.robot.orders[0]?.target,goal)
  assert.deepEqual(validateSave(g.save).robot.orders[0]?.target,goal)
})
