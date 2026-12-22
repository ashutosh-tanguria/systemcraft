import { annexConsole, harborConsole, relayConsole } from './engineering.ts'
import { Network } from '../network/engine.ts'
import { contractById, Trial, type ContractId } from '../network/missions.ts'
import { canLink, defaults, integer, invalid, limits, linkId, readConfig, record, type Config, type Kind, type Topology } from '../network/schema.ts'
import { B, add, cell, faces, key, parseCell, spread, type Cell } from './blocks.ts'
import type { Save } from './game.ts'
import { height, worldLimit, type Terrain } from './terrain.ts'

export const machineBlocks={client:B.Client,compute:B.Compute,balancer:B.Balancer,database:B.Database,cache:B.Cache,queue:B.Queue,
  worker:B.Worker,gateway:B.Gateway,monitor:B.Monitor,backup:B.Backup} as const satisfies Record<Kind,B>
const kindsByBlock = new Map<B,Kind>((Object.keys(machineBlocks) as Kind[]).map(kind=>[machineBlocks[kind],kind]))
export const kindAt = (block: B) => kindsByBlock.get(block)
export const isDataMachine = (block: B) => kindsByBlock.has(block)
export const isData = (block: B) => block===B.DataCable||isDataMachine(block)
export const speedOptions=[1,2,4,8] as const
export type Speed=typeof speedOptions[number]
type NodeSave={kind:Kind;config:Config;isolated:boolean}
export type Patch={from:string;to:string}
export type Blueprint={version:1; blocks:{p:Cell;block:B;config?:Config}[];links:Patch[]}
export type Infrastructure = {version:1; lab:boolean; seed:number; speed:Speed; paused:boolean; patrol:boolean; nodes:Record<string,NodeSave>;
  cables:string[]; links:Patch[]; completed:Partial<Record<ContractId,number>>; kit:boolean; blueprints:{name:string;value:Blueprint}[]}
export const infrastructureDefaults=(seed:number,lab=false):Infrastructure=>({version:1,lab,seed,speed:1,paused:false,patrol:false,nodes:{},cables:[],links:[],completed:{},kit:false,blueprints:[]})

export const facilities = {
  relay:{name:'Alder Relay Engineering Yard',panel:cell(6,15,-9),signal:cell(8,17,-10),radius:15},
  vault:{name:'Lumen Archive Lab',panel:cell(-29,9,-11),signal:cell(-30,11,-11),radius:12},
  harbor:{name:'Copperwake Dispatch Hall',panel:cell(45,13,-18),signal:cell(45,17,-20),radius:17},
} as const
export type Facility=keyof typeof facilities
const legacyTerminals={relay:relayConsole,vault:annexConsole,harbor:harborConsole}
export const contractTerminalAt=(p:Cell)=> (Object.keys(legacyTerminals) as Facility[]).find(id=>key(legacyTerminals[id])===key(p))
export const contractAnchor=(site:Facility,terrain:Terrain)=>terrain.at(facilities[site].panel)===B.ContractBoard?facilities[site].panel:legacyTerminals[site]
export const facilityAt=(p:Cell)=> (Object.keys(facilities) as Facility[]).find(id=>key(facilities[id].panel)===key(p))
const facilityBounds={relay:[6,22,14,21,-16,-2],vault:[-34,-25,8,13,-13,-4],harbor:[43,62,12,19,-25,-11]} as const
export const nearbyFacility=(p:Cell)=> (Object.keys(facilities) as Facility[]).find(id=>{
  const [x0,x1,y0,y1,z0,z1]=facilityBounds[id]
  return p.x>=x0&&p.x<x1&&p.y>=y0&&p.y<y1&&p.z>=z0&&p.z<z1
})

export function buildFacilities(terrain: Save['terrain'],lab: boolean) {
  const set=(p:Cell,b:B)=>{terrain[key(p)]=b}
  for(const site of ['relay','harbor'] as const) {
    if(lab&&site==='harbor') continue
    const p=site==='relay'?add(facilities.relay.panel,cell(2,0,0)):facilities.harbor.panel, width=site==='relay'?14:17
    for(let x=-2;x<width;x++) for(let z=-7;z<=6;z++) {
      set(add(p,cell(x,-1,z)), x%5===0||z===-3?B.Alloy:(x+z)%7===0?B.Brick:B.Planks)
      for(let y=0;y<=5;y++) {
        const pier=(x===-2||x===width-1||x%5===0&&z===-6), rear=z===-7, column=z===-7||z%6===0
        const block= y===5&&z< -3?(x%5===0||rear?B.Alloy:B.Planks)
          : y<5&&pier&&column?B.Brick:rear&&y===2?B.Glass:rear&&y<4?B.Alloy
          : y===3&&z===-6&&x%5===1?B.Torch:y===4&&x%5===0&&z<2?B.Alloy:B.Air
        set(add(p,cell(x,y,z)),block)
      }
    }
    if(site==='harbor') {
      // Bridge the hall to the existing elevated harbor boardwalk.
      for(let x=-6;x< -1;x++) for(let z=1;z<4;z++) {set(add(p,cell(x,-1,z)),B.Planks);set(add(p,cell(x,0,z)),B.Air)}
    } else {
      for(let x=2;x<=5;x++) for(let z=-10;z<=-7;z++) {
        set(cell(x,14,z),B.Gravel);set(cell(x,15,z),B.Air);set(cell(x,16,z),B.Air)
      }
    }
  }
  for(const [id,site] of Object.entries(facilities)) if(!lab||id==='relay') {
    set(site.panel,B.ContractBoard);set(site.signal,B.Glass)
  }
}

const boundedCell=(value:unknown,relative=false):Cell=>{
  const radius=relative?96:worldLimit-1
  if(!record(value)||!integer(value.x,-radius,radius)||!integer(value.y,relative?1-height:1,height-1)||!integer(value.z,-radius,radius)) return invalid('coordinates')
  return cell(value.x,value.y,value.z)
}
function address(value:unknown,relative=false):string {
  if(typeof value!=='string'||value.length>24||key(boundedCell(parseCell(value),relative))!==value) return invalid('coordinates')
  return value
}
function readLinks(value:unknown,nodes:Record<string,NodeSave>,relative=false) {
  if(!Array.isArray(value)||value.length>limits.links) return invalid('patch list')
  const seen=new Set<string>()
  return Array.from(value,(link:unknown):Patch=>{
    if(!record(link)) return invalid('patch')
    const from=address(link.from,relative),to=address(link.to,relative),a=nodes[from],b=nodes[to],id=linkId(from,to)
    if(!a||!b||!canLink(a.kind,b.kind)||seen.has(id)) return invalid('patch ports')
    seen.add(id)
    return {from,to}
  })
}
function budgets(nodes: Record<string,NodeSave>) {
  const entries=Object.values(nodes)
  if(entries.length>limits.nodes||entries.reduce((sum,n)=>sum+(n.kind==='client'?n.config.rate:0),0)>limits.rate) return invalid('node or workload budget')
}
export function validateBlueprint(v: unknown): Blueprint {
  if(!record(v)||v.version!==1||!Array.isArray(v.blocks)||v.blocks.length<1||v.blocks.length>limits.nodes+limits.cables+96) return invalid('blueprint version or size')
  const nodes:Infrastructure['nodes']={}, occupied=new Set<string>(), cables=new Set<string>()
  let power=0
  const blocks=Array.from(v.blocks,(entry:unknown):Blueprint['blocks'][number]=>{
    if(!record(entry)||!integer(entry.block,B.Cable,B.Backup)) return invalid('blueprint block')
    const p=boundedCell(entry.p,true),id=key(p),block=entry.block as B,kind=kindAt(block)
    if(occupied.has(id)) return invalid('duplicate blueprint position')
    occupied.add(id)
    if(kind) {
      const config=readConfig(entry.config); nodes[id]={kind,config,isolated:false};return {p,block,config}
    }
    if(block===B.DataCable)cables.add(id)
    else if((block!==B.Cable&&block!==B.Generator)||++power>96)return invalid('blueprint power blocks')
    return {p,block}
  })
  budgets(nodes)
  if(!Object.keys(nodes).length||cables.size>limits.cables) return invalid('blueprint nodes or conduits')
  const links=readLinks(v.links,nodes,true)
  if(links.some(p=>!walkConduit(p.from,new Set([p.to]),cables).get(p.to))) return invalid('blueprint patch without conduit')
  return {version:1,blocks,links}
}
export function readInfrastructure(v:unknown, seed:number, terrain:Terrain, edits:Save['terrain'],creative:boolean):Infrastructure {
  const physical=Object.entries(edits).filter(([,block])=>isData(block))
  if(v===undefined) {if(physical.length)return invalid('missing machine state');return infrastructureDefaults(seed)}
  if(!record(v)||v.version!==1||typeof v.lab!=='boolean'||(v.lab&&!creative)||typeof v.paused!=='boolean'||typeof v.patrol!=='boolean'||typeof v.kit!=='boolean'
    ||!integer(v.seed,0,0xffffffff)||!record(v.nodes)||!Array.isArray(v.cables)||v.cables.length>limits.cables
    ||Object.keys(v.nodes).length>limits.nodes||!record(v.completed)||!Array.isArray(v.blueprints)||v.blueprints.length>4) return invalid('save')
  const speed=speedOptions.find(x=>x===v.speed)
  if(!speed) return invalid('speed')
  const nodes:Infrastructure['nodes']={}
  for(const [id,n] of Object.entries(v.nodes)) {
    const kind=kindAt(terrain.at(parseCell(address(id))))
    if(!kind||!record(n)||n.kind!==kind||typeof n.isolated!=='boolean') return invalid('machine state')
    nodes[id]={kind,isolated:n.isolated,config:readConfig(n.config)}
  }
  budgets(nodes)
  const cables=Array.from(v.cables,(position:unknown)=>address(position)), cableSet=new Set(cables)
  if(cableSet.size!==cables.length||cables.some(id=>terrain.at(parseCell(id))!==B.DataCable)||physical.length!==cables.length+Object.keys(nodes).length
    ||physical.some(([id,b])=>b===B.DataCable?!cableSet.has(id):!nodes[id])) return invalid('physical blocks')
  const completed:Infrastructure['completed']={}
  for(const [id,round] of Object.entries(v.completed)) {
    const contract=contractById(id)
    if(!contract||!integer(round,1,9999)) return invalid('contract progress')
    completed[contract.id]=round
  }
  const blueprints=Array.from(v.blueprints,(entry:unknown)=>{
    if(!record(entry)||typeof entry.name!=='string'||entry.name.length>40||!entry.name.trim()||/[\u0000-\u001f]/.test(entry.name)) return invalid('blueprint name')
    return {name:entry.name,value:validateBlueprint(entry.value)}
  })
  return {version:1,lab:v.lab,seed:v.seed,paused:v.paused,patrol:v.patrol,speed,kit:v.kit,nodes,cables,links:readLinks(v.links,nodes),completed,blueprints}
}

function walkConduit(source:string,sinks:ReadonlySet<string>,cables:ReadonlySet<string>) {
  const routes=new Map<string,Cell[]>(), queue=[parseCell(source)], parents=new Map<string,string|null>([[source,null]])
  for(const point of queue) for(const face of faces) {
    const neighbor=add(point,face), id=key(neighbor)
    if(parents.has(id)) continue
    parents.set(id,key(point))
    if(cables.has(id)) queue.push(neighbor)
    if(!sinks.has(id)) continue
    const route:Cell[]=[]
    for(let k:string|null=id;k!==null;k=parents.get(k)??null) route.push(parseCell(k))
    routes.set(id,route.reverse())
  }
  return routes
}

export class InfrastructureWorld {
  engine:Network
  trial:Trial|undefined
  trialSite:Facility|undefined
  readonly paths=new Map<string,Cell[]>()
  readonly positions=new Map<string,Cell>()
  readonly interrupted=new Set<string>()
  private physical=new Map<string,Map<string,Cell[]>>()
  private graph:Topology={nodes:[],links:[]}
  private clock=0
  private cables=new Set<string>()
  private pointsDirty=true
  constructor(readonly state: Infrastructure,private readonly power:()=>ReadonlySet<string>,private readonly grid:()=>Save['machines']) {
    this.engine=new Network(state.seed,this.graph)
    this.update()
  }
  get live() {return this.trial?.engine??this.engine}
  dirty() {this.pointsDirty=true}
  update() {
    const {nodes,links}=this.state
    if(this.pointsDirty) {
      this.pointsDirty=false
      this.cables=new Set(this.state.cables)
      this.positions.clear();this.physical.clear()
      for(const id of [...Object.keys(nodes),...this.cables]) this.positions.set(id,parseCell(id))
      const sinks=new Set(Object.keys(nodes))
      for(const id of sinks) this.physical.set(id,walkConduit(id,sinks,this.cables))
    }
    const powered=this.power(), parts=this.powerParts(Object.keys(nodes))
    this.paths.clear();this.interrupted.clear()
    this.graph={nodes:Object.entries(nodes).sort(([a],[b])=>a.localeCompare(b,'en')).map(([id,n])=>({...n,id,powered:powered.has(id)})),
      links:links.map(p=>{
        const route=this.physical.get(p.from)?.get(p.to)
        if(route)this.paths.set(linkId(p.from,p.to),route)
        else {this.interrupted.add(p.from);this.interrupted.add(p.to)}
        return {...p,delay:route?12+(route.length-1)*10:12,connected:!!route,path:route?.map(key).join('|')}
      }),extraCost:this.cables.size*2+[...parts.values()].reduce((sum,part)=>sum+(part===B.Generator?60:2),0)}
    this.engine.update(this.graph)
  }
  choices(id:string) {
    const from=this.state.nodes[id]
    if(!from)return []
    const physical=this.physical.get(id)
    const installed=new Set(this.state.links.filter(p=>p.from===id).map(p=>p.to))
    return Object.entries(this.state.nodes).filter(([to,n])=>canLink(from.kind,n.kind)&&(installed.has(to)||physical?.has(to)))
      .map(([to,n])=>({to,kind:n.kind,installed:installed.has(to),distance:(physical?.get(to)?.length??0)-1}))
  }
  linked(id:string) {return this.state.links.filter(l=>l.to===id||l.from===id)}
  conduitMask(id:string) {
    const location=this.positions.get(id)
    if(!location)return 0
    let mask=0
    for(const [index,face] of faces.entries()) if(this.positions.has(key(add(location,face)))) mask|=1<<index
    return mask
  }
  patch(from:string,to:string,attach:boolean) {
    if(!attach) {this.state.links=this.state.links.filter(l=>l.from!==from||l.to!==to);this.update();return true}
    const match=this.choices(from).find(p=>p.to===to)
    if(!match||match.distance<1||this.state.links.length>=limits.links)return false
    if(!match.installed) this.state.links.push({from,to})
    this.update();return true
  }
  configure(id:string,config:Config) {
    const node=this.state.nodes[id]
    if(!node)return false
    const checked=readConfig(config), other=Object.entries(this.state.nodes).reduce((sum,[k,n])=>sum+(k!==id&&n.kind==='client'?n.config.rate:0),0)
    if(node.kind==='client'&&other+checked.rate>limits.rate) return false
    node.config=checked;this.update();return true
  }
  isolate(id:string,value:boolean) {
    const n=this.state.nodes[id]
    if(!n)return false
    n.isolated=value;this.update();return true
  }
  allows(block:B,config?:Config) {
    if(block===B.DataCable)return this.state.cables.length<limits.cables
    const kind=kindAt(block)
    if(!kind)return true
    return Object.keys(this.state.nodes).length<limits.nodes&&(kind!=='client'||Object.values(this.state.nodes).reduce((sum,n)=>sum+(n.kind==='client'?n.config.rate:0),0)+(config??defaults(kind)).rate<=limits.rate)
  }
  replace(id:string,before:B,after:B,restored?:NodeSave,links:Patch[]=[]){
    if(before===after||!isData(before)&&!isData(after)) return false
    if(before===B.DataCable)this.state.cables=this.state.cables.filter(k=>k!==id)
    if(isDataMachine(before)) {delete this.state.nodes[id];this.state.links=this.state.links.filter(l=>l.from!==id&&l.to!==id)}
    if(after===B.DataCable)this.state.cables.push(id)
    const kind=kindAt(after)
    if(kind) {
      this.state.nodes[id]=restored??{kind,config:defaults(kind),isolated:false}
      for(const patch of links) if(this.state.nodes[patch.to]&&this.state.nodes[patch.from]&&this.state.links.length<limits.links) this.state.links.push(patch)
    }
    this.dirty()
    return true
  }
  reset(seed=this.state.seed) {this.state.seed=seed;this.trial=undefined;this.engine=new Network(seed,this.graph);this.clock=0}
  tick(dt:number) {
    if(this.state.paused||!this.graph.nodes.length)return
    this.clock+=dt*1000*this.state.speed
    const ms=Math.floor(this.clock)
    if(ms<25)return
    this.clock-=ms
    if(this.trial)this.trial.advance(ms)
    else this.engine.advance(ms)
  }
  step() {if(this.trial)this.trial.advance(50);else this.engine.step()}
  start(id:ContractId,scope?:Facility,anchor?:Cell) {
    const contract=contractById(id)
    if(!contract||scope&&contract.site!==scope)return false
    const graph=scope?this.atFacility(scope,anchor):this.graph
    const round=this.state.completed[id]??0
    this.trialSite=scope
    this.trial=new Trial(contract,(this.state.seed^Math.imul(round+1,0x9e3779b1))>>>0,graph)
    this.clock=0
    return true
  }
  private atFacility(scope:Facility,anchor?:Cell):Topology {
    const {radius}=facilities[scope], panel=anchor??facilities[scope].panel
    const nodes=this.graph.nodes.filter(n=>spread(parseCell(n.id),panel)<=radius), ids=new Set(nodes.map(n=>n.id))
    const cables=this.state.cables.filter(k=>spread(parseCell(k),panel)<=radius)
    return {nodes,links:this.graph.links.filter(l=>ids.has(l.from)&&ids.has(l.to)).map(l=>{
      const path=this.paths.get(linkId(l.from,l.to));return path?.some(p=>spread(p,panel)>radius)?{...l,connected:false}:l
    }),extraCost:cables.length*2+
      [...this.powerParts([...ids]).values()].reduce((sum,b)=>sum+(b===B.Generator?60:2),0)}
  }
  powerParts(ids: string[]) {
    const grid=this.grid(), found=new Map<string,B>(), visited=new Set(ids), queue=ids.map(parseCell)
    for(const p of queue) for(const face of faces) {
      const neighbor=add(p,face),id=key(neighbor), block=grid[id]?.id
      if(visited.has(id)||block!==B.Cable&&block!==B.Generator) continue
      visited.add(id);found.set(id,block)
      if(block===B.Cable)queue.push(neighbor)
    }
    return found
  }
  blueprint(): Blueprint {
    const ids=Object.keys(this.state.nodes).sort(), origin=parseCell(ids[0]??'0,0,0')
    const relative=(id:string)=>{const p=parseCell(id);return cell(p.x-origin.x,p.y-origin.y,p.z-origin.z)}
    const blocks:Blueprint['blocks']=ids.map(id=>{const node=this.state.nodes[id]!;return {p:relative(id),block:machineBlocks[node.kind],config:node.config}})
    for(const id of this.state.cables) blocks.push({p:relative(id),block:B.DataCable})
    for(const [id,block] of this.powerParts(ids)) blocks.push({p:relative(id),block})
    const links=this.state.links.filter(p=>this.paths.has(linkId(p.from,p.to))).map(p=>({from:key(relative(p.from)),to:key(relative(p.to))}))
    return validateBlueprint({version:1,blocks,links})
  }
}
