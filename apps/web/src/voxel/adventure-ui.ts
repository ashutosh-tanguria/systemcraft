import { chapters, pumpPoints, siteNames, storm } from '../../../../packages/sim/voxel/adventure.ts'
import { B, key, spread, type Cell } from '../../../../packages/sim/voxel/blocks.ts'
import { directionNames } from '../../../../packages/sim/voxel/factory.ts'
import type { Game, Machine } from '../../../../packages/sim/voxel/game.ts'
import { label } from '../../../../packages/sim/voxel/items.ts'

export function journal(game: Game) {
  const { adventure: expedition, save: { adventure: s } } = game
  if (!expedition.starts) return game.save.infrastructure.lab ? '<p>The Creative lab runs independently of the coast.</p>' : `<p>This world predates the coastal survey. You can open the new expedition if the survey plots are clear. Your existing builds take precedence.</p><button data-action="survey">Open coastal survey</button>`
  const discoveries = s.seen.map(id=>{
    const p = expedition.sites[id]
    return `<li><span>${siteNames[id]}</span><small>${p.x}, ${p.y}, ${p.z} · ${Math.round(spread(game.save.player,p))} m away</small></li>`
  }).join('')
  const stages = ['Survivor · camp cot and tools', 'Tinkerer · Axle, coastal signals', 'Automation engineer · vein drill and belts', 'Network architect · monitored stock and spillway control', 'Civilization builder · linked coastal relays']
  const difficulty = game.creative ? '' : `<label>Survival difficulty <select id="sc-difficulty">${['peaceful','normal','hard'].map(d=>`<option value="${d}" ${s.difficulty===d?'selected':''}>${d[0]?.toUpperCase()}${d.slice(1)}</option>`).join('')}</select></label>`
  const alternate = `<details><summary>Engineering routes</summary><dl>
    <dt>Lumen Vault</dt><dd>The Missing Surveyor or Signal Under Alder supplies a relay calibration.</dd>
    <dt>Warden Spillway</dt><dd>One Battery Left, Cache Rescue and Database Down supply the Warden’s emergency power profile.</dd>
    <dt>Reedwatch</dt><dd>Night Dispatch, Queue Crisis and Build Your Own Internet supply the harbor’s relay configuration.</dd>
    <dt>Alder Crown</dt><dd>The Salt Run, First Request and Traffic Overload supply the ridge’s relay configuration.</dd></dl></details>`
  return `<div class="sc-expedition"><section><p class="sc-kicker">The Silent Network</p><h3>${chapters[s.chapter] ?? 'The coast answers'}</h3><p>${expedition.guidance()}</p>
    <ol class="sc-chapters">${chapters.map((c,i)=>`<li ${i===s.chapter?'aria-current="step"':''}>${c}<small>${i<s.chapter?'Restored':i===s.chapter?'Active':'Ahead'}</small></li>`).join('')}</ol></section>
    <section><h3>Technology</h3><ul class="sc-chapters">${stages.map((stage,i)=>`<li>${stage}<small>${i<=s.chapter?'Available':'Locked'}</small></li>`).join('')}</ul>
    ${difficulty}${alternate}<h3>Survey notes</h3>${discoveries?`<ul class="sc-chapters">${discoveries}</ul>`:'<p>Locations appear here as you discover them.</p>'}</section></div>`
}

export function signals(game: Game, point: Cell) {
  const world = game.adventure, s = world.state, id = world.siteAt(point)
  if (!id) return ''
  const alloy = world.supplies
  const block = game.terrain.at(point)
  const button = (text: string, ready: boolean, action = 'use-signal') => `<button data-action="${action}" ${ready?'':'disabled'}>${text}</button>`
  let log = '', options = ''
  if (id === 'vault') {
    log = 'Lumen archive 06. The coast stayed dark after the storm. Tideworks still has a manual power bus. Save the old survey channel if you can.'
    options = button('Seat Lumen crystal or certified rescue',s.chapter===1&&world.hasPart(id))
  } else if (id === 'foundry') {
    log = 'Tideworks maintenance. A drill harvests one seam into eight pieces. The copper tile is in the floor northwest of this desk. Wire the press and drill to a generator, aim their outputs, and collect the alloy from a locker.'
    options = !s.starter ? button('Take factory kit',s.chapter===2) : `${button('Commission foundry',s.chapter===2&&s.shipment)}<p>${s.shipment?'Factory shipment received.':'Awaiting a shipment from a working press into a nearby cargo locker.'}</p>`
  } else if (id === 'warden') {
    const index = pumpPoints(world.sites.warden).findIndex(p=>key(p)===key(point))
    log = index === 0 ? 'Coolant manifold. The Warden can hold a charge longer than the old lines can carry it.' : index === 1 ? 'Surge shunt. Once both side stations are active the Warden stops charging.' : 'Spillway guardian. Restore the coolant manifold and surge shunt, then replace the damaged bus plate here.'
    options = index < 0 ? button(`Restore Warden${world.certified(id)||game.creative?'':' · 1 alloy'}`,s.chapter===3&&s.pumps===3&&world.hasPart(id)) :
      `${button(index===0?'Start coolant pump':'Ground surge shunt',s.chapter===3&&!(s.pumps&(1<<index)))}${button('Send Axle to restore station',s.chapter===3&&game.save.robot.repaired&&!(s.pumps&(1<<index)),'axle-signal')}`
  } else {
    log = id === 'marsh' ? 'Reedwatch kept the south marsh floodgates in step with Alder Crown. With both relays aligned, the old transit channel can open.' : 'The ridge antenna is listening for Reedwatch. An unknown call repeats between the local transmissions.'
    options = s.chapter>=5 ? button(`Travel to ${id==='marsh'?'Alder Crown':'Reedwatch'}`,true,'relay-travel') : button(`Reconnect relay${world.certified(id)||game.creative?'':' · 1 alloy'}`,s.chapter===4&&!(s.relays&(id==='marsh'?1:2))&&world.hasPart(id))
  }
  return `<section class="sc-signal"><h3>${siteNames[id]}</h3><p>${log}</p>${options}<p class="sc-note">${block===B.SignalDesk&&id!=='foundry'?`${alloy} alloy in your backpack.`:''}</p></section>`
}

export function factoryMarkup(game: Game, point: Cell, machine: Machine) {
  const address = key(point), slot = machine.id === B.Processor ? 1 : 0, stack = machine.stock[slot]
  const directions = directionNames.map((name,i)=>`<option value="${i}" ${machine.output===i?'selected':''}>${name}</option>`).join('')
  return `<section class="sc-factory"><h3>Material flow</h3><p>${game.factory.status(address)} · ${stack?`${stack.count} ${label(stack.item)} ready`:'Output empty'}</p>
    <form id="sc-flow"><label>Output direction <select name="direction"><option value="">${machine.id===B.Processor?'Manual only':'Unassigned'}</option>${directions}</select></label>
    ${machine.id===B.Processor ? `<label>Stock target <input name="target" type="number" min="1" max="32" placeholder="Run continuously" value="${machine.target??''}"></label><p class="sc-note">Set a stock target to use the adjacent locker’s count. The press needs a powered monitoring station next to it, or linked by data conduit.</p>` : `<p class="sc-note">${machine.id===B.Extractor?'Place directly above coal, copper or iron. Connect the drill to power.':'A belt carries up to four matching pieces and sends one per tick.'}</p>`}
    <button type="submit">Apply output</button></form>
    ${machine.id!==B.Processor?'<button data-action="take-flow">Take buffered items</button>':''}</section>`
}

export function vitals(game: Game) {
  const s = game.save.adventure
  return game.creative ? '' : `${game.adventure.pressured ? `Health ${Math.ceil(s.health)} · Energy ${Math.ceil(s.energy)} · Food ${Math.ceil(s.food)}` : 'Peaceful'}${storm(s)?' · Squall':''}${s.armor?' · Jacket':''}`
}
