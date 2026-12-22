import { contractById, contracts, type ContractId } from '../../../../packages/sim/network/missions.ts'
import { hardware, integer, limits, policies, ranges, readConfig, workloads, type Config, type Kind } from '../../../../packages/sim/network/schema.ts'
import { cell, key, type Cell } from '../../../../packages/sim/voxel/blocks.ts'
import type { Game } from '../../../../packages/sim/voxel/game.ts'
import { facilities, nearbyFacility, speedOptions, validateBlueprint, type Blueprint, type Facility } from '../../../../packages/sim/voxel/infrastructure.ts'
import { esc } from './ui.ts'
import './network-console.css'

type Tab='process'|'monitor'|'contracts'|'blueprints'
const fields:Record<Kind,readonly (keyof Config)[]>={client:['workload','rate','keyspace','timeout','retries','health'],
  compute:['capacity','service','backlog','weight','health'],balancer:['policy','health'],database:['capacity','service','backlog','replication'],
  cache:['capacity','entries','ttl','service','backlog','health'],queue:['backlog'],worker:['capacity','service','backlog'],gateway:['health'],
  monitor:[],backup:['capacity','service','backlog']}
const labels:Record<keyof Config,string>={workload:'Workload preset',rate:'Requests per second',capacity:'Concurrent slots',service:'Service time (ms)',
  backlog:'Queue capacity',ttl:'Cache TTL (ms)',entries:'Cache entries',keyspace:'Distinct keys',policy:'Routing policy',weight:'Server weight',
  timeout:'Attempt timeout (ms)',retries:'Retry budget',health:'Health-check interval (ms)',replication:'Replication delay (ms)'}
const number=(v:number|null,suffix='',digits=0)=>v===null?'—':`${Number(v.toFixed(digits))}${suffix}`
const percent=(v:number|null)=>v===null?'—':number(v*100,'%')
const metric=(title:string,value:string|number)=>`<div><dt>${title}</dt><dd>${value}</dd></div>`
const cmd=(name:string,text:string,extra='')=>`<button type="button" data-net="${name}" ${extra}>${text}</button>`
function input(field:keyof Config,config:Config) {
  if(field==='policy'||field==='workload') {
    const options=field==='policy'?policies:workloads
    return `<label>${labels[field]}<select name="${field}">${options.map(value=>`<option ${value===config[field]?'selected':''}>${value}</option>`).join('')}</select></label>`
  }
  const [min,max]=ranges[field]
  return `<label>${labels[field]}<input name="${field}" type="number" min="${min}" max="${max}" value="${config[field]}" required></label>`
}

export class NetworkConsole {
  private tab: Tab='monitor'
  private point: Cell|undefined
  private scope: Facility|undefined
  private selection: ContractId='first'
  private chosen: Blueprint|undefined
  private title=''
  private message=''
  constructor(private readonly body:HTMLElement,private readonly getGame:()=>Game|undefined,private readonly changed:()=>void,
    private readonly leave:()=>void,private readonly audio:(tone:'patch'|'alert'|'confirm')=>void) {}
  open(point?:Cell,scope?:Facility) {
    this.point=point;this.scope=scope;this.message=''
    this.tab=scope?'contracts':point?'process':'monitor'
    if(scope) this.selection=contracts.find(c=>c.site===scope)!.id
  }
  reset() {this.open();this.chosen=undefined;this.title='';this.selection='first'}
  render() {
    const game=this.getGame()
    if(!game)return
    const net=game.infrastructure, node=this.point&&net.state.nodes[key(this.point)], site=this.scope&&facilities[this.scope]
    const tab=(id:Tab,label:string)=>cmd(id,label,`aria-pressed="${id===this.tab}"`)
    this.body.innerHTML=`<div class="net-desk" data-net-console><div class="net-intro"><div>
      <h3>${site?site.name:node?hardware[node.kind].name:net.state.lab?'System Design Sandbox':'Network scanner'}</h3>
      <p>${this.point?`Grid ${key(this.point)} · `:''}Network seed ${net.state.seed}</p></div>
      <span class="net-marker"><i></i>${net.state.paused?'Simulation paused':'Simulation running'}</span></div>
      <nav class="net-tabs" aria-label="Network views">${node?tab('process','Machine'):''}${tab('monitor','Network report')}
      ${this.scope||game.creative?tab('contracts','Contracts'):''}${game.creative?tab('blueprints','Blueprints'):''}</nav>
      <div class="net-message" role="status">${esc(this.message)}</div>
      ${this.tab==='process'&&this.point&&node?this.process(game,key(this.point),node):this.tab==='contracts'?this.contracts(game):this.tab==='blueprints'?this.blueprints(game):this.monitor(game)}</div>`
    this.refresh()
  }
  private process(game:Game,id:string,node:{kind:Kind;config:Config;isolated:boolean}) {
    const net=game.infrastructure, choices=net.choices(id), info=hardware[node.kind]
    const incoming=net.state.links.filter(e=>e.to===id)
    const connections=choices.map(e=>`<li><span><b>${hardware[e.kind].name}</b><small>${e.to} · ${e.distance<0?'Conduit interrupted':`${e.distance} hops`}</small></span>
      ${cmd(e.installed?'unpatch':'patch',e.installed?'Unpatch':'Patch',`data-target="${e.to}" ${e.distance<0&&!e.installed?'disabled':''}`)}</li>`).join('')
    const canFail=game.creative||!!nearbyFacility(game.save.player)
    const canRepair=game.creative||net.state.completed.database||net.state.completed.queue
    const observations=node.kind==='monitor'?game.factory.observation(id):[]
    const materials=node.kind==='monitor' ? `<section><h4>Physical production</h4>${observations.length?`<ul class="net-list">${observations.map(press=>`<li>Press ${esc(press.address)} · ${press.status}<small>${press.input} input · ${press.output} output${press.target===undefined?'':` · Locker target ${press.target}`}</small></li>`).join('')}</ul>`:'<p>Connect a nearby ore press to this station through data conduit or face contact.</p>'}</section>` : ''
    return `<div class="net-columns"><section><p>${info.description}</p><div data-net-stats></div>${materials}
      <div class="sc-actions">${canFail?cmd('fault',node.isolated?'Restore machine':'Isolate machine'):''}
      ${game.save.robot.repaired?cmd('axle-inspect','Send Axle to inspect'):''}${game.save.robot.repaired&&canRepair&&node.isolated?cmd('axle-repair','Send Axle to repair'):''}</div>
      ${fields[node.kind].length?`<form id="net-config" class="net-config"><h4>Configuration</h4>${fields[node.kind].map(f=>input(f,node.config)).join('')}
      <button class="sc-feature" type="submit">Apply configuration</button></form>`:''}</section>
      <section class="net-patch"><h4>Directional patches</h4><p>Touch compatible machines face to face or bridge them with data conduit. Power enters on the separate copper bus.</p>
      <h5>Outputs</h5>${connections?`<ul>${connections}</ul>`:'<p>No compatible outputs within the attached conduit.</p>'}
      <h5>Inputs</h5>${incoming.length?`<ul>${incoming.map(e=>`<li><span>${hardware[net.state.nodes[e.from]!.kind].name} · ${e.from}</span><small>${net.paths.has(`${e.from}>${id}`)?'Patched':'Interrupted'}</small></li>`).join('')}</ul>`:'<p>No incoming patches.</p>'}</section></div>`
  }
  private monitor(game:Game) {
    const {state}=game.infrastructure
    return `<div class="net-controls sc-actions" aria-label="Simulation control">
      ${cmd('play',state.paused?'Resume simulation':'Pause simulation','class="sc-feature"')}${cmd('step','Single step',state.paused?'':'disabled')}${cmd('reset','Reset simulation')}
      ${speedOptions.map(n=>cmd('speed',`${n}×`,`data-speed="${n}" aria-pressed="${n===state.speed}"`)).join('')}</div>
      <div data-net-report></div><p class="net-caption">Totals since reset. Rates and completed-request latency use the trailing 10 seconds. Read packets are green, writes amber and jobs blue.</p>
      <details class="net-details"><summary>Network map and measurements</summary><div data-net-map></div></details>
      ${game.creative?`<form id="net-seed" class="net-inline"><label>Replay seed <input type="number" name="seed" value="${state.seed}" min="0" max="4294967295" required></label><button type="submit">Replay seed</button></form>`:''}`
  }
  private contracts(game:Game) {
    const net=game.infrastructure, listed=this.scope?contracts.filter(c=>c.site===this.scope):contracts
    const selected=listed.find(c=>c.id===this.selection)??listed[0]!
    const trial=net.trial
    const match=trial?.contract.id===selected.id
    return `<div class="net-columns net-contracts"><section aria-label="Available contracts">
      ${listed.map(c=>cmd('contract',`${c.name}${net.state.completed[c.id]?' <span aria-label="Commissioned">✓</span>':''}`,`data-contract="${c.id}" aria-pressed="${selected.id===c.id}"`)).join('')}</section>
      <section><h4>${selected.name}</h4><p>${selected.brief}</p><p class="net-goal">${selected.goal}</p>
      <details class="net-details"><summary>Engineering hint</summary><p>${selected.hint}</p></details>
      <details class="net-details"><summary>When commissioned</summary><p>${selected.outcome} First commission rewards 3 copper and 2 iron in Survival.</p></details>
      <div class="sc-actions">${this.scope==='relay'&&!game.creative&&!net.state.kit?cmd('kit','Collect starter kit'):''}
      ${this.scope&&!net.state.lab?'<button type="button" data-action="sandbox">Open System Design Sandbox</button>':''}
      ${!match?cmd('trial',net.state.completed[selected.id]?'Run seeded replay':'Run commissioning test',`data-contract="${selected.id}" class="sc-feature"`):''}
      ${match?cmd('cancel-trial','End test'):''}${match?cmd('claim','Commission facility','disabled'):''}</div>
      ${match?'<div data-net-trial></div>':'<p class="net-caption">The trial uses the powered machines on this site at launch. The submitted layout stays fixed during scoring.</p>'}</section></div>`
  }
  private blueprints(game:Game) {
    const {state}=game.infrastructure, p=game.save.player
    return `<div class="net-columns"><section><h4>Record the network</h4><p>Store powered hardware and patch routes as a portable local blueprint. Leave a clear area for the copy.</p>
      <form id="net-blueprint-save" class="net-inline"><label>Blueprint name <input name="name" maxlength="40" required value="Field network"></label><button type="submit" ${state.blueprints.length>=4?'disabled':''}>Store locally</button></form>
      <div class="sc-actions">${cmd('export-blueprint','Export blueprint')}</div>
      <ul class="net-list">${state.blueprints.map((entry,i)=>`<li>${esc(entry.name)} ${cmd('load-blueprint','Select',`data-index="${i}" aria-label="Select ${esc(entry.name)}"`)} ${cmd('forget-blueprint','Remove',`data-index="${i}" aria-label="Remove ${esc(entry.name)}"`)}</li>`).join('')}</ul></section>
      <section><h4>Build a blueprint</h4><label>Import blueprint JSON <input id="net-file" type="file" accept=".json,application/json"></label>
      ${this.chosen?`<p>${esc(this.title)} · ${this.chosen.blocks.length} blocks · ${this.chosen.links.length} patches</p>
      <form id="net-build" class="net-config"><p class="net-caption">Anchor is the first machine’s grid position. Other blocks use its relative coordinates.</p>
      ${[['X',Math.floor(p.x)+3],['Y',Math.floor(p.y)],['Z',Math.floor(p.z)]].map(([axis,value])=>`<label>Anchor ${axis} <input required type="number" name="${axis}" value="${value}"></label>`).join('')}
      <button class="sc-feature" type="submit">Build blueprint</button></form>`:'<p>Select a saved blueprint or import a file.</p>'}</section></div>`
  }
  refresh() {
    const game=this.getGame(), desk=this.body.querySelector('[data-net-console]')
    if(!game||!desk)return
    const net=game.infrastructure, live=net.live, id=this.point&&key(this.point), node=id?net.state.nodes[id]:undefined
    const stats=desk.querySelector('[data-net-stats]'), s=id?live.inspect(id):undefined
    if(stats&&node&&s) {
      const detail=node.kind==='database'||node.kind==='backup'?metric('Reads / writes',`${s.reads} / ${s.writes}`)+metric('Replicas received',s.replicas)+metric('Replica drops',s.droppedReplicas)+metric('Stored keys',s.stored):
        node.kind==='cache'?metric('Cache hit ratio',percent(s.hitRate))+metric('Hits / misses',`${s.hits} / ${s.misses}`)+metric('Evictions',s.evictions)+metric('Occupied entries',s.cacheSize):
        node.kind==='queue'?metric('Peak backlog',s.peak)+metric('Finished jobs',s.completed):''
      const dispatch=Object.entries(s.dispatch).map(([to,n])=>`<li>${hardware[net.state.nodes[to]?.kind??'monitor'].name} · ${esc(to)} <b>${n}</b></li>`).join('')
      stats.innerHTML=`<dl class="net-metrics">${metric('Status',s.online?'Online':node.isolated?'Isolated':'Unpowered')}${metric('Draw',`${s.online?hardware[node.kind].watts:0} W`)}
      ${metric('Incoming / second',number(s.arrivals,'',1))}${metric('Processed / second',number(s.processing,'',1))}${metric('Busy / slots',`${s.busy} / ${s.capacity}`)}
      ${metric('Queue / limit',`${s.waiting} / ${node.config.backlog}`)}${metric('Mean service',number(s.meanService,' ms',1))}${metric('Utilization',percent(s.utilization))}
      ${metric('Availability',percent(s.availability))}${metric('Failures',s.failures)}${detail}</dl>${dispatch?`<h5>Traffic distribution</h5><ul class="net-list">${dispatch}</ul>`:''}`
    }
    const report=desk.querySelector('[data-net-report]')
    if(report) {
      const r=live.report()
      report.innerHTML=`<dl class="net-metrics">${metric('Virtual time',number(r.time/1000,' s',1))}${metric('Generated',r.generated)}${metric('Completed',r.completed)}
      ${metric('Failed',r.failed)}${metric('In flight',r.inFlight)}${metric('Throughput',number(r.throughput,' req/s',1))}${metric('Error rate',percent(r.errorRate))}
      ${metric('Average',number(r.average,' ms'))}${metric('Median',number(r.median,' ms'))}${metric('P95',number(r.p95,' ms'))}${metric('P99',number(r.p99,' ms'))}
      ${metric('Latency samples',r.samples)}${metric('Retries / timeouts',`${r.retries} / ${r.timeouts}`)}${metric('Power',`${r.watts} W`)}
      ${metric('Energy',number(r.energy,' Wh',3))}${metric('Estimated cost',r.cost)}</dl>
      ${Object.keys(r.errors).length?`<p class="net-caption">Failures · ${Object.entries(r.errors).map(([name,count])=>`${esc(name)} ${count}`).join(' · ')}</p>`:''}`
      const map=desk.querySelector('[data-net-map]')
      if(map?.parentElement?.hasAttribute('open')) {
        const nodes=Object.entries(net.state.nodes)
        map.innerHTML=nodes.length?`<table class="net-map"><thead><tr><th>Location</th><th>Power</th><th>Backlog</th><th>Traffic</th><th>Outputs</th></tr></thead><tbody>
        ${nodes.map(([id,n])=>{const state=live.indicator(id), stats=live.inspect(id), links=net.state.links.filter(l=>l.from===id);return `<tr><th scope="row">${hardware[n.kind].name}<small>${id}</small></th>
        <td>${state?.online?'Online':'Offline'}</td><td>${state?.backlog??'—'}</td><td>${!stats?'—':n.kind==='database'||n.kind==='backup'?`Reads ${stats.reads} · Writes ${stats.writes||stats.replicas}`:`${stats.completed} completed`}</td><td>${links.map(e=>`${e.to} ${net.paths.has(`${e.from}>${e.to}`)?'✓':'×'}`).join('<br>')||'—'}</td></tr>`}).join('')}</tbody></table>`:'<p>Place a client and server, connect their power, then patch the client output in its inspector.</p>'
      }
    }
    const trial=net.trial, run=desk.querySelector('[data-net-trial]')
    if(trial&&run) {
      const score=trial.score()
      const {report:r}=score
      run.innerHTML=`<p>${trial.finished?(score.passed?'Passed. Ready to commission.':'Targets missed. Refine your layout and run again.'):'Test in progress'} · Seed ${trial.seed}</p>
      <dl class="net-metrics">${metric('Time',number(r.time/1000,' s',1))}${metric('Completed',r.completed)}${metric('Failed',r.failed)}${metric('P95',number(r.p95,' ms'))}${metric('Cost',r.cost)}</dl>
      ${trial.finished?`<ul class="net-list">${score.checks.map(c=>`<li>${c.passed?'Met':'Missed'} · ${c.name}</li>`).join('')}</ul>`:''}`
      const claim=desk.querySelector<HTMLButtonElement>('[data-net=claim]')
      if(claim)claim.disabled=!score.passed
    }
  }
  click(button:HTMLElement) {
    const game=this.getGame(), action=button.dataset.net
    if(!game||!action) return false
    const net=game.infrastructure, {state}=net, point=this.point, id=point&&key(point), node=id?state.nodes[id]:undefined
    const target=button.dataset.target, contract=contractById(button.dataset.contract), slot=Number(button.dataset.index)
    if(!['process','monitor','contracts','blueprints'].includes(action))this.message=''
    try {
      switch(action) {
        case 'process':case 'monitor':case 'contracts':case 'blueprints': this.tab=action;break
        case 'patch':case 'unpatch':
          if(!id||!target||!net.patch(id,target,action==='patch')) this.message='Attach a valid conduit to a compatible port first.'
          else this.audio('patch')
          break
        case 'fault':
          if(id&&node&&(game.creative||nearbyFacility(game.save.player))) {net.isolate(id,!node.isolated);this.audio(node.isolated?'alert':'confirm')}
          break
        case 'axle-inspect':case 'axle-repair':
          if(point&&node&&game.save.robot.repaired) {game.program([{command:action==='axle-repair'?'Repair machine':'Inspect machine',target:point}]);this.changed();this.leave();return true}
          break
        case 'play':state.paused=!state.paused;break
        case 'step':if(state.paused)net.step();break
        case 'reset':net.reset();this.message='Simulation reset from the same seed.';break
        case 'speed':{const speed=speedOptions.find(n=>n===Number(button.dataset.speed));if(speed)state.speed=speed;break}
        case 'contract':if(contract)this.selection=contract.id;break
        case 'kit':if(!this.scope||!game.constructionKit(this.scope))this.message='Make room for the starter kit in your backpack.';break
        case 'trial':if(contract&&game.startContract(contract.id,this.scope))state.paused=false;break
        case 'cancel-trial':net.trial=undefined;break
        case 'claim':if(game.claimContract(this.scope)) this.message='Facility commissioned.';else this.message='Meet all targets and make room for the payout.';break
        case 'export-blueprint': {
          if(!game.creative)break
          const url=URL.createObjectURL(new Blob([JSON.stringify(net.blueprint(),null,2)],{type:'application/json'})), a=document.createElement('a')
          a.href=url;a.download='SystemCraft-network-v1.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);break
        }
        case 'load-blueprint': {
          const selected=state.blueprints[slot]
          if(selected&&game.creative){this.chosen=selected.value;this.title=selected.name}break
        }
        case 'forget-blueprint':if(game.creative&&integer(slot,0,state.blueprints.length-1))state.blueprints.splice(slot,1);break
      }
    } catch(error) {this.message=error instanceof Error?error.message:'Network action failed.'}
    this.changed();this.render()
    for(const replacement of this.body.querySelectorAll<HTMLButtonElement>('[data-net]')) if(replacement.dataset.net===action&&replacement.dataset.target===target&&replacement.dataset.contract===button.dataset.contract) {replacement.focus({preventScroll:true});break}
    return true
  }
  submit(id:string,form:FormData) {
    const game=this.getGame()
    if(!game||!id.startsWith('net-'))return false
    const net=game.infrastructure, {state}=net
    this.message=''
    try {
      if(id==='net-config'&&this.point) {
        const target=key(this.point), node=state.nodes[target]
        if(node) {
          const config={...node.config}
          for(const field of fields[node.kind]) {
            const value=String(form.get(field)??'')
            Object.assign(config,{[field]:field==='workload'||field==='policy'?value:Number(value)})
          }
          if(!net.configure(target,readConfig(config)))this.message=`The network supports up to ${limits.rate} requests per second.`
          else {this.message='Configuration applied.';this.audio('confirm')}
        }
      }
      if(id==='net-seed'&&game.creative) {
        const seed=Number(form.get('seed'))
        if(integer(seed,0,0xffffffff)) {net.reset(seed);this.message=`Simulation reset to seed ${seed}.`}
      }
      if(id==='net-blueprint-save'&&game.creative&&state.blueprints.length<4) {
        const name=String(form.get('name')??'').trim()
        if(!name||name.length>40||/[\u0000-\u001f]/.test(name))this.message='Choose a valid blueprint name.'
        else {state.blueprints.push({name,value:net.blueprint()});this.message='Blueprint saved locally.'}
      }
      if(id==='net-build'&&this.chosen) {
        const p=cell(Number(form.get('X')),Number(form.get('Y')),Number(form.get('Z')))
        this.message=game.placeBlueprint(this.chosen,p)??'Blueprint placed.'
      }
    } catch(error) {this.message=error instanceof Error?error.message:'Network action failed.'}
    this.changed();this.render();this.body.querySelector<HTMLElement>('.net-message')?.scrollIntoView({block:'nearest'});return true
  }
  async load(file:File) {
    const world=this.getGame()
    if(!world?.creative)return
    try {
      if(file.size>limits.blueprintBytes)throw new Error('The blueprint file exceeds the size limit.')
      const value=validateBlueprint(JSON.parse(await file.text()))
      if(world!==this.getGame())return
      this.chosen=value;this.title=file.name.slice(0,60);this.message='Blueprint validated.'
    } catch(error) {this.message=error instanceof Error?error.message:'Unable to open the blueprint.'}
    if(world===this.getGame()&&this.body.querySelector('[data-net-console]'))this.render()
  }
}
