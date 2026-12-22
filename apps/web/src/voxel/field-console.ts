import { guidedBfs } from '../../../../packages/curriculum/guided.ts'
import { assess, fixtures, missions, routeMission, scanBudget, type Assessment, type MissionId } from '../../../../packages/curriculum/missions.ts'
import { actions, fieldLimits, signals, type Run } from '../../../../packages/runner/fieldscript.ts'
import { key, type Cell } from '../../../../packages/sim/voxel/blocks.ts'
import { missionReward } from '../../../../packages/sim/voxel/engineering.ts'
import { type Game, type Order } from '../../../../packages/sim/voxel/game.ts'
import { label } from '../../../../packages/sim/voxel/items.ts'
import { esc } from './ui.ts'
import './field-console.css'

const language = `<details class="field-help"><summary>FieldScript 1 handbook</summary>
  <p>Read integers with <code>input(i)</code> and the input count with <code>len</code>. Assign a variable with <code>let x = 3</code>.
  Scratch memory starts at zero. Write <code>set i = value</code> and read <code>mem(i)</code>. Indices start at 0.</p>
  <p>Place a <code>loop:</code> label on its own line. Jump with <code>goto loop</code> or <code>if x &lt; 3 goto loop</code>. Use <code>and</code>, <code>or</code>,
  arithmetic and comparisons. Division truncates toward zero. <code>#</code> starts a comment.</p>
  <p><code>push x</code> appends mission output and <code>return x</code> ends a program. Mark a trace with <code>trace visit x</code>
  or use ${signals.filter(tag=>tag!=='visit').join(', ')}.</p>
  <p>${fieldLimits.steps.toLocaleString('en-US')} instructions and ${fieldLimits.evaluations.toLocaleString('en-US')} expression evaluations per case, ${fieldLimits.memory} scratch slots,
  ${fieldLimits.variables} integer variables, ${fieldLimits.trace} saved trace events, ${fieldLimits.output} output values and
  ${fieldLimits.lines} source lines. All values are signed 32-bit integers.</p></details>`

const robotStarter = `# Axle field controller
# input(0) is charge. input(1..3) hold your robot's X, Y, Z.
if input(0) < 20 goto dock
emit gather
emit deliver
return 0
dock:
emit return
return 0`
type MissionView = { id:MissionId; terminal: Cell; round:number; selected:number; source:string; results?:Assessment[]; error?:string }
const keywordPattern=/^(?:let|set|if|goto|trace|push|return|emit|input|mem|len|and|or|visit|compare|enqueue|dequeue|relax|update|choose|finish)$/
function highlight(source:string,active?:number) {
  return source.split('\n').map((line,i)=>{
    const content=(line.match(/#.*|[a-z][a-z0-9_]*:?|\d+|[^a-z0-9#]+/gi)??[]).map(token=>{
      const color=token.startsWith('#')?'comment':keywordPattern.test(token)?'keyword':/^\d/.test(token)?'number':token.endsWith(':')?'tag':''
      return color?`<b class="field-${color}">${esc(token)}</b>`:esc(token)
    }).join('')
    return `<span class="field-line${active===i+1?' current':''}">${content||' '}</span>`
  }).join('')
}
const editor = (source:string) => `<div class="field-editor"><pre aria-hidden="true">${highlight(source)}</pre>
  <textarea aria-label="FieldScript source" maxlength="${fieldLimits.source}" spellcheck="false" wrap="off" autocapitalize="off" autocomplete="off">${esc(source)}</textarea></div>`

function inspectFixture(id:MissionId,input:number[],run?:Run,step=0) {
  const trace=run?.trace[step]
  if (routeMission(id)) {
    const [w,,start,end,...tiles]=input
    const visited=run?.trace.slice(0,step+1).filter(event=>event.signal==='visit').map(event=>event.value)??[]
    return `<div class="field-grid" style="--grid:${w}" aria-label="Route map">${tiles.map((n,i)=>{
      const current=trace?.signal!=='execute'&&trace?.value===i&&trace.signal!=='finish'
      const onRoute=trace?.signal==='finish'&&run?.output.includes(i)
      return `<span class="${n?'':'blocked'} ${visited.includes(i)?'visited':''} ${current?'active':''} ${onRoute?'routed':''}" title="Tile ${i}${n?`, cost ${id==='bfs'?1:n}`:', wall'}"><b>${i}</b><small>${i===start?'Start':i===end?'Goal':n?(id==='bfs'?'·':n):'■'}</small></span>`
    }).join('')}</div>`
  }
  return `<div class="field-values" aria-label="Input slots">${input.map((n,i)=>`<span class="${id==='binary'&&trace?.signal==='compare'&&trace.value===i-1?'active':''}"><small>${i}</small><b>${n}</b></span>`).join('')||'Empty input'}</div>`
}
function traceView(run:Run|undefined,index:number, baseline?:number) {
  if(!run) return ''
  const event=run.trace[index]
  return `<div class="field-trace"><div class="field-replay"><b>Execution trace</b><div class="sc-actions">
    <button data-field="prev" aria-label="Previous step">←</button><button data-field="next" aria-label="Next step">→</button>
    <input type="range" data-field="seek" aria-label="Trace position" min="0" max="${Math.max(0,run.trace.length-1)}" value="${index}"></div>
    <output data-field-step aria-live="polite">${event?`Step ${event.step} · Line ${event.line} · ${event.signal}${event.value===undefined?'':` ${event.value}`}${event.action?` ${event.action}`:''}`:'No steps recorded.'}</output></div>
    <small>${run.steps} instructions · ${run.cells} variable and written scratch slots${baseline===undefined?'':` · Linear baseline ${baseline} instructions`}${run.traceTruncated?' · Trace capped':''}</small></div>`
}

export class FieldConsole {
  mission: MissionView | undefined
  private source = robotStarter
  private edited: Order[] = []
  private prepared: Order[] = []
  private robotRun: Run | undefined
  private error = ''
  private next = 0
  private step = 0
  private world = ''
  private drafts = new Map<MissionId,string>()

  constructor(private body:HTMLElement, private game:()=>Game|undefined, private exit:()=>void, private save:()=>void) {
    body.addEventListener('click',e=>{
      const target=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-field]')
      if(target) this.click(target)
    })
    body.addEventListener('input',e=>this.input(e.target))
    body.addEventListener('change',e=>{
      const target=e.target as HTMLSelectElement
      if(target.dataset.field!=='case'||!this.mission) return
      const hadResult=Boolean(this.mission.results)
      this.mission.selected=Number(target.value)
      if(hadResult) this.runMission()
      else this.renderMission('option')
    })
  }
  useWorld(id:string) {
    if(this.world===id) return
    this.world=id
    this.mission=undefined
    this.drafts.clear()
    this.source=robotStarter
    this.edited=[]
    this.prepared=[]
    this.robotRun=undefined
    this.error=''
    this.next=this.step=0
  }
  select(id:MissionId,terminal:Cell) {
    const game=this.game()!
    const round=game.save.engineering.completed[id]?.round??0
    this.mission={id,terminal,round,selected:0,source:this.drafts.get(id)??missions[id].starter}
    this.step=0
  }
  renderMission(focus?:'option'|'run'|'generate'|'apply'|'editor'|'claim') {
    if(!this.mission) return
    const game=this.game()!, m=this.mission, mission=missions[m.id]
    const current=game.save.engineering.completed[m.id]
    const cases=fixtures(m.id,game.save.seed,m.round)
    const result=m.results?.[m.selected], input=cases[m.selected]?.input??[]
    const passed=m.results?.filter(item=>item.passed).length
    const example=mission.reference(input)
    const ready=passed===cases.length&&(!current||m.round>current.round)
    this.body.innerHTML=`<div class="field-desk" data-field-mode="mission">
      <div class="field-intro"><div><p class="field-topic">${mission.topic}</p><h3>${mission.name}</h3><p>${mission.description}</p></div>
      <div class="field-ticket">${current?'Restored':'Reward'}<small>${mission.reward}</small>
      <button data-action="terminal-back">Terminal missions</button></div></div>
      <div class="field-columns"><section aria-label="Program">
      <div class="field-bar"><span>Controller / FieldScript 1</span><button data-field="reset">Reset starter</button></div>
      ${editor(m.source)}
      <div class="sc-actions field-actions"><button class="sc-feature" data-field="run">Run tests</button>
      <button data-field="apply" ${ready?'':'disabled'}>Apply to world</button></div>
      <div class="field-status" role="status">${m.error?esc(m.error):m.results?`${passed} of ${cases.length} cases passed.${ready?' Controller ready to apply.':''}`:current?'Controller online. Generate a survey to replay.':'Run the public tests to check your program.'}</div>
      ${current?`<div class="sc-actions"><button data-field="generate" ${m.round>current.round||current.round>=9999?'disabled':''}>Generate replay</button>
       ${current.unclaimed?`<button data-field="claim">Collect ${current.unclaimed} ${label(missionReward(m.id)[0])}</button>`:''}</div>`:''}
      ${traceView(result?.run,this.step,result?.baseline)}
      ${current&&m.selected===(m.round?1:0)?`<small>Best certified run on this case · ${current.best} instructions</small>`:''}
      </section><section class="field-bench" aria-label="Test bench">
       <div class="field-bar"><span>Test bench</span><select data-field="case" aria-label="Test case">${cases.map((fixture,i)=>`<option value="${i}" ${m.selected===i?'selected':''}>${fixture.name}${m.results?.[i]?(m.results[i]!.passed?' · Pass':' · Fail'):''}</option>`).join('')}</select></div>
       <div data-field-diagram>${inspectFixture(m.id,input,result?.run,this.step)}</div>
       <p class="field-contract">${esc(mission.contract)}</p>
       ${result?'':`<p class="field-contract">Expected return ${example.answer}${example.output?.length?` · output [${example.output.join(', ')}]`:''}</p>`}
       ${result?`<p class="field-verdict ${result.passed?'pass':'fail'}">${result.run.error?esc(result.run.error):
         `Returned ${result.run.answer??'nothing'} · expected ${result.expected.answer}${result.run.output.length?` · sent [${result.run.output.join(', ')}]`:''}${m.id==='binary'?` · ${result.run.scans} / ${scanBudget(input)} distinct scans`:''}${result.expected.output?.length?` · expected output [${result.expected.output.join(', ')}]`:''}${routeMission(m.id)&&!result.passed?' · Check every route tile and its total cost.':''}`}</p>`:''}
       <details class="field-help"><summary>Hint</summary><p>${esc(mission.hint)}</p>
       ${m.id==='bfs'?'<button data-field="guided">Load guided BFS</button>':''}</details>
       <details class="field-help"><summary>Time and space</summary><p>${esc(mission.complexity)} Instruction counts describe these runs.</p></details>
       ${language}
      </section></div></div>`
    this.bindEditor(m.source)
    this.body.querySelector<HTMLElement>(focus==='option'?'[data-field=case]':focus==='editor'?'textarea':focus?`[data-field=${focus}]`:'textarea')?.focus({preventScroll:true})
  }

  renderRobot(mode:'blocks'|'code', focus?:string) {
    const g=this.game()!, bot=g.save.robot
    const plan=mode==='blocks'?this.edited:this.prepared
    this.body.innerHTML=`<div class="field-desk" data-field-mode="${mode}">
    <div class="field-intro"><div><p class="field-topic">Axle field controller</p><h3>${mode==='blocks'?'Logic blocks':'FieldScript 1'}</h3><p>${Math.round(bot.battery)}% charge · ${esc(bot.status)}</p></div><button data-action="robot-basic">Command queue</button></div>
    <div class="field-columns"><section aria-label="Robot program">
    ${mode==='code'?`<div class="field-bar"><span>Program</span><button data-field="reset">Reset starter</button></div>${editor(this.source)}
      <div class="sc-actions field-actions"><button class="sc-feature" data-field="build">Build orders</button></div>
      <div class="field-status" role="status">${esc(this.error|| (this.robotRun?`${plan.length} orders prepared.`:'Preview your orders before dispatch.'))}</div>
      ${traceView(this.robotRun,this.step)}`:
      `<p>Link up to ${fieldLimits.orders} blocks. Put Follow last to keep Axle at your side.</p>
       <div class="field-bricks">${Object.entries(actions).filter(([id])=>!['waypoint','inspect','repair'].includes(id)).map(([id,title])=>`<button data-field="add" data-block="${id}" ${plan.length>=fieldLimits.orders?'disabled':''}>+ ${title}</button>`).join('')}</div>
       <button data-field="clear">Clear blocks</button>`}
    </section><section class="field-bench"><div class="field-bar">Dispatch sequence</div>
    <ol class="field-orders">${plan.map((o,i)=>`<li class="${i===this.next?'active':''}"><b>${o.command}${o.target?` · ${key(o.target)}`:''}</b>
      ${mode==='blocks'?`<span><button data-field="up" data-index="${i}" aria-label="Move ${o.command} up" ${i?'':'disabled'}>↑</button>
      <button data-field="remove" data-index="${i}" aria-label="Remove ${o.command}">×</button></span>`:''}</li>`).join('')}</ol>
    <div class="sc-actions"><button class="sc-feature" data-field="dispatch" ${plan.length?'':'disabled'}>Dispatch plan</button>
      <button data-field="dispatch-step" ${this.next<plan.length?'':'disabled'}>Dispatch next step</button></div>
    ${g.robotLog.length?`<div class="field-history"><b>Last physical moves</b><ol>${g.robotLog.slice(-5).map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div>`: ''}
    ${mode==='code'?`<p><code>emit gather</code> collects wood. Also available: follow, copper, return, deliver, explore, wait, and waypoint x, y, z. Use <code>emit inspect x, y, z</code> to inspect a machine or <code>emit repair x, y, z</code> to restore an isolated machine with the maintenance blueprint.
      <code>input(0)</code> reads charge. Inputs 1–3 give Axle’s current coordinates. Input 4 counts placed machines. Each machine adds 7 values starting at input 5: x, y, z, powered, isolated, backlog and interrupted patch (0 or 1). Inputs are a snapshot taken when you build orders.</p>${language}`:''}
    </section></div></div>`
    if(mode==='code') this.bindEditor(this.source)
    this.body.querySelector<HTMLElement>(focus?`[data-field="${focus}"]`:mode==='code'?'textarea':'[data-field=add]')?.focus({preventScroll:true})
  }

  private bindEditor(source:string) {
    const textarea=this.body.querySelector('textarea')!
    const pre=textarea.previousElementSibling!
    textarea.value=source
    textarea.onscroll=()=>{pre.scrollTop=textarea.scrollTop;pre.scrollLeft=textarea.scrollLeft}
  }
  private runMission(focus:'option'|'run'='option') {
    const m=this.mission, g=this.game()
    if(!m||!g) return
    this.step=0
    m.error=undefined
    try { m.results=assess(m.id,m.source,g.save.seed,m.round,m.selected) }
    catch(error) {m.error=(error as Error).message;m.results=undefined}
    this.renderMission(focus)
  }
  private input(target:EventTarget|null) {
    if(!(target instanceof HTMLElement)) return
    const mode=target.closest<HTMLElement>('[data-field-mode]')?.dataset.fieldMode
    if(target instanceof HTMLTextAreaElement) {
      if(mode==='mission'&&this.mission) {
        this.mission.source=target.value
        this.drafts.set(this.mission.id,target.value)
        if(this.mission.results) {
          this.mission.results=undefined
          const current=this.mission
          const cases=fixtures(current.id,this.game()!.save.seed,current.round)
          const options=this.body.querySelectorAll<HTMLOptionElement>('[data-field=case] option')
          options.forEach((option,i)=>{option.textContent=cases[i]!.name})
          const diagram=this.body.querySelector('[data-field-diagram]')
          if(diagram) diagram.innerHTML=inspectFixture(current.id,cases[current.selected]!.input)
        }
      } else {
        this.source=target.value
        this.prepared=[]
        this.robotRun=undefined
        this.body.querySelector('.field-orders')?.replaceChildren()
        this.next=0
      }
      for(const control of this.body.querySelectorAll<HTMLButtonElement>('[data-field=apply],[data-field=dispatch],[data-field=dispatch-step]')) control.disabled=true
      const pre=target.previousElementSibling!
      pre.innerHTML=highlight(target.value)
      const status=this.body.querySelector('.field-status')
      if(status) status.textContent='Edited · run the controller again.'
      const verdict=this.body.querySelector('.field-verdict')
      if(verdict) verdict.remove()
      this.body.querySelector('.field-trace')?.remove()
    } else if(target instanceof HTMLInputElement&&target.dataset.field==='seek') this.seek(Number(target.value),mode==='mission')
  }
  private seek(index:number,mission:boolean) {
    const m=this.mission, result=mission?m?.results?.[m.selected]:undefined
    const run=mission?result?.run:this.robotRun
    if(!run?.trace.length) return
    this.step=Math.max(0,Math.min(index,run.trace.length-1))
    const event=run.trace[this.step]!
    const output=this.body.querySelector('output[data-field-step]')!
    output.textContent=`Step ${event.step} · Line ${event.line} · ${event.signal}${event.value===undefined?'':` ${event.value}`}${event.action?` ${event.action}`:''}`
    this.body.querySelector<HTMLInputElement>('[data-field=seek]')!.value=String(this.step)
    const pre=this.body.querySelector('pre')!
    pre.querySelector('.current')?.classList.remove('current')
    pre.children[event.line-1]?.classList.add('current')
    if(m&&result) {
      const diagram=this.body.querySelector('[data-field-diagram]')
      if(diagram) diagram.innerHTML=inspectFixture(m.id,result.input,run,this.step)
    }
  }
  private click(button:HTMLButtonElement) {
    const action=button.dataset.field, g=this.game()
    if(!g) return
    const mode=button.closest<HTMLElement>('[data-field-mode]')?.dataset.fieldMode
    if(action==='prev'||action==='next') {this.seek(this.step+(action==='next'?1:-1),mode==='mission');return}
    if(mode==='mission'&&this.mission) {
      const m=this.mission
      if(action==='run') {this.runMission('run');return}
      if(action==='reset'||action==='guided'&&m.id==='bfs') {
        m.source=action==='guided'?guidedBfs:missions[m.id].starter
        this.drafts.set(m.id,m.source)
        m.results=undefined;m.error=undefined;this.step=0
      }
      if(action==='generate') {
        m.round=(g.save.engineering.completed[m.id]?.round??0)+1
        m.selected=this.step=0;m.results=undefined;m.error=undefined
      }
      if(action==='apply') {
        if(g.completeMission(m.id,m.source,m.round,m.terminal)) {this.save();this.exit();return}
        m.error='This controller could not be applied. Check the tests and terminal.'
      }
      if(action==='claim') {
        if(g.claim(m.id)) this.save()
        else m.error='Make room in the backpack to collect the reward.'
      }
      this.renderMission(action==='reset'||action==='guided'?'editor':action==='claim'?'claim':action==='generate'?'generate':'apply')
      return
    }
    if(mode!=='blocks'&&mode!=='code') return
    const n=Number(button.dataset.index)
    if(mode==='blocks') {
      if(action==='add'&&this.edited.length<fieldLimits.orders&&Object.hasOwn(actions,button.dataset.block??'')) {
        this.edited.push({command:actions[button.dataset.block as keyof typeof actions]});this.next=0
      }
      if(action==='remove') { this.edited.splice(n,1);this.next=0 }
      if(action==='up'&&n>0&&n<this.edited.length) {this.edited.splice(n-1,0,...this.edited.splice(n,1));this.next=0}
      if(action==='clear') {this.edited=[];this.next=0}
    } else {
      if(action==='reset') {this.source=robotStarter;this.prepared=[];this.robotRun=undefined;this.error='';this.step=this.next=0}
      if(action==='build') {
        this.prepared=[];this.robotRun=undefined;this.error='';this.step=this.next=0
        try {
          const {run,orders}=g.prepareRobot(this.source)
          this.robotRun=run
          if(run.error) this.error=run.error
          else if(!orders.length) this.error='No orders emitted. Add an emit instruction.'
          else this.prepared=orders
        } catch(error) {this.error=(error as Error).message}
      }
    }
    const plan=mode==='code'?this.prepared:this.edited
    if(action==='dispatch'||action==='dispatch-step') {
      const orders=action==='dispatch'?plan:plan.slice(this.next,this.next+1)
      if(orders.length) {g.program(orders);this.next=action==='dispatch'?0:this.next+1;this.exit();return}
    }
    this.renderRobot(mode,action==='build'?'build':action==='clear'?'clear':action==='add'?'add':undefined)
  }
}
