import { B } from '../../../../packages/sim/voxel/blocks.ts'
import { type Mode } from '../../../../packages/sim/voxel/game.ts'
import { isTool, label, stackSize, tools, type Item, type Stack } from '../../../../packages/sim/voxel/items.ts'
import type { Settings, Snapshot } from './storage.ts'

export const workshop = '?workshop=1'
export type Panel = 'worlds' | 'new' | 'settings' | 'controls' | 'credits' | 'pause' | 'inventory' | 'robot' | 'machine' | 'terminal' | 'mission' | 'robot-code' | 'robot-blocks' | 'network' | 'journal' | 'signal'
export const panels: Record<Panel,string> = {
  worlds: 'Local worlds',new: 'Create a world',settings: 'Settings',controls: 'Controls',credits: 'Credits',pause: 'Paused',
  inventory: 'Backpack',robot: 'Axle',machine: 'Machine',terminal: 'Field terminal',mission:'Engineering terminal','robot-code':'Axle','robot-blocks':'Axle',network:'Infrastructure console',journal:'Field journal',signal:'Signal desk',
}
export const screen = `
  <div id="voxel-stage"></div>
  <section id="sc-title" aria-label="Main menu">
    <header class="sc-menu-header">
      <span class="sc-logo" aria-hidden="true"><i></i></span>
      <span>COPPERWAKE</span>
    </header>
    <div class="sc-front">
      <p class="sc-edition">THE ALDER COAST</p>
      <h1>SystemCraft<span>.</span></h1>
      <nav class="sc-menu" aria-label="Worlds">
        <button type="button" data-action="continue" class="sc-feature">Play <span aria-hidden="true">→</span></button>
        <button type="button" data-action="new">Create New World</button>
        <button type="button" data-action="creative">Creative Mode</button>
        <button type="button" data-action="sandbox">System Design Sandbox <span aria-hidden="true">→</span></button>
        <a class="sc-button" href="${workshop}">Copperwake Workshop <span aria-hidden="true">↗</span></a>
      </nav>
      <nav class="sc-secondary" aria-label="Options">
        <button type="button" data-action="settings">Settings</button>
        <button type="button" data-action="controls">Controls</button>
        <button type="button" data-action="credits">Credits</button>
      </nav>
    </div>
    <footer><span>0.5.0</span><span id="sc-offline" hidden>Ready offline</span></footer>
  </section>
  <section id="sc-hud" aria-label="Game HUD" hidden>
    <div id="sc-locus" class="sc-locus"></div>
    <div id="sc-goal" class="sc-goal"></div>
    <div id="sc-vitals" class="sc-vitals"></div>
    <div class="sc-cross" aria-hidden="true"></div>
    <div class="sc-aim">
      <div id="sc-target"></div><div id="sc-interact"></div><div id="sc-network-coordinate" hidden></div>
      <progress id="sc-mining" max="1" value="0" aria-label="Mining progress" hidden></progress>
    </div>
    <div class="sc-belt">
      <div id="sc-item" class="sc-item"></div>
      <div id="sc-hotbar" class="sc-hotbar" aria-label="Hotbar"></div>
      <div class="sc-belt-help"><span><kbd>I</kbd> Backpack</span><span><kbd>J</kbd> Journal</span><span><kbd>Esc</kbd> / <kbd>P</kbd> Pause</span></div>
    </div>
    <div id="sc-notices" class="sc-notices" role="status"></div>
    <div id="sc-save" role="status"></div>
    <button type="button" id="sc-capture" data-action="capture" hidden>Click to look</button>
  </section>
  <div id="sc-global" role="status" hidden></div>
  <dialog id="sc-panel" aria-labelledby="sc-heading">
    <header><h2 id="sc-heading"></h2><button type="button" data-action="close" aria-label="Close panel">×</button></header>
    <div id="sc-body"></div>
  </dialog>
  <input id="sc-import" type="file" accept=".json,application/json" hidden>
`
export const esc = (text: string) => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export type Icon = (item: Item) => string

export function stackMarkup(entry: Stack | null | undefined, icon: Icon, infinite = false) {
  if (!entry) return ''
  const title = label(entry.item)
  const wear = isTool(entry.item) && entry.wear !== undefined ? Math.round(entry.wear/tools[entry.item].limit*100) : undefined
  return `<img src="${icon(entry.item)}" alt=""><span class="sc-count">${infinite ? '∞' : entry.count > 1 ? entry.count : ''}</span>${wear === undefined ? '' : `<i class="sc-wear" style="--wear:${wear}%"></i>`}<span class="sc-tip">${title}${wear === undefined ? '' : ` · ${wear}%`}</span>`
}

export function slots(inventory: (Stack|null)[], scope: string, icon: Icon, hot = false) {
  return inventory.map((entry,index) => `<button type="button" class="sc-slot${hot && index<9?' sc-quick':''}" data-scope="${scope}" data-slot="${index}" ${entry?'draggable="true"':''}
    aria-label="${entry ? `${label(entry.item)}, ${entry.count} of ${stackSize}` : `Empty slot ${index+1}`}">${stackMarkup(entry,icon)}</button>`).join('')
}
export function newWorld(mode: Mode, proposed: string) {
  return `<form id="sc-new-form">
    <label>World name <input name="name" maxlength="42" required value="${mode==='creative'?'Alder Workshop':'Alder Coast'}"></label>
    <label>Seed <span class="sc-field-inline"><input name="seed" maxlength="45" value="${proposed}" required><button type="button" data-action="random">Random</button></span></label>
    ${mode==='survival'?'<label>Difficulty <select name="difficulty"><option value="normal">Normal</option><option value="peaceful">Peaceful</option><option value="hard">Hard</option></select></label>':''}
    <p class="sc-note">${mode==='creative'?'Unlimited materials, immediate crafting and undo.':'Explore the coast, build a shelter and restore a stranded rover.'}</p>
    <button class="sc-feature" type="submit">Enter ${mode==='creative'?'Creative Mode':'world'} <span aria-hidden="true">→</span></button></form>`
}
export function listWorlds(worlds: Snapshot[]) {
  return `<div class="sc-world-list">${worlds.map(({value:w})=>`<button type="button" data-load="${w.id}"><span>${esc(w.name)}</span><small>${w.mode==='creative'?'Creative':'Survival'} · Seed ${w.seed}</small></button>`).join('')}</div>
  ${worlds.length ? '' : '<p class="sc-note">Create a world or import a local backup.</p>'}
  <div class="sc-actions"><button data-action="new">Create New World</button><button data-action="creative">Creative Mode</button><button data-action="import">Import backup</button></div>`
}
export function settingsForm(s: Settings) {
  const range = (name: keyof Settings, title: string, min: number,max: number,step: number) =>
    `<label>${title} <input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${s[name]}"><output>${s[name]}</output></label>`
  return `<form id="sc-settings-form">
    <label>Graphics <select name="graphics">${['low','medium','high'].map(x=>`<option value="${x}" ${x===s.graphics?'selected':''}>${x[0]!.toUpperCase()+x.slice(1)}</option>`).join('')}</select></label>
    ${range('fov','Field of view',52,105,1)}${range('sensitivity','Look sensitivity',.05,.6,.01)}
    <label class="sc-check"><input type="checkbox" name="bob" ${s.bob?'checked':''}> View bobbing</label>
    <label class="sc-check"><input type="checkbox" name="reduced" ${s.reduced?'checked':''}> Reduced motion</label>
    <section><h3>Audio</h3>${range('master','Master',0,1,.01)}${range('music','Music',0,1,.01)}${range('environment','Environment',0,1,.01)}${range('effects','Effects',0,1,.01)}</section>
    <div class="sc-actions"><button type="button" data-action="worlds">Local worlds &amp; backups</button><a class="sc-button" href="${workshop}">2D fallback</a></div>
  </form>`
}

export const controls = `<dl class="sc-controls">
  <dt>Move</dt><dd><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dd>
  <dt>Look</dt><dd>Mouse · Arrow keys</dd>
  <dt>Sprint / Jump / Crouch</dt><dd><kbd>Shift</kbd> <kbd>Space</kbd> <kbd>Ctrl</kbd></dd>
  <dt>Mine / Place</dt><dd>Hold left click / Right click · <kbd>R</kbd> / <kbd>T</kbd></dd>
  <dt>Interact / Backpack</dt><dd><kbd>E</kbd> / <kbd>I</kbd></dd>
  <dt>Scanner / Network report</dt><dd><kbd>N</kbd> / <kbd>B</kbd></dd>
  <dt>Journal / quick snack</dt><dd><kbd>J</kbd> / <kbd>F</kbd></dd>
  <dt>Hotbar</dt><dd>Scroll wheel · <kbd>1</kbd>–<kbd>9</kbd></dd>
  <dt>Camera / Screenshot mode</dt><dd><kbd>F5</kbd> / <kbd>H</kbd></dd>
  <dt>Undo in Creative</dt><dd><kbd>U</kbd></dd>
  <dt>Pause / Release mouse</dt><dd><kbd>Esc</kbd> or <kbd>P</kbd></dd>
  </dl>`
export const credits = `<p>SystemCraft · Copperwake</p><p>Original procedural artwork, world generation and sound design. Built with Three.js and TypeScript.</p><p>Barlow Condensed by Jeremy Tribby, distributed under the SIL Open Font License.</p>`
export const creativeItems = Array.from({length:B.CampKit},(_,i)=>i+1).filter(id=>id!==B.Water&&id!==B.Bedrock&&id!==B.ContractBoard) as Item[]
