import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assess, fixtures, missionIds, missions, neighbors } from '../packages/curriculum/missions.ts'
import { compile, execute, fieldLimits } from '../packages/runner/fieldscript.ts'
import { B, cell, key } from '../packages/sim/voxel/blocks.ts'
import { annexConsole, engineeringSites, rescueHatch, signalPoints, vaultTerminal } from '../packages/sim/voxel/engineering.ts'
import { createSave, Game } from '../packages/sim/voxel/game.ts'
import { quantity } from '../packages/sim/voxel/items.ts'
import { validateSave } from '../packages/sim/voxel/save.ts'
import { corePrograms, extendedPrograms } from './field-programs.ts'

const programs={...corePrograms,...extendedPrograms}
for(const [id,program] of Object.entries(programs) as [keyof typeof programs,string][]) test(`${id} reference submission and wrong output across authored and generated cases`,()=>{
  for(let round=0;round<8;round++) {
    const result=assess(id,program,714,round,0)
    assert.ok(result.every(c=>c.passed),JSON.stringify(result.filter(c=>!c.passed).map(c=>[c.name,c.expected,c.run.error,c.run.answer,c.run.output])))
    assert.deepEqual(result,assess(id,program,714,round,0))
  }
  assert.ok(assess(id,'return 2147483647',714,0,0).every(c=>!c.passed))
})

test('curriculum case generation is stable and public fixture labels have unique names',()=>{
  for(const id of missionIds) {
    assert.deepEqual(fixtures(id,999,6),fixtures(id,999,6))
    assert.notDeepEqual(fixtures(id,999,6),fixtures(id,999,5))
    for(const fixture of fixtures(id,999,6)) assert.ok(Number.isInteger(missions[id].reference(fixture.input).answer))
    assert.ok(assess(id,'return 2147483647',999,6,0).every(c=>!c.passed))
  }
  assert.deepEqual(neighbors([2,2,0,3,1,1,1,1],1),[3,0])
})

test('FieldScript can only address its own capacities and terminates loops and floods',()=>{
  assert.equal(execute(compile('again:\ngoto again','mission'),[]).steps,fieldLimits.steps)
  assert.match(execute(compile('again:\ngoto again','mission'),[]).error!,/instruction limit/)
  const repeated='1+'.repeat(25)+'1'
  assert.match(execute(compile(`a:\nlet work = ${repeated}\ngoto a`,'mission'),[]).error!,/work limit/)
  assert.match(execute(compile('a:\npush 1\ngoto a','mission'),[]).error!,/output limit/)
  const trace=execute(compile('a:\ntrace visit 1\ngoto a','mission'),[])
  assert.equal(trace.trace.length,fieldLimits.trace)
  assert.equal(trace.traceTruncated,true)
  assert.match(execute(compile('return input(4)','mission'),[1]).error!,/outside/)
  assert.match(execute(compile('set 1024 = 1','mission'),[]).error!,/outside/)
  assert.match(execute(compile('return 1/0','mission'),[]).error!,/division by zero/)
  assert.match(execute(compile('return 2147483647 + 1','mission'),[]).error!,/overflow/)
  for(const source of ['fetch("https://example.org")','return localStorage.clear()', 'return process.env', 'emit follow','return input.constructor(0)']) {
    assert.throws(()=>compile(source,'mission'), /Line 1/)
  }
  assert.throws(()=>compile('#'.repeat(fieldLimits.source+1),'mission'), /characters/)
  assert.throws(()=>compile('goto elsewhere','robot'), /unknown label/)
  assert.match(execute(compile('a:\nemit gather\ngoto a','robot'),[]).error!,/order limit/)
  assert.match(execute(compile('emit waypoint 50000, 9, 0','robot'),[]).error!,/outside the world/)
})

test('only a locally certified rescue restores the hatch and pays once, with save migration',()=>{
  const save=createSave('engineering',714,'Engineering','survival')
  const legacy=structuredClone(save) as Partial<typeof save>
  delete legacy.engineering
  delete legacy.machines![key(annexConsole)]
  delete legacy.machines![key(cell(-33,9,-9))]
  const migrated=validateSave(legacy)
  assert.equal(migrated.engineering.version,1)
  assert.equal(migrated.machines[key(annexConsole)]!.id,B.Terminal)
  const game=new Game(save)
  assert.equal(game.completeMission('bfs',corePrograms.bfs,0,vaultTerminal),false)
  Object.assign(save.player,cell(-21.5,9,-6.5))
  assert.equal(game.completeMission('bfs','return 6',0,vaultTerminal),false)
  assert.equal(game.terrain.at(rescueHatch[0]!),B.Alloy)
  assert.equal(game.completeMission('bfs',corePrograms.bfs,0,vaultTerminal),true)
  assert.equal(game.terrain.at(rescueHatch[0]!),B.Air)
  assert.equal(game.terrain.at(signalPoints.bfs),B.Crystal)
  assert.equal(quantity(save.inventory,'iron'),3)
  assert.equal(game.completeMission('bfs',corePrograms.bfs,0,vaultTerminal),false)
  assert.equal(game.completeMission('bfs',corePrograms.bfs,1,vaultTerminal),true)
  assert.equal(quantity(save.inventory,'iron'),3)
  save.robot.repaired=true
  assert.equal(game.installCoil(),true)
  assert.equal(quantity(save.inventory,'iron'),1)
  const loaded=validateSave(JSON.parse(JSON.stringify(save)))
  assert.equal(loaded.engineering.coil,true)
  assert.equal(loaded.engineering.completed.bfs?.round,1)
  assert.deepEqual(loaded.terrain,save.terrain)
  assert.throws(()=>validateSave({...save,engineering:{...save.engineering,version:0}}), /engineering/)
})

test('Axle detours around a blocked passage and resumes an order after dock charging',()=>{
  const save=createSave('navigation',714,'Navigation','survival')
  const game=new Game(save)
  save.robot.repaired=true
  save.robot.battery=10
  save.robot.p={...save.robot.home}
  save.player={...save.player,x:1.5,y:15,z:-14.2}
  save.inventory[4]={item:B.Cable,count:1}
  save.selected=4
  assert.ok(game.place({point:cell(2,14,-17),normal:cell(0,1,0),block:B.Planks,distance:3}))
  game.program([{command:'Waypoint',target:cell(1,15,-15)}])
  let charging=false
  for(let i=0;i<440;i++) {game.tick(1/60);charging||=save.robot.status==='Charging'}
  assert.equal(charging,true)
  assert.equal(save.robot.status,'Destination reached')
  assert.ok(save.robot.battery>40)
  assert.ok(game.robotLog.find(line=>line.startsWith('Route search')))
  assert.deepEqual(save.robot.p,cell(1.5,15,-14.5))
})

test('every lesson changes its own physical indicator, while core factory lessons stock their machines',()=>{
  const g=new Game(createSave('bench',714,'Controllers','survival'))
  for(const site of engineeringSites) {
    g.save.player={...g.save.player,x:site.point.x+.5,y:site.point.y,z:site.point.z+1.2}
    for(const id of site.missions) {
      assert.equal(g.terrain.at(signalPoints[id]),B.Glass)
      assert.equal(g.completeMission(id,programs[id],0,site.point),true,id)
      assert.equal(g.terrain.at(signalPoints[id]),B.Crystal)
    }
  }
  assert.equal(quantity(g.save.machines['31,13,-23']!.stock,B.Cable),6)
  assert.equal(quantity(g.save.machines['-20,9,-11']!.stock,B.Alloy),19)
})
