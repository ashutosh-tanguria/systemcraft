import {
  build, circuit, collect, createWorld, dispatch, distance, dock, instructions,
  inPlot, landmarks, maxProgram, move, partOrder, plot, remove, salvage,
  stationSeed, stepRover, undo, type Instruction, type Part, type Point, type Revision, type Rover, type World,
} from '../../../packages/sim/world.ts'
import { play } from './audio.ts'
import { panelContents, screen } from './interface.ts'
import { makeMap } from './map.ts'
import { loadSettings, loadWorld, parseWorld, saveSettings, saveWorld } from './storage.ts'
import type { Settings, View } from './view.ts'
import './style.css'

function element<T extends HTMLElement = HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector)
  if (!node) throw new Error(`Missing interface element ${selector}`)
  return node
}

const app = element('#app')
app.innerHTML = screen
const stage = element('#stage')
const title = element('#title-screen')
const game = element('#game')
const panel = element<HTMLDialogElement>('#panel')
const body = element('#panel-body')
const state = element('#save-state')
const notice = element('#notice')
const interaction = element<HTMLButtonElement>('.interaction')
const modeButtons = [element<HTMLButtonElement>('[data-action="expedition"]'), element<HTMLButtonElement>('[data-action="creative"]')]
type Panel = keyof typeof panelContents
const titles: Record<Panel, string> = { pause: 'Watch suspended', settings: 'Settings', rover: 'Rover console', controls: 'Field controls' }

let world = createWorld()
let settings: Settings = { view: '3d', graphics: 'high', sound: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }
let menu = true
let target: Point = { x: 1, z: 3 }
let selected: Part = 'deck'
let rotation = 0
let heading = Math.PI
let angle = .56
let zoom = 1
let rover: Rover | null = null
let nextStep = 0
let jumpAt = -1000
let currentPanel: Panel | undefined
let noticeTimer: number | undefined
let view: View | undefined
let viewGeneration = 0
let revision = 0
let mutation = 0
let savedMutation = 0
let storageRevision = 0
let writing: Promise<boolean> | undefined
let activeStorageError = false
let previous = performance.now()
let previousFrame = 0
let movementTime = 0
const movementTick = 1 / 60
let lastFootstep = 0
let lastMovement = 0
let interactionAction: (() => void) | undefined
let lastInteraction = ''
let launching = false
const keys = new Set<string>()
const history: Revision[] = []
const entries = new Map<World['mode'], Awaited<ReturnType<typeof loadWorld>>>()
const inaccessible = new Set<World['mode']>()

function flash(message: string) {
  notice.textContent = message
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { notice.textContent = '' }, 3900)
}

function updateModeButtons() {
  for (const button of modeButtons) button.disabled = launching
  element('[data-action="expedition"] span').textContent = entries.get('expedition') ? 'Continue expedition' : 'New expedition'
  modeButtons[1]?.firstChild?.replaceWith(document.createTextNode(entries.get('creative') ? 'Continue workshop ' : 'Creative workshop '))
}

async function setView() {
  const generation = ++viewGeneration
  stage.dataset.view = 'loading'
  if (settings.view === '3d') {
    try {
      const { makeScene } = await import('./scene.ts')
      if (generation !== viewGeneration) return
      view?.dispose()
      view = makeScene(stage, () => {
        settings.view = '2d'
        void setView()
        flash('3D rendering paused. The 2D map is active.')
      })
      stage.dataset.view = '3d'
      return
    } catch {
      if (generation !== viewGeneration) return
      settings.view = '2d'
      if (currentPanel === 'settings') element<HTMLSelectElement>('select[name="view"]').value = '2d'
      element('#menu-message').textContent = '2D map active · 3D graphics unavailable'
      flash('3D graphics unavailable. The 2D map is active.')
    }
  }
  view?.dispose()
  view = makeMap(stage)
  stage.dataset.view = '2d'
}

async function save(): Promise<boolean> {
  if (menu || activeStorageError) return false
  if (writing) return await writing ? save() : false
  if (mutation === savedMutation && storageRevision !== 0) return true
  const checkpoint = mutation
  const key = world.mode
  const snapshot = structuredClone(world)
  state.textContent = 'Saving…'
  const pending = saveWorld(snapshot, storageRevision).then(result => {
    storageRevision = result
    savedMutation = checkpoint
    entries.set(key, { revision: result, value: snapshot })
    state.textContent = 'Saved locally'
    return true
  }).catch(error => {
    activeStorageError = true
    state.textContent = 'Save failed'
    flash(error instanceof Error ? error.message : 'Save failed. Export this session from Settings.')
    return false
  }).finally(() => { writing = undefined })
  writing = pending
  return pending
}

function updateBrief() {
  const { live } = circuit(world)
  element('#stock').textContent = world.mode === 'creative' ? '∞' : String(world.stock)
  element('#objective-indicator').classList.toggle('is-live', live)
  element('#brief-tag').textContent = world.mode === 'creative' ? 'CREATIVE WORKSHOP' : 'FIELD ORDER'
  element('#brief-title').textContent = live ? 'Harbor on the grid' : 'Light the harbor'
  element('#objective-text').textContent = live ? 'BEACON ONLINE' : world.restored ? 'BEACON DISCONNECTED' : 'BEACON OFFLINE'
  element('#brief-text').textContent = live ? 'Signal restored. Branch the grid to power worklights.'
    : world.mode === 'creative' || world.collected.length || world.stock >= 7
      ? 'Lay bus tiles from feed to beacon. Route around the damaged tile.'
      : 'Salvage the nearby orange crate for alloy.'
}

async function begin(mode: World['mode']) {
  if (launching) return
  launching = true
  updateModeButtons()
  const entry = entries.get(mode)
  world = entry ? structuredClone(entry.value) : createWorld(stationSeed, mode)
  storageRevision = entry?.revision ?? 0
  activeStorageError = inaccessible.has(mode)
  savedMutation = 0
  mutation = entry ? 0 : 1
  revision++
  target = { x: 1, z: 3 }
  heading = Math.PI
  angle = .56
  zoom = 1
  history.length = 0
  rover = null
  notice.textContent = ''
  menu = false
  title.hidden = true
  game.hidden = false
  state.textContent = activeStorageError ? 'Storage unavailable' : entry ? 'Saved locally' : 'Local world'
  updateBrief()
  select('deck')
  markInteraction()
  element('.station').focus()
  launching = false
  if (!entry && !activeStorageError) await save()
}

function select(part: Part) {
  selected = part
  rotation = 0
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-part]')) button.setAttribute('aria-pressed', String(button.dataset.part === part))
}

function markInteraction() {
  let label = ''
  interactionAction = undefined
  const crate = salvage.findIndex((p, i) => !world.collected.includes(i) && distance(p, world.avatar) <= 1.5)
  if (crate >= 0) {
    label = 'Salvage crate'
    interactionAction = () => {
      if (!collect(world, crate)) return flash('Alloy storage is full.')
      play('salvage', settings.sound)
      flash('+6 alloy recovered')
      revision++
      mutation++
      updateBrief()
      markInteraction()
    }
  } else if (distance(world.avatar, dock) < 1.7) {
    label = 'Program rover'
    interactionAction = () => openPanel('rover')
  } else {
    const site = landmarks.find(p => distance(world.avatar, { x: p.x, z: p.z + p.depth / 2 + .5 }) < 1.15)
    if (site) {
      label = `Inspect ${site.name}`
      interactionAction = () => flash(site === landmarks[0] ? 'The harbor signal runs through the workshop grid.'
        : site === landmarks[1] ? 'Foundry shutter locked. The harbor beacon needs power.'
          : 'The rover dock and scrap bin still work. Find them beside the workshop.')
    }
  }
  if (label === lastInteraction) return
  lastInteraction = label
  interaction.hidden = !label
  element('.interaction span').textContent = label
}

function edit(action: 'place' | 'remove' | 'undo') {
  if (menu || panel.open) return
  const past = history.at(-1)
  const result = action === 'undo' ? past ? undo(world, past) : 'Nothing to undo.'
    : action === 'remove' ? remove(world, target) : build(world, target, selected, rotation)
  if (typeof result === 'string') return flash(result)
  if (action === 'undo') history.pop()
  else {
    history.push(result)
    if (history.length > 80) history.shift()
  }
  revision++
  mutation++
  const live = circuit(world).live
  const first = live && !world.restored
  if (first) {
    world.restored = true
    flash('Copperwake is back on the grid.')
  }
  play(first ? 'power' : result.removed ? 'remove' : 'place', settings.sound)
  updateBrief()
}

function openPanel(kind: Panel) {
  currentPanel = kind
  keys.clear()
  element('#panel-title').textContent = titles[kind]
  panel.setAttribute('aria-labelledby', 'panel-title')
  body.innerHTML = panelContents[kind]
  if (kind === 'settings') {
    element<HTMLSelectElement>('select[name="view"]').value = settings.view
    element<HTMLSelectElement>('select[name="graphics"]').value = settings.graphics
    element<HTMLInputElement>('input[name="sound"]').checked = settings.sound
    element<HTMLInputElement>('input[name="reduced"]').checked = settings.reduced
    element<HTMLButtonElement>('[data-action="export"]').disabled = menu
    element<HTMLButtonElement>('[data-action="import"]').disabled = menu
  }
  if (kind === 'rover') updateRoute()
  if (!panel.open) panel.showModal()
}

function updateRoute(message?: string) {
  if (currentPanel !== 'rover') return
  const route = element('#route')
  route.replaceChildren(...world.program.map((command, index) => {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.dataset.step = String(index)
    button.textContent = `${index + 1}. ${command} ×`
    button.setAttribute('aria-label', `Remove step ${index + 1}: ${command}`)
    item.append(button)
    return item
  }))
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-command]')) button.disabled = world.program.length >= maxProgram
  element<HTMLButtonElement>('[data-action="run"]').disabled = !world.program.length
  element('#rover-status').textContent = message ?? rover?.status ?? (world.program.length ? `${world.program.length} / ${maxProgram} commands` : 'The rover is docked. Add a command or load a sample route.')
}

function updateProgram(program: Instruction[]) {
  world.program = program
  mutation++
  updateRoute()
}

function exportWorld() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(world, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `copperwake-${world.mode}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

async function importWorld(file: File) {
  const message = element('#import-message')
  try {
    if (file.size > 64_000) throw new Error('Backup exceeds 64 KB.')
    const candidate = parseWorld(JSON.parse(await file.text()), world.mode)
    if (!window.confirm(`Replace this ${world.mode} world with the selected backup?`)) return
    if (writing) await writing
    if (activeStorageError) throw new Error('This slot cannot save. Reopen it with storage available before restoring a backup.')
    const importedRevision = await saveWorld(candidate, storageRevision)
    world = candidate
    storageRevision = importedRevision
    entries.set(world.mode, { revision: importedRevision, value: structuredClone(world) })
    mutation++
    savedMutation = mutation
    revision++
    history.length = 0
    rover = null
    updateBrief()
    message.textContent = 'Backup restored.'
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : 'Unable to restore backup.'
  }
}

async function act(action: string) {
  switch (action) {
    case 'expedition': case 'creative': await begin(action); break
    case 'settings': case 'rover': case 'pause': case 'controls': openPanel(action); break
    case 'close': panel.close(); break
    case 'rotate':
      rotation = (rotation + 1) % 4
      if (selected === 'relay') flash(rotation % 2 ? 'Relay oriented north–south' : 'Relay oriented east–west')
      break
    case 'place': case 'remove': case 'undo': edit(action); break
    case 'interact': interactionAction?.(); break
    case 'run':
      rover = dispatch(world.program)
      nextStep = performance.now() + 350
      panel.close()
      flash('Rover dispatched')
      break
    case 'sample': updateProgram(['north', 'north', 'north', 'collect', 'south', 'south', 'south', 'deliver']); break
    case 'clear-route': updateProgram([]); break
    case 'export': exportWorld(); break
    case 'import': element<HTMLInputElement>('[name="backup"]').click(); break
    case 'save': {
      const result = await save()
      const status = document.querySelector('#pause-status')
      if (status) status.textContent = result ? 'World saved.' : 'Could not save. Export from Settings to keep this session.'
      break
    }
    case 'title':
      if (!await save()) {
        const status = document.querySelector('#pause-status')
        if (status) status.textContent = 'Save failed. Use Settings to export this session.'
        break
      }
      menu = true
      title.hidden = false
      game.hidden = true
      updateModeButtons()
      panel.close()
      modeButtons[0]?.focus()
      break
  }
}

panel.addEventListener('close', () => { currentPanel = undefined; keys.clear() })
app.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLButtonElement>('button')
  if (!button || button.disabled) return
  const { action, part, command, step } = button.dataset
  if (action) void act(action)
  if (partOrder.includes(part as Part)) select(part as Part)
  if (instructions.includes(command as Instruction) && world.program.length < maxProgram) updateProgram([...world.program, command as Instruction])
  if (step !== undefined) updateProgram(world.program.filter((_, index) => index !== Number(step)))
})
panel.addEventListener('change', event => {
  const input = event.target
  if (!(input instanceof HTMLSelectElement || input instanceof HTMLInputElement)) return
  if (input instanceof HTMLInputElement && input.name === 'backup') {
    const file = input.files?.[0]
    if (file) void importWorld(file)
    input.value = ''
    return
  }
  if (input.name === 'view') {
    settings.view = input.value === '2d' ? '2d' : '3d'
    void setView()
  }
  if (input.name === 'graphics') settings.graphics = input.value === 'low' ? 'low' : 'high'
  if (input instanceof HTMLInputElement && input.name === 'sound') settings.sound = input.checked
  if (input instanceof HTMLInputElement && input.name === 'reduced') settings.reduced = input.checked
  void saveSettings(settings).catch(() => flash('Settings could not be saved.'))
})

for (const button of app.querySelectorAll<HTMLButtonElement>('[data-move]')) {
  const key = button.dataset.move ?? ''
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId)
    keys.add(key)
  })
  for (const name of ['pointerup', 'lostpointercapture', 'pointercancel']) button.addEventListener(name, () => keys.delete(key))
}

const movementKeys = ['w', 'a', 's', 'd', 'shift']
window.addEventListener('keydown', event => {
  if (menu || panel.open || event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key.toLowerCase()
  if ((key === 'enter' || key === ' ') && event.target instanceof HTMLButtonElement && event.target !== element('.station')) return
  if (movementKeys.includes(key)) { keys.add(key); event.preventDefault(); return }
  const delta = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[key]
  if (delta) {
    event.preventDefault()
    target = {
      x: Math.max(plot.minX, Math.min(plot.maxX, target.x + (delta[0] ?? 0))),
      z: Math.max(plot.minZ, Math.min(plot.maxZ, target.z + (delta[1] ?? 0))),
    }
    return
  }
  if (event.repeat) return
  const part = partOrder[Number(key) - 1]
  if (part) select(part)
  const action = { escape: 'pause', e: 'interact', r: 'rotate', x: 'remove', u: 'undo', enter: 'place' }[key]
  if (action) { event.preventDefault(); void act(action) }
  if (key === 'q' || key === 'c') angle += key === 'q' ? -.39 : .39
  if (key === ' ') {
    event.preventDefault()
    if (performance.now() - jumpAt > 570) jumpAt = performance.now()
  }
})
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()))
window.addEventListener('blur', () => keys.clear())
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { keys.clear(); void save() }
})

function pick(event: MouseEvent) {
  if (menu || panel.open) return false
  const cell = view?.pick(event.clientX, event.clientY)
  if (!cell || !inPlot(cell)) return false
  target = cell
  return true
}
stage.addEventListener('pointermove', pick)
stage.addEventListener('click', event => { if (pick(event)) edit('place') })
stage.addEventListener('contextmenu', event => { if (pick(event)) { event.preventDefault(); edit('remove') } })
stage.addEventListener('wheel', event => {
  if (menu || panel.open || settings.view === '2d') return
  event.preventDefault()
  zoom = Math.max(.72, Math.min(1.48, zoom + Math.sign(event.deltaY) * .08))
}, { passive: false })

function loop(now: number) {
  const dt = (now - previous) / 1000
  previous = now
  let moving = false
  if (!menu && !panel.open) {
    const dx = Number(keys.has('d')) - Number(keys.has('a'))
    const dz = Number(keys.has('s')) - Number(keys.has('w'))
    if (dx || dz) {
      const { x, z } = world.avatar
      movementTime = Math.min(movementTime + dt, .25)
      while (movementTime >= movementTick) {
        move(world, dx, dz, movementTick, keys.has('shift'))
        movementTime -= movementTick
      }
      heading = Math.atan2(dx, dz)
      moving = x !== world.avatar.x || z !== world.avatar.z
      if (moving) {
        lastMovement = now
        mutation++
      }
      if (moving && now - lastFootstep > (keys.has('shift') ? 235 : 365)) {
        play('step', settings.sound)
        lastFootstep = now
      }
    } else movementTime = 0
    if (rover?.status === 'Running' && now >= nextStep) {
      const stock = world.stock
      stepRover(world, rover)
      nextStep = now + 355
      if (stock !== world.stock) {
        mutation++
        updateBrief()
        flash('+5 alloy delivered')
        play('salvage', settings.sound)
      } else if (rover.status !== 'Running') flash(rover.status)
    }
    markInteraction()
  } else movementTime = 0
  const jumpT = (now - jumpAt) / 565
  if (now - previousFrame > (menu || panel.open ? 33 : 0)) {
    view?.render({ world, settings, menu, target, part: selected, rotation, rover, revision, heading, moving, jump: jumpT < 1 && !settings.reduced ? Math.sin(jumpT * Math.PI) * .77 : 0, angle, zoom, time: now })
    previousFrame = now
  }
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
setInterval(() => {
  if (!menu && !panel.open && !writing && !activeStorageError && mutation !== savedMutation && performance.now() - lastMovement > 450) void save()
}, 850)

async function boot() {
  const result = await Promise.allSettled([loadSettings(), loadWorld('expedition'), loadWorld('creative')] as const)
  const [preferences, expedition, creative] = result
  if (preferences.status === 'fulfilled') settings = preferences.value
  for (const [mode, entry] of [['expedition', expedition], ['creative', creative]] as const) {
    if (entry.status === 'fulfilled') entries.set(mode, entry.value)
    else inaccessible.add(mode)
  }
  if (inaccessible.size) element('#menu-message').textContent = 'A save slot could not be opened. Existing data was kept.'
  updateModeButtons()
  await setView()
}
void boot()
