import { isDifficulty, siteNames, storm } from '../../../../packages/sim/voxel/adventure.ts'
import { hasOutput } from '../../../../packages/sim/voxel/factory.ts'
import { factoryMarkup, journal, signals, vitals } from './adventure-ui.ts'
import { contractTerminalAt, facilityAt, nearbyFacility, facilities, isData, kindAt } from '../../../../packages/sim/voxel/infrastructure.ts'
import { NetworkConsole } from './network-console.ts'
import { isMissionId, missions } from '../../../../packages/curriculum/missions.ts'
import { engineeringSite } from '../../../../packages/sim/voxel/engineering.ts'
import { FieldConsole } from './field-console.ts'
import { B, blocks, cell, key, spread, type Cell } from '../../../../packages/sim/voxel/blocks.ts'
import { commands, createSave, Game, harborTerminal, maxOrders, stationTerminal, type GameEvent, type Mode, type Order, type Save } from '../../../../packages/sim/voxel/game.ts'
import { canPay, categories, category, craft, hardness, label, moveItem, quantity, recipes, repairCost, store, type Category, type Inventory, type Recipe } from '../../../../packages/sim/voxel/items.ts'
import { eyeHeight, look, trace, walk, type Hit } from '../../../../packages/sim/voxel/physics.ts'
import { maxBackup, validateSave } from '../../../../packages/sim/voxel/save.ts'
import { defaultSeed, harbor, height, landmarks, surface, worldLimit } from '../../../../packages/sim/voxel/terrain.ts'
import { createAtlas, icons } from './atlas.ts'
import { Soundscape } from './audio.ts'
import { makeScene, presets, type VoxelScene } from './scene.ts'
import { baseSettings, settings, storeSave, storeSettings, worlds, type Snapshot } from './storage.ts'
import { controls, creativeItems, credits, esc, listWorlds, newWorld, panels, screen, settingsForm, slots, stackMarkup, workshop, type Panel } from './ui.ts'
import './style.css'

const el = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const app = el('#app')
app.innerHTML = screen
const title = el('#sc-title'), hud = el('#sc-hud'), stage = el('#voxel-stage'), panel = el<HTMLDialogElement>('#sc-panel')
const body = el('#sc-body'), heading = el('#sc-heading'), capture = el<HTMLButtonElement>('#sc-capture')
const bar = el('#sc-hotbar'), itemName = el('#sc-item'), targetLabel = el('#sc-target'), interactLabel = el('#sc-interact')
const progress = el<HTMLProgressElement>('#sc-mining'), notices = el('#sc-notices'), saveState = el('#sc-save')
const inputFile = el<HTMLInputElement>('#sc-import'), globalNotice = el('#sc-global')
const atlas = createAtlas(), icon = icons(atlas), sound = new Soundscape()
const preview = new Game(createSave('preview',defaultSeed,'Alder Coast','survival'))
const keyboard = new Set<string>()
let scene: VoxelScene | undefined
let settingsValue = baseSettings()
let game: Game | undefined
let library: Snapshot[] = []
let currentPanel: Panel | undefined
let creationMode: Mode = 'survival'
let backpackCategory: Category = 'All'
let contextCell: Cell | undefined
let terminalCell: Cell | undefined
let orders: Order[] = []
let slotSource: { scope: string; slot: number } | undefined
let pointerLocked = false, releasingLock = false
let pointerLockedAt = 0
let panelOpened = 0
let third = false, hiddenHud = false, scanner=false
let networkRefresh=0, netSoundClock=0
let mining = 0, mineTarget = '', mineHeld = false, target: Hit | null = null
let revision = 0, mutation = 0, saved = 0, saving: Promise<boolean> | undefined, failed = false
let clock = performance.now(), paint = 0, hudClock = 0, footstep = 0, bob = 0, simAccumulator = 0, dirtyClock = 0
let messageTimeout = 0, saveTimeout = 0, settingsTimeout = 0
let lastHotbar = ''
const network = new NetworkConsole(body,()=>game,()=>{mutation++;updateBar();void saveNow()},closePanel,tone=>sound.play(tone,settingsValue))
const field = new FieldConsole(body,()=>game,closePanel,()=>{updateBar();void saveNow()})

function showGlobal(message: string) {
  globalNotice.textContent = message
  globalNotice.hidden = false
  clearTimeout(messageTimeout)
  messageTimeout = window.setTimeout(() => { globalNotice.hidden = true },4200)
}

function notify(message: string) {
  if (!game || panel.open || hiddenHud) { showGlobal(message); return }
  const node = document.createElement('span')
  node.textContent = message
  notices.prepend(node)
  while (notices.children.length > 3) notices.lastElementChild?.remove()
  setTimeout(() => node.remove(),3700)
}

function event(e: GameEvent) {
  mutation++
  if (e.type === 'edit') {
    scene?.edit(e.point,e.block,e.action,e.silent)
    if(!e.silent)sound.play(e.action==='mine'?'mine':'place',settingsValue,e.block)
  } else if (e.type === 'pickup') {
    updateBar()
    notify(`+${e.count} ${label(e.item)}`)
    sound.play('pickup',settingsValue)
  } else if (e.type === 'hurt') {
    notify(e.message)
    sound.play('impact',settingsValue)
    if (!settingsValue.reduced) { hud.classList.remove('sc-damaged'); void hud.offsetWidth; hud.classList.add('sc-damaged') }
  } else if (e.type === 'notice') {
    notify(e.message)
    sound.play('discover',settingsValue)
  } else if (e.type === 'power') {
    if (game && spread(game.save.player,e.point) < 20) {
      sound.play('power',settingsValue)
      notify('Power connected')
    }
  } else if (e.type === 'mission') {
    scene?.commission(e.point)
    sound.play('mission',settingsValue)
    queueMicrotask(()=>notify(e.message))
  } else if (game && spread(game.save.player,game.save.robot.p) < 18) {
    sound.play(e.sound==='move'?'robot':'power',settingsValue)
  }
}

function loseGraphics() {
  stage.dataset.view = 'fallback'
  title.hidden = false
  hud.hidden = true
  capture.hidden = true
  showGlobal('3D graphics are unavailable. Open Copperwake Workshop for the 2D map.')
  el<HTMLButtonElement>('[data-action=continue]').disabled = true
  el<HTMLButtonElement>('#sc-title [data-action=new]').disabled = true
  el<HTMLButtonElement>('#sc-title [data-action=creative]').disabled = true
  el<HTMLButtonElement>('#sc-title [data-action=sandbox]').disabled = true
  if (game) void saveNow()
}
try {
  scene = makeScene(stage,atlas,() => { scene = undefined; loseGraphics() })
  stage.dataset.view = '3d'
} catch { loseGraphics() }

function updateLibrary(s: Snapshot) {
  library = [s,...library.filter(w=>w.value.id!==s.value.id)]
  const button = el<HTMLButtonElement>('[data-action=continue]')
  button.innerHTML = library.length ? 'Continue World <span aria-hidden="true">→</span>' : 'Play <span aria-hidden="true">→</span>'
}

async function saveNow(): Promise<boolean> {
  if (!game || failed) return false
  if (saving) return await saving ? saveNow() : false
  if (revision && saved === mutation) return true
  const stamp = mutation, value = structuredClone(game.save)
  saveState.textContent = 'Saving…'
  saving = storeSave(value,revision).then(next => {
    revision = next
    saved = stamp
    updateLibrary({ revision, value })
    saveState.textContent = 'Saved locally'
    clearTimeout(saveTimeout)
    saveTimeout = window.setTimeout(() => { saveState.textContent = '' },2200)
    return true
  }).catch((error: unknown) => {
    failed = true
    saveState.textContent = 'Save failed'
    showGlobal(error instanceof Error ? error.message : 'World could not be saved. Export a backup from Pause.')
    return false
  }).finally(() => { saving = undefined })
  return saving
}

function updateBar() {
  if (!game) return
  const s = game.save
  const signature = JSON.stringify([s.selected,s.inventory.slice(0,9)])
  if (signature===lastHotbar) return
  lastHotbar = signature
  bar.innerHTML = s.inventory.slice(0,9).map((stack,i)=>`<span class="sc-slot" aria-current="${i===s.selected}" aria-label="${stack?label(stack.item):'Empty'}"><span class="sc-index">${i+1}</span>${stackMarkup(stack,icon,game?.creative)}</span>`).join('')
  const held = game.held
  itemName.textContent = held ? label(held.item) : ''
}

function unlock() {
  if (document.pointerLockElement===scene?.canvas && !releasingLock) {
    releasingLock=true
    document.exitPointerLock()
  }
  pointerLocked = false
}
function requestLook() {
  if (!scene || !game || panel.open) return
  try {
    const pending = scene.canvas.requestPointerLock()
    if (pending) void pending.catch(() => { if (game && !panel.open) capture.textContent = 'Click to look · Arrow keys also work' })
  } catch { capture.textContent = 'Click to look · Arrow keys also work' }
}
function stopInputs() {
  keyboard.clear()
  mineHeld = false
  mineTarget = ''
  mining = progress.value = 0
  progress.hidden = true
  simAccumulator = 0
}

function enter(snapshot: Snapshot) {
  if (!scene || game && game.save.id!==snapshot.value.id) return
  if (panel.open) panel.close()
  currentPanel = undefined
  game = new Game(structuredClone(snapshot.value),event)
  field.useWorld(game.save.id)
  scene.canvas.focus({ preventScroll:true })
  title.hidden = true
  hud.hidden = false
  third = hiddenHud = failed = scanner = false
  network.reset()
  target = null
  revision = snapshot.revision
  mutation = saved = 0
  lastHotbar = ''
  backpackCategory = 'All'
  stopInputs()
  updateBar()
  updateHud()
  globalNotice.hidden = true
  capture.hidden = false
  void saveNow()
  if(game.save.infrastructure.lab)notify('N · Network scanner   B · Network report and contracts')
}

function leave() {
  if (!game) return
  void saveNow().then(ok => {
    if (!ok && !failed) return
    if (!ok && !confirm('This session could not be saved. Return to the menu anyway?')) return
    game = undefined
    title.hidden = false
    hud.hidden = true
    lastHotbar = ''
    showPanel(undefined)
    stopInputs()
    unlock()
  })
}

function showPanel(kind: Panel | undefined) {
  if (!kind) {
    currentPanel = undefined
    if (panel.open) panel.close()
    return
  }
  if (!panel.open) {
    panelOpened = performance.now()
    panel.showModal()
  }
  currentPanel = kind
  slotSource = undefined
  stopInputs()
  unlock()
  capture.hidden = true
  drawPanel()
}
function closePanel() {
  showPanel(undefined)
  if (game && scene) scene.canvas.focus({ preventScroll:true })
  capture.hidden = document.pointerLockElement===scene?.canvas || hiddenHud || !game
}
function pause() {
  if (!game) return
  showPanel('pause')
  void saveNow()
}
function pauseMarkup(s: Save) {
  return `<p>${esc(s.name)} · Seed ${s.seed}</p>
    <div class="sc-actions"><button class="sc-feature" data-action="close">Resume</button><button data-action="save">Save world</button>
    <button data-action="settings">Settings</button><button data-action="controls">Controls</button><button data-action="journal">Field journal</button><button data-action="network-report">Network report</button><button data-action="export">Export backup</button>
    <button data-action="respawn">Return to trailhead</button><button data-action="menu">Save &amp; return to menu</button></div>
    ${s.mode==='creative'?'<div class="sc-actions sc-footer-actions"><button data-time=".05">Dawn</button><button data-time=".25">Day</button><button data-time=".45">Dusk</button><button data-time=".75">Night</button></div>':''}`
}
function availableRecipe(g: Game,r: Recipe) {
  return g.creative || !r.unlock || (r.unlock==='factory' ? g.save.adventure.starter : !!g.save.infrastructure.completed[r.unlock])
}
function inventoryMarkup(g: Game) {
  const visible = (item: Parameters<typeof category>[0]) => backpackCategory==='All' || category(item)===backpackCategory
  const filters = categories.filter(name=>g.creative||name!=='Terrain')
    .map(name=>`<button type="button" data-category="${name}" aria-pressed="${name===backpackCategory}">${name}</button>`).join('')
  const palette = creativeItems.filter(visible).map(id=>`<button type="button" class="sc-slot" data-item="${id}" aria-label="Give ${label(id)}">
    <img src="${icon(id)}" alt=""><span class="sc-tip">${label(id)}</span></button>`).join('')
  const crafting = recipes.map((r,i)=>!visible(r.result.item)?'':`<button data-recipe="${i}" ${!g.creative&&(!canPay(g.save.inventory,r.cost)||!availableRecipe(g,r))?'disabled':''}
    title="${r.cost.map(([id,n])=>`${n} ${label(id)}`).join(', ')}">${r.name}<small>${!g.creative&&!availableRecipe(g,r)?'Blueprint locked · ':''}${r.cost.map(([id,n])=>`${n} ${label(id)}`).join(' · ')}</small></button>`).join('')
  return `<div class="sc-pane-split">
    <section><h3>Inventory</h3><div class="sc-grid">${slots(g.save.inventory,'bag',icon,true)}</div><div class="sc-equipment">Belt light ${slots(g.save.equipment,'belt',icon)}</div>
      ${g.creative?'':`<div class="sc-actions"><button data-action="snack" ${quantity(g.save.inventory,'berries')?'':'disabled'}>Eat alderberries</button><button data-action="equip-jacket" ${!g.save.adventure.armor&&quantity(g.save.inventory,'jacket')?'':'disabled'}>${g.save.adventure.armor?'Jacket equipped':'Equip riveted jacket'}</button></div>`}</section>
    <section><h3>${g.creative?'Block palette':'Craft'}</h3><nav class="sc-filters" aria-label="Item categories">${filters}</nav>
    ${g.creative && palette ? `<div class="sc-grid">${palette}</div>` : ''}<div class="sc-craft">${crafting}</div></section></div>`
}
function robotMarkup(g: Game) {
  const bot = g.save.robot
  if (!bot.repaired) return `<p>Axle's drive contacts are broken. Restore them with two planks and one copper.</p><button class="sc-feature" data-action="repair" ${g.creative||canPay(g.save.inventory,repairCost)?'':'disabled'}>Repair Axle</button>`
  return `<div class="sc-robot-readout"><strong>${esc(bot.status)}</strong><progress max="100" value="${bot.battery}" aria-label="Axle battery"></progress><small>${Math.round(bot.battery)}% charge</small></div>
    <div class="sc-actions"><button data-action="robot-blocks">Logic blocks</button><button data-action="robot-code">FieldScript</button>
    ${g.maintenanceUnlocked?`<button data-action="patrol" aria-pressed="${g.save.infrastructure.patrol}">${g.save.infrastructure.patrol?'Disable maintenance patrol':'Enable maintenance patrol'}</button>`:''}
    ${g.save.engineering.coil?'<small>Survey coil installed</small>':g.save.engineering.completed.bfs?
      `<button data-action="coil" ${g.creative||quantity(g.save.inventory,'iron')>=2?'':'disabled'}>Install survey coil · 2 iron</button>`:''}</div>
    <div class="sc-pane-split"><section class="sc-program"><h3>Command queue</h3><div class="sc-actions">
    ${commands.filter(c=>!['Waypoint','Inspect machine','Repair machine'].includes(c)).map(c=>`<button data-order="${c}">${c}</button>`).join('')}</div>
    <form id="sc-waypoint"><div class="sc-actions sc-point"><label>X <input type="number" name="x" value="${Math.floor(bot.p.x)}" required></label><label>Y <input type="number" name="y" value="${Math.floor(bot.p.y)}" required></label><label>Z <input type="number" name="z" value="${Math.floor(bot.p.z)}" required></label><button name="task" value="Waypoint">Add waypoint</button><button name="task" value="Inspect machine">Add inspection</button>
    ${g.maintenanceUnlocked?'<button name="task" value="Repair machine">Add repair</button>':''}</div></form>
    <div class="sc-orders">${orders.map((o,i)=>`<span>${i+1}. ${o.command}${o.target?` (${key(o.target)})`:''}</span>`).join('')}</div>
    <div class="sc-actions"><button class="sc-feature" data-action="run" ${orders.length?'':'disabled'}>Run commands</button><button data-action="clear">Clear queue</button></div></section>
    <section><h3>Cargo</h3><div class="sc-storage sc-grid">${slots(bot.cargo,'cargo',icon)}</div><h3>Backpack</h3><div class="sc-grid">${slots(g.save.inventory,'bag',icon,true)}</div></section></div>`
}
function machineMarkup(g: Game, point: Cell) {
  const machine = g.save.machines[key(point)]
  if (!machine) return 'This block has no machine controls.'
  const live = g.powered.has(key(point))
  const back = `<h3>Backpack</h3><div class="sc-grid">${slots(g.save.inventory,'bag',icon,true)}</div>`
  switch (machine.id) {
    case B.Generator: return `<p>${live?'Generating power':'Out of fuel'} · ${Math.floor(machine.fuel)}s coal remaining</p><button class="sc-feature" data-action="fuel">Add coal</button>`
    case B.Lamp: return `<p>${live?'Powered · Worklight online':'Unpowered · Connect a bus cable to a generator.'}</p>`
    case B.Charger: return `<p>${live?'Powered · Axle charges within two blocks':'Unpowered · Connect a bus cable to a generator.'}</p><button data-action="home">Set as Axle's base</button>`
    case B.Crate: return `<h3>Locker</h3><div class="sc-storage sc-grid">${slots(machine.stock,'cargo-locker',icon)}</div>${back}`
    case B.Processor: return `<p>${live?'Powered':'Unpowered'} · Load sand for glass or metal for alloy.</p>
      <div class="sc-actions"><button data-press="sand">Load sand</button><button data-press="copper">Load copper</button><button data-press="iron">Load iron</button></div>
      <p class="sc-note">Output ${machine.stock[1]?.count??0} · ${Math.round(machine.progress/2.5*100)}% of current batch</p>
      <button data-action="take-output">Take output</button>${factoryMarkup(g,point,machine)}`
    case B.Extractor: case B.Conveyor: return factoryMarkup(g,point,machine)
    default: return `<p>${live?'Live circuit':'Unpowered circuit'}</p>`
  }
}
function terminalMarkup(g:Game,point: Cell) {
  const site=engineeringSite(point)
  const contractSite=contractTerminalAt(point)
  const contractLink=contractSite&&g.terrain.at(facilities[contractSite].panel)!==B.ContractBoard?`<button data-action="legacy-contracts">Engineering contracts</button>`:''
  const harborLink = key(point)===key(harborTerminal)?`<p>The original harbor beacon challenge is available at Copperwake Workshop.</p><a class="sc-button" href="${workshop}" data-action="workshop">Open Copperwake Workshop</a>`:''
  const relayHints=key(point)===key(stationTerminal)?'<p>A spare bus cable is in the cargo locker. Bridge the gap from the coal generator to the charging dock.</p><p>Find the Lumen Vault west of the trailhead. Follow the crystals down to the survey chamber and battery annex. Copperwake Harbor is east across the dunes.</p>':''
  if(site) return `<h3>${site.name}</h3>${relayHints}
    <div class="sc-site-list">${site.missions.map(id=>`<button data-mission="${id}"><span>${missions[id].name}</span>
    <small>${g.save.engineering.completed[id]?'Restored · ':''}${missions[id].topic}</small></button>`).join('')}</div>${harborLink}${contractLink}${signals(g,point)}`
  return '<p>Dispatch bounded programs from Axle’s console. Field experiments are connected to the terminals at Alder Relay, Lumen Vault and Copperwake Harbor.</p>'

}

function drawPanel() {
  const kind = currentPanel, s = game?.save
  if (!kind) return
  heading.textContent = kind==='machine' && game && contextCell ? blocks[game.terrain.at(contextCell)][0] : panels[kind]
  switch (kind) {
    case 'worlds': body.innerHTML = listWorlds(library); break
    case 'new': body.innerHTML = newWorld(creationMode,String(library.length?crypto.getRandomValues(new Uint32Array(1))[0]:defaultSeed)); break
    case 'settings': body.innerHTML = settingsForm(settingsValue); break
    case 'controls': body.innerHTML = controls; break
    case 'credits': body.innerHTML = credits; break
    case 'pause': if (s) body.innerHTML = pauseMarkup(s); break
    case 'inventory': if (game) body.innerHTML = inventoryMarkup(game); break
    case 'robot': if (game) body.innerHTML = robotMarkup(game); break
    case 'machine': if (game && contextCell) body.innerHTML = machineMarkup(game,contextCell); break
    case 'terminal': if (game&&terminalCell) body.innerHTML = terminalMarkup(game,terminalCell); break
    case 'journal': if (game) body.innerHTML=journal(game); break
    case 'signal': if (game && contextCell) body.innerHTML=signals(game,contextCell); break
    case 'mission': field.renderMission(); break
    case 'robot-code': field.renderRobot('code'); break
    case 'robot-blocks': field.renderRobot('blocks'); break
    case 'network': network.render();break
  }
}

function interaction() {
  if (!game) return undefined
  const p=game.save.player, bot=game.save.robot
  const point = target?.point
  if (point && target?.block === B.SignalDesk && game.adventure.siteAt(point)) return {title:'Read signal desk',call:()=>{contextCell=point;showPanel('signal')}}
  const bearing = look(game.save.yaw,game.save.pitch)
  const toward = cell(bot.p.x-p.x,bot.p.y+.55-p.y-eyeHeight(p),bot.p.z-p.z)
  const d = Math.hypot(toward.x,toward.y,toward.z)
  const axial=toward.x*bearing.x+toward.y*bearing.y+toward.z*bearing.z
  const creature=game.adventure.creatureAt(bearing)
  if (creature?.kind==='sparkling' && (!target || target.distance>2)) return {title:'Greet Sparkling',call:()=>game?.adventure.greet(creature)}
  const infrastructureTarget=target&&(kindAt(target.block)||hasOutput(target.block)||target.block===B.ContractBoard)
  if (d<3.7 && d>.39 && axial/d>.75 && (!target || target.distance + .7 >= d)
    &&(!infrastructureTarget||d*d-axial*axial<.21))
    return { title:bot.repaired?'Axle commands':'Inspect Axle',call:()=>{ orders=structuredClone(bot.orders); showPanel('robot') } }
  if (point && target?.block === B.CampKit) return {title:'Rest and set camp',call:()=>{if(!game?.adventure.camp(point)) notify('Leave a clear, dry space beside the cot.')}}
  if (point && target?.block === B.BerryBush) return {title:'Pick alderberries',call:()=>{if(!game?.adventure.forage(point)) notify('Berries unavailable. Check your pack or return after they regrow.')}}
  if(point&&target?.block===B.ContractBoard) {
    const facility=facilityAt(point)
    if(facility)return {title:'Read engineering contracts',call:()=>{network.open(undefined,facility);showPanel('network')}}
  }
  if(point&&target&&kindAt(target.block)) return {title:`Inspect ${blocks[target.block][0]}`,call:()=>{network.open(point);showPanel('network')}}
  if (point && game.save.machines[key(point)]) return {
    title:game.save.machines[key(point)]?.id===B.Terminal?'Read terminal':`Inspect ${blocks[game.terrain.at(point)][0]}`,
    call:()=>{ contextCell=terminalCell=point; showPanel(game?.terrain.at(point)===B.Terminal?'terminal':'machine') },
  }
  return undefined
}

function updateHud() {
  if (!game || hiddenHud) return
  const p=game.save.player, bot=game.save.robot
  const area=landmarks.find(site=> spread(site.point,p)<site.distance)
  const facility=nearbyFacility(p)
  const location=(game.save.infrastructure.lab?'System Design Sandbox':facility&&game.terrain.at(facilities[facility].panel)===B.ContractBoard?facilities[facility].name:area?.name) ?? (p.y < surface(game.save.seed,Math.floor(p.x),Math.floor(p.z))-4?'Underground':'Alder Coast')
  const nearby = game.adventure.starts && Object.entries(game.adventure.sites).find(([,point])=>spread(point,p)<7)
  el('#sc-locus').textContent = nearby ? siteNames[nearby[0] as keyof typeof siteNames] : location
  const nextVitals = game.adventure.starts ? vitals(game) : ''
  if (el('#sc-vitals').textContent !== nextVitals) el('#sc-vitals').textContent = nextVitals
  const inv=game.save.inventory, atRelay=game.save.seen.includes('station')
  const supplies=quantity(inv,B.Log)+quantity(inv,B.Pine)>0?'I · Saw planks from your log':'Hold R to mine an alder log beside the trail'
  const objective=quantity(inv,B.Planks)<2?supplies:quantity(inv,'copper')<1?'Mine copper at the gravel outcrop west of the trail':atRelay?'E · Inspect Axle inside the relay':'Follow the gravel trail to Alder Relay'
  el('#sc-goal').textContent=game.save.infrastructure.lab ? 'Creative Lab · N Scanner · B Network' : game.creative ? 'Creative' : !bot.repaired ? objective : `Axle · ${Math.round(bot.battery)}% · ${bot.status}`
  const relative=el('#sc-network-coordinate'), spot=target&&game.placement(target)
  relative.hidden=!scanner||!target
  if(scanner&&target)relative.textContent=`${key(target.point)}${spot&&typeof game.held?.item==='number'?` · Build ${key(spot)}`:''}`
  const current=interaction()
  const inspected=target&&game.save.infrastructure.nodes[key(target.point)]
  const indicator=target&&inspected?game.infrastructure.live.indicator(key(target.point)):undefined
  targetLabel.textContent=scanner&&target?(inspected?`${inspected.isolated?'Isolated':indicator?.online?'Powered':'Unpowered'} · ${indicator?.backlog??0} queued · B Network`:
    target.block===B.DataCable?'Data conduit · N Scanner · B Network':isData(typeof game.held?.item==='number'?game.held.item:B.Air)&&!game.placement(target)?'Face obstructed · choose another':blocks[target.block][0]):target&&!current?blocks[target.block][0]:'' 
  interactLabel.innerHTML=current?`<kbd>E</kbd> ${current.title}`:''
  updateBar()
}
function select(i: number) {
  if (!game) return
  game.save.selected=(i+9)%9
  mutation++
  mining=0
  updateBar()
  sound.play('click',settingsValue)
}
function exportBackup() {
  if (!game) return
  const file = new Blob([JSON.stringify(game.save,null,2)], {type:'application/json'})
  const url=URL.createObjectURL(file), button=document.createElement('a')
  button.href=url; button.download=`SystemCraft-${game.save.seed}-${game.save.mode}.json`
  button.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
async function importBackup(file: File) {
  if (game) { notify('Return to the title screen to import a world.'); return }
  try {
    if (file.size>maxBackup) throw new Error('That backup is too large.')
    const value=validateSave(JSON.parse(await file.text()))
    value.id=crypto.randomUUID()
    const revision=await storeSave(value,0)
    updateLibrary({value,revision})
    showPanel('worlds')
    notify('Backup imported as a new local world.')
  } catch(error) { notify(error instanceof Error?error.message:'Backup could not be imported.') }
}

function slotInventory(scope: string): Inventory|undefined {
  if (!game) return undefined
  if (scope==='bag') return game.save.inventory
  if (scope==='belt') return game.save.equipment
  if (scope==='cargo') return game.save.robot.cargo
  if (scope==='cargo-locker' && contextCell) return game.save.machines[key(contextCell)]?.stock
  return undefined
}
function swapSlots(from: typeof slotSource,to: typeof slotSource) {
  if (!from||!to) return
  const src=slotInventory(from.scope), dst=slotInventory(to.scope)
  if (!src||!dst) return
  if (to.scope==='belt' && src[from.slot]?.item!==B.Torch && src[from.slot]?.item!==B.Crystal
    || from.scope==='belt' && dst[to.slot] && dst[to.slot]?.item!==B.Torch && dst[to.slot]?.item!==B.Crystal) {
    notify('The belt light slot takes a torch or lumen crystal.')
    return
  }
  moveItem(src,from.slot,dst,to.slot)
  slotSource=undefined
  mutation++
  drawPanel(); updateBar()
  sound.play('click',settingsValue)
}
const slotButton = (e: Event) => (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-slot]')
const slotFor = (b: HTMLButtonElement) => ({scope:b.dataset.scope??'',slot:Number(b.dataset.slot)})

function enterSandbox() {
  if(!scene)return
  const open=()=>{
    const previous=library.find(({value})=>value.infrastructure.lab)
    enter(previous??{revision:0,value:createSave(crypto.randomUUID(),defaultSeed,'System Design Sandbox','creative',true)})
  }
  const current=game
  if(!current){open();return}
  void saveNow().then(ok=>{if(ok&&game===current){game=undefined;open()}})
}

function click(e: MouseEvent) {
  const button=(e.target as HTMLElement).closest<HTMLElement>('button,a[data-action]')
  if (!button) return
  const { action,load,recipe,item,order,press,time,mission,category: filter }=button.dataset
  sound.unlock()
  if (action==='workshop') {
    e.preventDefault()
    void saveNow().then(ok=>{if(ok) location.assign(workshop)})
    return
  }
  if (action==='continue') { if (library.length) showPanel('worlds'); else {creationMode='survival';showPanel('new')} return }
  if (action==='new'||action==='creative') { creationMode=action==='new'?'survival':'creative'; showPanel('new'); return }
  if(action==='sandbox') {enterSandbox();return}
  if (action==='capture') { requestLook(); return }
  if (action==='close') { closePanel(); return }
  if (action==='worlds'||action==='settings'||action==='credits'||action==='controls') { showPanel(action); return }
  if (action==='import') { if (!game) inputFile.click(); else notify('Return to the title screen to import a world.'); return }
  if (action==='random') { el<HTMLInputElement>('#sc-new-form [name=seed]').value=String(crypto.getRandomValues(new Uint32Array(1))[0]); return }
  if (load) {
    if (game) { notify('Save and return to the menu before switching worlds.'); return }
    const entry = library.find(({value})=>value.id===load)
    if (entry) enter(entry)
    return
  }
  if (!game) return
  const play = game
  if (action==='journal') {showPanel('journal');return}
  if (action==='survey') {
    if (!play.adventure.install()) notify('The coastal survey needs clear plots and room in the save. Existing construction was kept.')
    else {drawPanel();void saveNow()}
    return
  }
  if (action==='snack'||action==='equip-jacket') {
    if (action==='snack'?play.adventure.snack():play.adventure.equip()) {mutation++;drawPanel();void saveNow()}
    return
  }
  if (action==='use-signal'||action==='axle-signal'||action==='relay-travel') {
    const point=currentPanel==='terminal'?terminalCell:currentPanel==='signal'?contextCell:undefined
    if (!point) return
    if (action==='axle-signal') {play.program([{command:'Repair machine',target:point}]);closePanel();return}
    if (action==='relay-travel') {
      if (play.adventure.travel(point)) {mutation++;closePanel();void saveNow()}
      else notify('The destination needs a clear landing.')
      return
    }
    if (play.adventure.use(point)) {mutation++;drawPanel();void saveNow()}
    else notify('Check the supplies or previous journal objective.')
    return
  }
  if(currentPanel==='network'&&network.click(button))return
  if(action==='network-report') {network.open();showPanel('network');return}
  if(isMissionId(mission)&&terminalCell&&currentPanel==='terminal'&&engineeringSite(terminalCell)?.missions.some(id=>id===mission)) {
    field.select(mission,terminalCell);showPanel('mission');return
  }
  if(action==='legacy-contracts'&&terminalCell) {const site=contractTerminalAt(terminalCell);if(site){network.open(undefined,site);showPanel('network')}return}
  if(action==='terminal-back'&&currentPanel==='mission') {showPanel('terminal');return}
  if(play.save.robot.repaired&&action==='robot-code') {showPanel('robot-code');return}
  if(play.save.robot.repaired&&action==='robot-blocks') {showPanel('robot-blocks');return}
  if(play.save.robot.repaired&&action==='robot-basic') {showPanel('robot');return}
  if(action==='patrol'&&play.maintenanceUnlocked&&play.save.robot.repaired) {play.save.infrastructure.patrol=!play.save.infrastructure.patrol;mutation++;drawPanel();void saveNow();return}
  if(action==='coil') {if(play.installCoil()) {drawPanel();updateBar();void saveNow()} return}
  const selectedCategory = categories.find(name => name === filter)
  if (selectedCategory) {
    backpackCategory = selectedCategory
    drawPanel()
    body.querySelector<HTMLButtonElement>(`[data-category="${selectedCategory}"]`)?.focus()
    return
  }
  const machine = contextCell && play.save.machines[key(contextCell)]
  if (action==='save') void saveNow()
  if (action==='menu') leave()
  if (action==='export') exportBackup()
  if (action==='respawn') { play.respawn(); mutation++;closePanel() }
  if (time!==undefined&&play.creative) { play.save.time=Number(time);mutation++;closePanel() }
  if (action==='repair'&&play.repair()) drawPanel()
  if (action==='fuel'&&machine) {
    if (!play.refuel(machine)) notify('Bring coal, or wait for the current fuel to burn.')
    drawPanel()
  }
  if (action==='home'&&contextCell) {
    notify(play.setHome(contextCell,play.save.player)?'Axle’s base updated':'Leave room beside the dock.')
    mutation++
  }
  if (press&&machine) {
    const input=press==='sand'?B.Sand:press==='iron'?'iron':'copper'
    if (!play.loadPress(machine,input)) notify('Check the press input and your inventory.')
    mutation++;drawPanel()
  }
  const out = action==='take-output'?1:action==='take-flow'&&machine&&hasOutput(machine.id)&&machine.id!==B.Processor?0:undefined
  const result = out===undefined?undefined:machine?.stock[out]
  if (out!==undefined&&result&&machine) {
    result.count=store(play.save.inventory,result.item,result.count)
    if (!result.count) machine.stock[out]=null
    mutation++;drawPanel()
  }
  if (order && orders.length<maxOrders) {
    const cmd=commands.find(c=>c===order)
    if (cmd) { orders.push({command:cmd});drawPanel() }
  }
  if (action==='clear') { orders=[];drawPanel() }
  if (action==='run') { play.program(orders);mutation++;closePanel() }
  if (recipe!==undefined) {
    const r=recipes[Number(recipe)]
    if (r&&availableRecipe(play,r)&&craft(play.save.inventory,r,play.creative)) { sound.play('craft',settingsValue);mutation++;drawPanel();updateBar() }
    else notify('Make space for the crafted item.')
  }
  if (item!==undefined&&play.creative) {
    const id=creativeItems.find(id=>id===Number(item))
    if (id!==undefined) {
      play.save.inventory[play.save.selected]={item:id,count:64}
      mutation++;drawPanel();updateBar();sound.play('click',settingsValue)
    }
  }
  if (button instanceof HTMLButtonElement && button.dataset.slot!==undefined) {
    const spot=slotFor(button)
    if (slotSource) swapSlots(slotSource,spot)
    else if (slotInventory(spot.scope)?.[spot.slot]) { slotSource=spot;button.dataset.picked='true' }
  }
}
app.addEventListener('click',click)
panel.addEventListener('cancel',event=>event.preventDefault())
body.addEventListener('dragstart',e=>{
  const button=slotButton(e)
  if (!button||!e.dataTransfer) return
  slotSource=slotFor(button)
  e.dataTransfer.effectAllowed='move'
  e.dataTransfer.setData('text/plain','systemcraft-item')
})
body.addEventListener('dragover',e=>{ if (slotSource&&slotButton(e)) e.preventDefault() })
body.addEventListener('drop',e=>{
  const button=slotButton(e)
  if (!button) return
  e.preventDefault()
  swapSlots(slotSource,slotFor(button))
})
body.addEventListener('dragend',()=>{slotSource=undefined})
inputFile.addEventListener('change',()=>{
  const file=inputFile.files?.[0]
  if (file) void importBackup(file)
  inputFile.value=''
})
body.addEventListener('input',event=>{
  const input=event.target
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)||input.form?.id!=='sc-settings-form') return
  const name=input.name
  if (input instanceof HTMLSelectElement && name==='graphics' && Object.hasOwn(presets,input.value)) settingsValue.graphics=input.value as keyof typeof presets
  if (input instanceof HTMLInputElement) {
    if (name==='bob'||name==='reduced') settingsValue[name]=input.checked
    if (name==='fov'||name==='sensitivity'||name==='master'||name==='music'||name==='environment'||name==='effects') {
      settingsValue[name]=Number(input.value)
      const output=input.parentElement?.querySelector('output')
      if (output) output.value=input.value
    }
  }
  settingsValue={...settingsValue}
  clearTimeout(settingsTimeout)
  settingsTimeout=window.setTimeout(()=>{void storeSettings(settingsValue).catch(()=>notify('Settings could not be saved.'))},130)
})
body.addEventListener('change',e=>{
  if(e.target instanceof HTMLInputElement&&e.target.id==='net-file'&&e.target.files?.[0])void network.load(e.target.files[0])
  if (e.target instanceof HTMLSelectElement&&e.target.id==='sc-difficulty'&&game&&!game.creative&&isDifficulty(e.target.value)) {
    game.save.adventure.difficulty=e.target.value;mutation++;void saveNow()
  }
})
body.addEventListener('submit',e=>{
  if (!(e.target instanceof HTMLFormElement)) return
  e.preventDefault()
  const form=new FormData(e.target)
  if(currentPanel==='network'&&network.submit(e.target.id,form))return
  if (e.target.id==='sc-flow'&&game&&contextCell&&currentPanel==='machine') {
    const direction=form.get('direction'), stock=form.get('target')
    if (game.factory.configure(key(contextCell),direction?Number(direction):null,stock?Number(stock):null)) {mutation++;drawPanel();void saveNow()}
    return
  }
  if (e.target.id==='sc-new-form') {
    if (game) { notify('Save and return to the title screen before creating a world.');return }
    const seedText=String(form.get('seed')??'').trim()
    const name=String(form.get('name')??'').trim()
    if (!name||!seedText) return
    const seed=/^\d+$/.test(seedText)?Number(seedText)>>>0:Array.from(seedText).reduce((n,c)=>Math.imul(n^c.codePointAt(0)!,16777619),2166136261)>>>0
    const difficulty=form.get('difficulty')
    if (scene) enter({revision:0,value:createSave(crypto.randomUUID(),seed,name,creationMode,false,isDifficulty(difficulty)?difficulty:'normal')})
  }
  if (e.target.id==='sc-waypoint'&&orders.length<maxOrders&&game) {
    const [x=0,y=0,z=0]=['x','y','z'].map(n=>Number(form.get(n)))
    if (![x,y,z].every(Number.isInteger)||y<1||y>=height||Math.abs(x)>=worldLimit||Math.abs(z)>=worldLimit) {notify('Enter a valid block coordinate.');return}
    const selected=e.submitter instanceof HTMLButtonElement?e.submitter.value:''
    const command=selected==='Inspect machine'||selected==='Repair machine'?selected:'Waypoint'
    orders.push({command,target:cell(x,y,z)})
    drawPanel()
  }
})
document.addEventListener('pointerlockchange',()=>{
  const previous=pointerLocked, released=releasingLock
  pointerLocked=!!scene && document.pointerLockElement===scene.canvas
  if (pointerLocked) pointerLockedAt=performance.now()
  else releasingLock=false
  capture.hidden=pointerLocked||panel.open||hiddenHud||!game
  if (previous&&!pointerLocked&&!released&&game&&!panel.open) pause()
})
document.addEventListener('pointerlockerror',()=>{ if (game&&!panel.open) capture.hidden=hiddenHud })
document.addEventListener('mousemove',event=>{
  if (!game||panel.open||!pointerLocked||performance.now()-pointerLockedAt<140) return
  rotate(-event.movementX*settingsValue.sensitivity*.01,-event.movementY*settingsValue.sensitivity*.01)
})
function rotate(dx: number,dy: number) {
  if (!game) return
  const s=game.save
  s.yaw=Math.atan2(Math.sin(s.yaw+dx),Math.cos(s.yaw+dx))
  s.pitch=Math.max(-1.55,Math.min(1.55,s.pitch+dy))
  mutation++
}
stage.addEventListener('mousedown',event=>{
  if (!game||panel.open) return
  if (!pointerLocked) { if(event.button===0) requestLook();return }
  if (event.button===0 && !strikeAtLook()) mineHeld=true
  if (event.button===2) placeAtLook()
})
window.addEventListener('mouseup',event=>{if(event.button===0)mineHeld=false})
stage.addEventListener('contextmenu',e=>e.preventDefault())
window.addEventListener('wheel',e=>{
  if (!game||panel.open||!e.deltaY) return
  e.preventDefault();select(game.save.selected+Math.sign(e.deltaY))
},{passive:false})
window.addEventListener('keydown',e=>{
  if (e.code==='Escape') {
    e.preventDefault()
    if (e.repeat) return
    if (panel.open) {
      if (performance.now()-panelOpened>210) closePanel()
    } else if (game) pause()
    return
  }
  if (!game||panel.open) return
  if (e.code==='F5'||e.code==='Space'||e.code.startsWith('Arrow')||e.code==='ControlLeft'||e.code==='ControlRight') e.preventDefault()
  keyboard.add(e.code)
  if (e.repeat) return
  if (/^Digit[1-9]$/.test(e.code)) select(Number(e.code.slice(-1))-1)
  if (e.code==='KeyP') {pause();return}
  if (e.code==='KeyE') interaction()?.call()
  if(e.code==='KeyN') {scanner=!scanner;notify(scanner?'Network scanner on · mint inputs, copper outputs':'Network scanner off')}
  if(e.code==='KeyB') {network.open();showPanel('network')}
  if (e.code==='KeyI') showPanel('inventory')
  if (e.code==='KeyJ') showPanel('journal')
  if (e.code==='KeyF') game.adventure.snack()
  if (e.code==='KeyR') strikeAtLook()
  if (e.code==='KeyT') placeAtLook()
  if (e.code==='KeyU'&&game.creative) game.undo()
  if (e.code==='F5') { third=!third;notify(third?'Third-person camera':'First-person camera') }
  if (e.code==='KeyH') {
    hiddenHud=!hiddenHud
    hud.hidden=hiddenHud
    capture.hidden=hiddenHud||pointerLocked
  }
})
window.addEventListener('keyup',e=>keyboard.delete(e.code))
window.addEventListener('blur',stopInputs)
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState==='hidden'&&game) {
    if (!panel.open) pause()
    else void saveNow()
  }
})
window.addEventListener('pagehide',()=>{if(game)void saveNow()})
setInterval(()=>{ if (game&&!panel.open) void saveNow() },12_000)

function ray(active: Game) {
  const p=active.save.player
  return trace(active.terrain,{ ...p,y:p.y+eyeHeight(p) },look(active.save.yaw,active.save.pitch),6)
}
function strikeAtLook() {
  if (!game) return false
  const c=game.adventure.creatureAt(look(game.save.yaw,game.save.pitch))
  return !!c&&game.adventure.strike(c)
}
function placeAtLook() {
  if (!game) return
  const aim=ray(game)
  if (!aim||!game.place(aim)) notify('Select a block and aim at a clear face.')
  else updateBar()
}
function simulate(dt: number) {
  if (!game) return
  const active=game
  const p=active.save.player
  const x=p.x,y=p.y,z=p.z,grounded=p.grounded
  const forward=Number(keyboard.has('KeyW'))-Number(keyboard.has('KeyS'))
  const sideways=Number(keyboard.has('KeyD'))-Number(keyboard.has('KeyA'))
  const sprint=active.adventure.sprint(!!(forward||sideways)&&(keyboard.has('ShiftLeft')||keyboard.has('ShiftRight')),dt)
  const jump=keyboard.has('Space'), crouch=keyboard.has('ControlLeft')||keyboard.has('ControlRight')||keyboard.has('KeyC')
  if (keyboard.has('ArrowLeft')) rotate(dt*1.72,0)
  if (keyboard.has('ArrowRight')) rotate(-dt*1.72,0)
  if (keyboard.has('ArrowUp')) rotate(0,dt*1.25)
  if (keyboard.has('ArrowDown')) rotate(0,-dt*1.25)
  const wet=walk(active.terrain,p,{forward,sideways,sprint,jump,crouch},active.save.yaw,dt)
  if (x!==p.x||y!==p.y||z!==p.z) mutation++
  active.adventure.landing(p.velocity,wet,p.grounded)
  const on=wet?B.Water:active.terrain.get(Math.floor(p.x),Math.floor(p.y-.05),Math.floor(p.z))
  if (!grounded&&p.grounded) sound.play('land',settingsValue,on)
  if (grounded&&jump&&p.velocity>0) sound.play('jump',settingsValue,on)
  if ((p.x!==x||p.z!==z)&&(p.grounded||wet)) {
    const cadence=sprint?13.2:crouch?6.7:9.8
    footstep+=dt*cadence
    if (footstep>=Math.PI) { footstep-=Math.PI;sound.play('step',settingsValue,on) }
    bob=settingsValue.bob&&!settingsValue.reduced?Math.sin(footstep*2)*.032:0
  } else bob*=.7
  target=ray(active)
  const held=mineHeld||keyboard.has('KeyR')
  if (held&&target&&!strikeAtLook()) {
    const k=key(target.point)
    if (k!==mineTarget) { mineTarget=k;mining=0 }
    mining+=dt/hardness(target.block,active.held?.item,active.creative)
    if (mining>=1) { active.mine(target);mining=0;mineTarget='' }
  } else { mining=0;mineTarget='' }
  progress.hidden=!held||!target||mining<=0
  progress.value=Math.min(1,mining)
  active.tick(dt)
  dirtyClock += dt
  if (dirtyClock >= 1) { dirtyClock -= 1; mutation++ }
}

function frame(now: number) {
  const dt=Math.min(.11,Math.max(0,(now-clock)/1000))
  clock=now
  if (game&&!panel.open&&scene) {
    simAccumulator+=dt
    while (simAccumulator>=1/60) {simulate(1/60);simAccumulator-=1/60}
    if (now-hudClock>65) {hudClock=now;updateHud()}
  }
  if(game&&currentPanel==='network'&&panel.open) {
    game.infrastructure.tick(dt)
    if(now-networkRefresh>=250) {networkRefresh=now;network.refresh()}
  }
  if (scene && now-paint>(game?(panel.open?40:0):30)) {
    paint=now
    scene.render({ game:game??preview,now,menu:!game,third,bob,hide:hiddenHud||panel.open,reduced:settingsValue.reduced,
      graphics:settingsValue.graphics,fov:settingsValue.fov,hit:target,mining,scanner,placement:scanner&&game&&target&&typeof game.held?.item==='number'&&(isData(game.held.item)||game.held.item===B.Generator||game.held.item===B.Cable)?game.placement(target):undefined })
    const p=game?.save.player
    sound.ambient(settingsValue,now/1000,!!game&&!panel.open,!!p&&spread(p,harbor)<29,!!p&&p.y<11,!!game&&game.adventure.starts&&storm(game.save.adventure))
    if(game&&p&&!panel.open&&now-netSoundClock>650) {
      netSoundClock=now
      const net=game.infrastructure
      const local=[...net.positions].filter(([id,point])=>!!net.state.nodes[id]&&spread(point,p)<9).map(([id])=>net.live.indicator(id))
      sound.machine(settingsValue,local.some(i=>i?.busy)||[...game.factory.moving.keys()].some(id=>{const xyz=id.split(',').map(Number);return spread(p,cell(xyz[0]!,xyz[1]!,xyz[2]!))<10}),local.some(i=>i?.overloaded))
    }
  }
  requestAnimationFrame(frame)
}

const sandboxButton=el<HTMLButtonElement>('#sc-title [data-action=sandbox]')
sandboxButton.disabled=true
void Promise.allSettled([settings(),worlds()]).then(([options,list])=>{
  sandboxButton.disabled=!scene
  if (options.status==='fulfilled') settingsValue=options.value
  if (list.status==='fulfilled') {
    library=list.value.flatMap(entry=>entry.status==='fulfilled'?[entry.value]:[]).sort((a,b)=>b.revision-a.revision)
    if (library[0]) updateLibrary(library[0])
    if (list.value.some(entry=>entry.status==='rejected')) showGlobal('A local save could not be read. Its data was kept.')
  } else showGlobal('Browser storage is unavailable. Export session backups from Pause.')
})
requestAnimationFrame(frame)
