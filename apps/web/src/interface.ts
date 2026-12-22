import { instructions, partOrder, parts } from '../../../packages/sim/world.ts'

export const screen = `
  <div id="stage" class="stage"></div>
  <section id="title-screen" class="title-screen" aria-label="SystemCraft main menu">
    <header class="mast">
      <span class="wordmark"><i class="sigil" aria-hidden="true"></i>SYSTEMCRAFT</span>
      <button class="small-button title-settings" data-action="settings">⚙ <span>SETTINGS</span></button>
    </header>
    <div class="hero">
      <p class="overline"><span class="orange-dot"></span> THE COPPERWAKE EXPEDITION</p>
      <h1 aria-label="SystemCraft">SYSTEM<br>CRAFT<span>.</span></h1>
      <p class="pitch">An outpost gone quiet.<br>Put the coast back on the grid.</p>
      <div class="main-actions">
        <button class="launch" data-action="expedition" disabled><span>New expedition</span><b aria-hidden="true">↗</b></button>
        <button class="secondary" data-action="creative" disabled>Creative workshop <b aria-hidden="true">↗</b></button>
      </div>
      <a class="voxel-return" href="/">Return to Alder Coast</a>
      <p id="menu-message" class="menu-message" role="status"></p>
    </div>
    <div class="field-note"><span class="coordinates">SECTOR 01 / COASTAL GRID</span><span>Copperwake</span></div>
    <footer class="title-foot"><span><i class="green-dot"></i> LOCAL PLAY</span><span>WASD TO MOVE <i></i> MOUSE TO BUILD</span></footer>
  </section>

  <section id="game" class="game" aria-label="Playing Copperwake" hidden>
    <header class="hud-top">
      <button data-action="pause" class="station"><i class="sigil" aria-hidden="true"></i><span><small>COASTAL GRID / 01</small>Copperwake</span><kbd>Esc</kbd></button>
      <div class="hud-actions">
        <span id="save-state" class="save-state" role="status">Local world</span>
        <button class="small-button" data-action="rover" aria-label="Open rover console">▣ <span>ROVER</span></button>
        <button class="small-button" data-action="settings" aria-label="Open settings">⚙</button>
      </div>
    </header>
    <div id="brief" class="brief">
      <small><span class="orange-dot"></span> <span id="brief-tag">FIELD ORDER</span></small>
      <h2 id="brief-title">Light the harbor</h2>
      <p id="brief-text">Salvage the nearby orange crate for alloy.</p>
      <div class="objective"><span id="objective-indicator"></span><span id="objective-text">BEACON OFFLINE</span></div>
    </div>
    <div class="controls-overlay">
      <div class="touch-move" aria-label="Movement controls">
        <button aria-label="Move north" data-move="w">↑</button><button aria-label="Move west" data-move="a">←</button><button aria-label="Move south" data-move="s">↓</button><button aria-label="Move east" data-move="d">→</button>
      </div>
      <div class="kit">
        <div id="notice" class="notice" role="status"></div>
        <button class="interaction" data-action="interact" hidden><kbd>E</kbd> <span>Salvage crate</span></button>
        <div class="hotbar">
          ${partOrder.map((part, i) => `<button class="slot" data-part="${part}" aria-label="${parts[part].label}, ${parts[part].cost} alloy" aria-pressed="${i === 0}"><kbd>${i + 1}</kbd><i class="part-icon ${part}" aria-hidden="true"></i><span>${parts[part].label}</span></button>`).join('')}
          <div class="resource"><i></i><strong id="stock">4</strong><span>ALLOY</span></div>
        </div>
        <div class="toolstrip">
          <button data-action="rotate"><kbd>R</kbd> Rotate</button>
          <button data-action="place"><kbd>Enter</kbd> Place</button>
          <button data-action="remove"><kbd>X</kbd> Remove</button>
          <button data-action="undo"><kbd>U</kbd> Undo</button>
        </div>
      </div>
      <button class="small-button controls-button" data-action="controls" aria-label="Game controls">? <span>CONTROLS</span></button>
    </div>
  </section>

  <dialog id="panel">
    <div class="panel-inner">
      <header><div><p class="overline">SYSTEMCRAFT / COPPERWAKE</p><h2 id="panel-title"></h2></div><button class="small-button" data-action="close" aria-label="Close dialog">×</button></header>
      <div id="panel-body"></div>
    </div>
  </dialog>
`

export const panelContents = {
  settings: `
    <label>World view <select name="view"><option value="3d">3D diorama</option><option value="2d">2D map</option></select></label>
    <label>Graphics <select name="graphics"><option value="high">High</option><option value="low">Low</option></select></label>
    <label>Game audio <input type="checkbox" name="sound"></label>
    <label>Reduced motion <input type="checkbox" name="reduced"></label>
    <div class="panel-actions"><button data-action="export">Export world</button><button data-action="import">Import backup</button></div>
    <input name="backup" type="file" accept=".json,application/json" hidden>
    <p id="import-message" role="status"></p>
  `,
  pause: `
    <p>Your expedition is paused.</p>
    <div class="panel-actions"><button class="accent" data-action="close">Resume</button><button data-action="save">Save now</button><button data-action="title">Save &amp; return to title</button></div>
    <p id="pause-status" role="status"></p>
  `,
  rover: `
    <p>Send the rover three tiles north to the scrap bin. Collect, return to the dock, and deliver for <strong>5 alloy</strong>. The route runs one command at a time.</p>
    <div class="command-palette">${instructions.map(command => `<button data-command="${command}">${command}</button>`).join('')}</div>
    <ol id="route" class="route" aria-label="Program instructions"></ol>
    <div class="panel-actions"><button class="accent" data-action="run">Run route</button><button data-action="sample">Load sample route</button><button data-action="clear-route">Clear</button></div>
    <p id="rover-status" role="status"></p>
  `,
  controls: `
    <dl class="input-guide">
      <dt>Walk / sprint / jump</dt><dd>WASD / Shift / Space</dd>
      <dt>Orbit / zoom</dt><dd>Q or C / mouse wheel</dd>
      <dt>Building tile</dt><dd>Point or use the arrow keys</dd>
      <dt>Place / remove</dt><dd>Click or Enter / right-click or X</dd>
      <dt>Part / rotate / undo</dt><dd>1–4 / R / U</dd>
      <dt>Salvage / inspect</dt><dd>E near a crate, entrance, or dock</dd>
      <dt>Pause / save</dt><dd>Escape / Save now</dd>
    </dl>
    <p>Parts go on the dark grid. Bus tiles conduct in four directions. Relays conduct along their stripe. Worklights are terminal branches. Bulkheads block movement.</p>
  `,
}
