import { adventureDefaults, Expedition, plantSites, type AdventureState, type Difficulty } from './adventure.ts'
import { Factory, hasOutput } from './factory.ts'
import { contractById, type ContractId } from '../network/missions.ts'
import { hardware, limits } from '../network/schema.ts'
import { buildFacilities, contractAnchor, facilities, InfrastructureWorld, infrastructureDefaults, kindAt, validateBlueprint, type Facility, type Infrastructure } from './infrastructure.ts'
import { type MissionId, routeMission } from '../../curriculum/missions.ts'
import { actions, compile, execute } from '../../runner/fieldscript.ts'
import { certify, engineeringDefaults, engineeringSite, missionReward, rescueHatch, signalPoints, type Engineering } from './engineering.ts'
import { B, add, cell, center, faces, isMachine, isSolid, key, parseCell, spread, type Cell, type MachineBlock } from './blocks.ts'
import { blank, harvest, isTool, pay, remove, repairCost, store, type Inventory, type Item, type Stack } from './items.ts'
import { adjacent, collides, overlaps, sneaking, standing, type Hit, type Walker } from './physics.ts'
import { Terrain, dock, fieldStation, harbor, height, initialMachines, landmarks, worldLimit, type Landmark } from './terrain.ts'

export const commands = ['Follow', 'Gather wood', 'Gather copper', 'Return', 'Deliver', 'Explore', 'Waypoint', 'Wait', 'Inspect machine', 'Repair machine'] as const
export type Command = typeof commands[number]
export type Order = { command: Command; target?: Cell }
export type Mode = 'survival' | 'creative'
export type Machine = { id: MachineBlock; fuel: number; stock: Inventory; progress: number; output?: number; target?: number }
type Edit = { p: Cell; block: B; machine?:Machine; node?:Infrastructure['nodes'][string]; links?:Infrastructure['links'] }
type Drop = Stack & { p: Cell; age: number }
export type Robot = {
  repaired: boolean; p: Cell; home: Cell; battery: number; cargo: Inventory
  orders: Order[]; cursor: number; status: string; heading: number
}
export type Save = {
  schemaVersion: 2; id: string; name: string; mode: Mode; seed: number; player: Walker; yaw: number; pitch: number
  selected: number; inventory: Inventory; equipment: Inventory; terrain: Record<string, B>; robot: Robot
  machines: Record<string, Machine>; drops: Drop[]; time: number; seen: Landmark[]; engineering: Engineering; infrastructure: Infrastructure; adventure: AdventureState
}

export const maxEdits = 24_000
export const maxMachineCount = 1800
export const maxDrops = 96
export const maxOrders = 8
export const robotSpawn = cell(.5, 15, -17.5)
export const spawn = cell(.5, 15, 8.5)
const zero = () => ({ velocity: 0, grounded: true, crouch: false })
const available = (id: MachineBlock) => ({ id, fuel: id === B.Generator ? 180 : 0, stock: blank(9), progress: 0 })

export function createSave(id: string, seed: number, name: string, mode: Mode, lab=false, difficulty: Difficulty = 'normal'): Save {
  const inventory = blank()
  if (mode === 'creative') [B.Planks, B.Glass, B.Brick, B.Generator, B.Cable, B.Lamp, B.Charger, B.Crate, B.Torch]
    .forEach((item, slot) => { inventory[slot] = { item, count: 64 } })
  const machines = Object.fromEntries(initialMachines.map(({ x, y, z, id }) => [key(cell(x, y, z)), available(id)]))
  store(machines[key(cell(-3, 15, -17))]!.stock, B.Cable, 4)
  store(machines[key(cell(-3, 15, -17))]!.stock, 'fuel', 3)
  store(machines[key(cell(31, 13, -23))]!.stock, B.Glass, 6)
  store(machines[key(cell(-20, 9, -11))]!.stock, 'iron', 3)
  const terrain: Save['terrain']={}
  const adventure = adventureDefaults(difficulty)
  if(id!=='preview') {
    buildFacilities(terrain,lab)
    if (!lab) adventure.installed = plantSites(new Terrain(seed,terrain))
  }
  if(lab) [B.Client,B.DataCable,B.Compute,B.Generator,B.Cable,B.Balancer,B.Monitor,B.Cache,B.Database].forEach((item,slot)=>{inventory[slot]={item,count:64}})
  const start=lab?cell(8.5,15,-4.5):spawn
  return {
    schemaVersion: 2, id, name, seed, mode, terrain, machines, inventory, equipment: blank(1), selected: 0,
    player: { ...start, ...zero() }, yaw: 0, pitch: -.065, time: .21, seen: [], drops: [], engineering:engineeringDefaults(),
    infrastructure:infrastructureDefaults(seed,lab), adventure,
    robot: { repaired: false, p: { ...robotSpawn }, home: cell(dock.x + .5, dock.y, dock.z + 1.5),
      battery: 0, cargo: blank(6), orders: [], cursor: 0, status: 'Offline', heading: 0 },
  }
}

const below = (p: Cell) => cell(p.x, p.y - 1, p.z)
const tile = (p: Cell) => cell(Math.floor(p.x), Math.floor(p.y + .02), Math.floor(p.z))
const foot = (p: Cell) => cell(p.x + .5, p.y, p.z + .5)
const horizontal = faces.filter(p => p.y === 0)

export function findPath(terrain: Terrain, start: Cell, goal: (p: Cell) => boolean, bias?: Cell) {
  const origin = tile(start)
  const queue = [origin]
  const parents = new Map<string, Cell | null>([[key(origin), null]])
  let closest = origin
  let next: Cell | undefined
  for (let i = 0; i < queue.length && i < 850; i++) {
    const current = queue[i]!
    if (goal(current)) { next = current; break }
    if (bias && spread(current, bias) < spread(closest, bias)) closest = current
    for (const direction of horizontal) for (const dy of [0, 1, -1]) {
      const p = add(current, { ...direction, y: dy })
      const id = key(p)
      if (parents.has(id) || Math.abs(p.x - origin.x) > 18 || Math.abs(p.z - origin.z) > 18 || Math.abs(p.y - origin.y) > 7) continue
      if (isSolid(terrain.at(p)) || terrain.at(p) === B.Water || !isSolid(terrain.at(below(p)))) continue
      if (dy === 1 && isSolid(terrain.at({ ...current, y: current.y + 1 })) || dy === -1 && isSolid(terrain.at({ ...p, y: p.y + 1 }))) continue
      parents.set(id, current)
      queue.push(p)
      break
    }
  }
  next ??= closest
  const route: Cell[] = []
  for (let p: Cell | null = next; p; p = parents.get(key(p)) ?? null) route.push(p)
  return route.reverse().slice(1)
}

export function powerNetwork(machines: Record<string, Machine>, creative: boolean) {
  const powered = new Set<string>()
  const loaded = new Set<string>()
  for (const [source, generator] of Object.entries(machines)) {
    if (generator.id !== B.Generator || (!creative && generator.fuel <= 0)) continue
    const visited = new Set([source])
    const queue = [source]
    for (const k of queue) {
      powered.add(k)
      const id = machines[k]?.id
      if (id !== B.Cable && k !== source) continue
      const p = parseCell(k)
      for (const delta of faces) {
        const n = key(add(p, delta))
        const m = machines[n]
        if (!m || m.id === B.Generator || m.id === B.Crate || m.id === B.Terminal || m.id === B.Conveyor || visited.has(n)) continue
        visited.add(n)
        queue.push(n)
        if (m.id !== B.Cable) loaded.add(source)
      }
    }
  }
  return { powered, loaded }
}

export type GameEvent =
  | { type: 'edit'; point: Cell; block: B; action: 'mine' | 'place' | 'undo'; silent?:boolean }
  | { type: 'pickup'; item: Item; count: number }
  | { type: 'notice'; message: string }
  | { type: 'hurt'; message: string }
  | { type: 'power'; point: Cell }
  | { type: 'robot'; sound: 'move' | 'notify' }
  | { type: 'mission'; point: Cell; message: string }

export class Game {
  readonly terrain: Terrain
  powered = new Set<string>()
  private loaded = new Set<string>()
  readonly infrastructure: InfrastructureWorld
  readonly adventure: Expedition
  readonly factory: Factory
  private history: Edit[][] = []
  private route: Cell[] = []
  readonly robotLog: string[] = []
  private robotTarget: Cell | undefined
  private replan = 0
  private machineClock = 0
  private patrolClock=0
  private edits: number
  private machineCount: number

  constructor(readonly save: Save, readonly emit: (event: GameEvent) => void = () => {}) {
    this.terrain = new Terrain(save.seed, save.terrain)
    this.edits = Object.keys(save.terrain).length
    this.machineCount = Object.keys(save.machines).length
    const power = powerNetwork(save.machines, this.creative)
    this.powered = power.powered
    this.loaded = power.loaded
    this.infrastructure=new InfrastructureWorld(save.infrastructure,()=>this.powered,()=>this.save.machines)
    this.adventure = new Expedition(this)
    this.factory = new Factory(this)
  }
  get creative() { return this.save.mode === 'creative' }
  get held() { return this.save.inventory[this.save.selected] }
  get transferPhase() { return this.machineClock / .25 }
  get maintenanceUnlocked() {return this.creative||!!(this.save.infrastructure.completed.database||this.save.infrastructure.completed.queue)}

  private change(point: Cell, block: B) {
    const k = key(point)
    if (this.creative) {
      const machine = this.save.machines[k]
      this.remember([{p:point,block:this.terrain.at(point),machine,node:this.save.infrastructure.nodes[k],links:this.infrastructure.linked(k)}])
    }
    this.replace(point, block, isMachine(block) ? available(block) : undefined)
  }
  private remember(edits:Edit[]) {
    this.history.push(edits)
    if(this.history.length>64)this.history.shift()
  }
  private replace(point: Cell, block: B, machine?: Machine, node?:Infrastructure['nodes'][string],links?:Infrastructure['links'], batch=false) {
    const k = key(point)
    const edited = Object.hasOwn(this.save.terrain, k)
    const hadMachine = Object.hasOwn(this.save.machines, k)
    const before=this.terrain.at(point)
    this.terrain.set(point, block)
    if (machine) this.save.machines[k] = machine
    else delete this.save.machines[k]
    this.edits += Number(Object.hasOwn(this.save.terrain, k)) - Number(edited)
    this.machineCount += Number(!!machine) - Number(hadMachine)
    const dataChanged=this.infrastructure.replace(k,before,block,node,links)
    if(batch)return
    if(hadMachine||machine)this.updatePower()
    else if(dataChanged)this.infrastructure.update()
  }
  private validEdit(point: Cell) {
    return point.y > 0 && point.y < height && Math.abs(point.x) < worldLimit && Math.abs(point.z) < worldLimit
      && (this.edits < maxEdits || Object.hasOwn(this.save.terrain, key(point)))
  }
  private blocked(point: Cell) {
    return overlaps(this.save.player, point, this.save.player.crouch ? sneaking : standing)
      || overlaps(this.save.robot.p, point, .72, .35)
  }
  mine(hit: Hit) {
    if (!this.validEdit(hit.point) || (hit.block === B.Bedrock || hit.block===B.ContractBoard || hit.block===B.SignalDesk || hit.block===B.BerryBush) || this.terrain.at(hit.point) !== hit.block) return false
    const contents = this.save.machines[key(hit.point)]?.stock
    const result = harvest(hit.block, this.held?.item)
    const drops = this.creative ? [] : [...(contents?.filter((s): s is Stack => !!s) ?? []), ...(result === null ? [] : [{ item: result, count: 1 }])]
    if (this.save.drops.length + drops.length > maxDrops) {
      this.emit({ type: 'notice', message: 'Collect nearby items first.' })
      return false
    }
    this.change(hit.point, B.Air)
    if (!this.creative) {
      for (const drop of drops) this.save.drops.push({ ...drop, p: center(hit.point), age: 0 })
      this.damageTool()
    }
    this.emit({ type: 'edit', point: hit.point, block: hit.block, action: 'mine' })
    return true
  }
  placement(hit:Hit) {
    const block=this.held?.item, point=adjacent(hit)
    if(typeof block!=='number'||!this.validEdit(point)||this.blocked(point))return undefined
    const old=this.terrain.at(point)
    return old===B.Air||old===B.Water?point:undefined
  }
  place(hit: Hit) {
    const held = this.held
    const point = this.placement(hit)
    if(!point||!held||typeof held.item!=='number'||isMachine(held.item)&&this.machineCount>=maxMachineCount)return false
    if(!this.infrastructure.allows(held.item)) {this.emit({type:'notice',message:'Network machine, conduit or workload budget reached.'});return false}
    this.change(point, held.item)
    if (!this.creative && --held.count <= 0) this.save.inventory[this.save.selected] = null
    this.emit({ type: 'edit', point, block: held.item, action: 'place' })
    return true
  }
  undo() {
    const changes=this.history.at(-1)
    if(!changes||changes.some(change=>isSolid(change.block)&&this.blocked(change.p)||!this.infrastructure.allows(change.block,change.node?.config)))return false
    this.history.pop()
    const batch=changes.length>1
    for(const change of changes) {
      this.replace(change.p,change.block,change.machine,change.node,change.links,batch)
      this.emit({type:'edit',point:change.p,block:change.block,action:'undo',silent:batch})
    }
    if(batch)this.updatePower()
    return true
  }
  damageTool() {
    const tool = this.held
    if (this.creative || !tool || !isTool(tool.item) || tool.wear === undefined) return false
    if (--tool.wear <= 0) {
      this.save.inventory[this.save.selected] = null
      this.emit({ type: 'notice', message: 'Your tool wore out.' })
    }
    return true
  }
  respawn(target?: Cell) {
    const safe = (p: Cell) => !collides(this.terrain,p,standing) && this.terrain.at(tile(p))!==B.Water && isSolid(this.terrain.at(below(tile(p))))
    const recover = (p: Cell) => { this.save.player = { ...p, ...zero() } }
    if (target && safe(target)) { recover(target); return true }
    for (const offset of [cell(0,0,0),...horizontal]) {
      for (let y=spawn.y; y<height; y++) {
        const p=add({ ...spawn,y },offset)
        if (safe(p)) { recover(p); return false }
      }
    }
    // The player can excavate every trailhead column. A clear high point still permits recovery.
    recover({ ...spawn,y:height })
    return false
  }
  refreshTerrain(points: Cell[]) {
    this.edits = Object.keys(this.save.terrain).length
    for (const point of points) this.emit({type:'edit',point,block:this.terrain.at(point),action:'place',silent:true})
  }
  adventureEdit(point: Cell, from: B, to: B) {
    if (!this.validEdit(point) || this.terrain.at(point) !== from || isMachine(from) || isMachine(to)) return false
    this.replace(point,to)
    this.emit({type:'edit',point,block:to,action:'place'})
    return true
  }
  repair() {
    if (this.save.robot.repaired || !this.creative && !pay(this.save.inventory, repairCost)) return false
    Object.assign(this.save.robot, { repaired: true, battery: 70, status: 'Standing by' })
    this.emit({ type: 'robot', sound: 'notify' })
    return true
  }
  program(orders: Order[]) {
    if (!this.save.robot.repaired) return
    this.robotLog.length=0
    this.noteRobot('Program dispatched')
    this.save.robot.orders = structuredClone(orders.slice(0, maxOrders))
    this.save.robot.cursor = 0
    this.save.robot.status = orders[0]?.command ?? 'Standing by'
    this.route = []
    this.robotTarget = undefined
    this.replan = 0
    this.emit({ type: 'robot', sound: 'notify' })
  }
  prepareRobot(source: string) {
    const bot = this.save.robot
    const entries=Object.entries(this.save.infrastructure.nodes).sort(([a],[b])=>a<b?-1:a>b?1:0)
    const snapshot=entries.flatMap(([id,node])=>{
      const {x,y,z}=parseCell(id), indicator=this.infrastructure.engine.indicator(id)
      return [x,y,z,+this.powered.has(id),+node.isolated,indicator?.backlog??0,+this.infrastructure.interrupted.has(id)]
    })
    const run = execute(compile(source,'robot'), [Math.floor(bot.battery), ...[bot.p.x,bot.p.y,bot.p.z].map(Math.floor),entries.length,...snapshot])
    const orders: Order[] = run.orders.map(({action,point})=>({command:actions[action],...(point?{target:cell(...point)}:{})}))
    return {run,orders}
  }
  installCoil() {
    const {engineering,robot,inventory}=this.save
    if(!robot.repaired || engineering.coil || !engineering.completed.bfs || !this.creative && !pay(inventory,[['iron',2]])) return false
    engineering.coil=true
    this.emit({type:'robot',sound:'notify'})
    return true
  }
  claim(id: MissionId) {
    const completion=this.save.engineering.completed[id]
    if(!completion?.unclaimed) return 0
    const [item]=missionReward(id), before=completion.unclaimed
    completion.unclaimed=store(this.save.inventory,item,before)
    if(completion.unclaimed<before) this.emit({type:'pickup',item,count:before-completion.unclaimed})
    return before-completion.unclaimed
  }
  completeMission(id: MissionId, source:string, round:number, terminal:Cell) {
    const site=engineeringSite(terminal), engineering=this.save.engineering
    if(!site || !site.missions.some(m=>m===id) || this.terrain.at(terminal)!==B.Terminal || spread(this.save.player,center(terminal))>7) return false
    const previous=engineering.completed[id]
    if(round!==(previous?previous.round+1:0)||round>9999) return false
    const accepted=certify(id,source,this.save.seed,round)
    if(!accepted) return false
    const {run}=accepted.field
    engineering.completed[id]={round,best:Math.min(previous?.best??Infinity,accepted.benchmark),unclaimed:previous?.unclaimed??missionReward(id)[1],
      route:routeMission(id)?run.output:[],output:run.answer!,sequence:routeMission(id)?[]:run.output}
    this.claim(id)
    if(!previous) {
      const signal=signalPoints[id]
      this.restoreFixture(signal,B.Glass,B.Crystal)
      if(id==='bfs') for(const hatch of rescueHatch) this.restoreFixture(hatch,B.Alloy,B.Air)
      if(id==='heap'||id==='knapsack') {
        const locker=this.save.machines[key(id==='heap'?cell(31,13,-23):cell(-20,9,-11))]
        if(locker?.id===B.Crate) {
          const jobs=id==='heap'?run.output.length:run.answer!
          store(locker.stock,id==='heap'?B.Cable:B.Alloy,Math.min(32,jobs))
        }
      }
    }
    this.emit({type:'mission',point:terminal,message:previous?'Replay verified':'Controller restored'})
    return true
  }
  private restoreFixture(point:Cell, from:B, to:B) {
    if(!this.validEdit(point)||Object.hasOwn(this.save.terrain,key(point))||this.terrain.at(point)!==from) return
    this.replace(point,to)
    this.emit({type:'edit',point,block:to,action:'place'})
  }
  private noteRobot(message:string) {
    this.robotLog.push(message)
    if(this.robotLog.length>18) this.robotLog.shift()
  }
  setHome(p: Cell, player: Cell) {
    if (this.save.machines[key(p)]?.id !== B.Charger) return false
    for (const direction of horizontal) {
      const q = add(p, direction)
      if (!isSolid(this.terrain.at(q)) && isSolid(this.terrain.at(below(q))) && spread(foot(q), player) < 7) {
        this.save.robot.home = foot(q)
        return true
      }
    }
    return false
  }
  refuel(machine: Machine) {
    if (machine.id !== B.Generator || machine.fuel > 570 || !this.creative && !remove(this.save.inventory, 'fuel', 1)) return false
    machine.fuel += 90
    this.updatePower()
    return true
  }
  loadPress(machine: Machine, item: 'iron' | 'copper' | B.Sand) {
    if (machine.id !== B.Processor || !this.creative && !remove(this.save.inventory, item, 1)) return false
    const input = machine.stock[0]
    if (!input || input.item === item && input.count < 64) {
      machine.stock[0] = { item, count: (input?.count ?? 0) + 1 }
      return true
    }
    if (!this.creative) store(this.save.inventory, item, 1)
    return false
  }
  private updatePower() {
    const { powered: next, loaded } = powerNetwork(this.save.machines, this.creative)
    this.loaded = loaded
    for (const k of next) if (!this.powered.has(k)) {
      const m = this.save.machines[k]
      if (m && m.id !== B.Cable) {
        const [x = 0, y = 0, z = 0] = k.split(',').map(Number)
        this.emit({ type: 'power', point: cell(x, y, z) })
      }
    }
    this.powered = next
    this.infrastructure.update()
  }
  private runMachines() {
    let changed = false
    for (const [k, machine] of Object.entries(this.save.machines)) {
      if (!this.powered.has(k)) continue
      if (machine.id === B.Generator && machine.fuel > 0 && this.loaded.has(k) && !this.creative) {
        machine.fuel = Math.max(0, machine.fuel - .25)
        if (!machine.fuel) changed = true
      }
      const input = machine.stock[0]
      if (machine.id !== B.Processor || !input || !this.factory.canProcess(k,machine)) continue
      const product = input.item === B.Sand ? B.Glass : input.item === 'copper' || input.item === 'iron' ? B.Alloy : null
      const output = machine.stock[1]
      if (!product || output && (output.item !== product || output.count >= 64)) continue
      machine.progress += .25
      if (machine.progress >= 2.5) {
        machine.stock[1] = { item: product, count: (output?.count ?? 0) + 1 }
        if (--input.count === 0) machine.stock[0] = null
        machine.progress = 0
      }
    }
    if (changed) this.updatePower()
  }
  private destination(command: Order, p: Cell) {
    switch (command.command) {
      case 'Follow': return tile(this.save.player)
      case 'Return': case 'Deliver': return tile(this.save.robot.home)
      case 'Waypoint': case 'Inspect machine': case 'Repair machine': return command.target
      case 'Explore': {
        if (!command.target) {
          const angle = (this.save.robot.cursor + this.save.seed % 29) * 2.39996
          command.target = cell(Math.floor(p.x + Math.cos(angle) * 10), p.y, Math.floor(p.z + Math.sin(angle) * 10))
        }
        return command.target
      }
      default: return undefined
    }
  }
  private resourceAt(p: Cell, copper: boolean): Cell | undefined {
    for (const d of horizontal) for (const dy of [0, 1, -1, 2]) {
      const value = add(p, { ...d, y: dy })
      const block = this.terrain.at(value)
      if (copper ? block === B.Copper : block === B.Log || block === B.Pine) return value
    }
    return undefined
  }
  private finish(message: string) {
    const robot = this.save.robot
    robot.cursor++
    robot.status = message
    this.noteRobot(message)
    this.route = []
    this.robotTarget = undefined
    this.replan = 0
    this.emit({ type: 'robot', sound: 'notify' })
  }
  private tickRobot(dt: number) {
    const robot = this.save.robot
    if (!robot.repaired) return
    const charger = [...this.powered].some(k => {
      if (this.save.machines[k]?.id !== B.Charger) return false
      const [x = 0, y = 0, z = 0] = k.split(',').map(Number)
      return spread(robot.p, foot(cell(x, y, z))) < 2.25
    })
    if (charger) {
      robot.battery = Math.min(100, robot.battery + dt * 15)
      if ((robot.battery < 12 || robot.status === 'Charging') && robot.battery < 45) {
        robot.status = 'Charging'
        return
      }
    }
    if (spread(robot.p, this.save.player) > 96) return
    if (robot.battery <= 0 && !this.creative) { robot.status = 'Battery empty · needs a nearby powered dock'; return }
    const requested = robot.orders[robot.cursor]
    const order = robot.battery < 12 && !this.creative ? { command: 'Return' } as const : requested
    if (!order || order.command === 'Wait') {
      if (order) this.finish('Holding position')
      return
    }
    const gathering = order.command==='Gather wood'||order.command==='Gather copper'
    const copper = order.command==='Gather copper'
    let at = tile(robot.p)
    const service=order.command==='Inspect machine'||order.command==='Repair machine'
    const target = this.destination(order, at)
    const reached = (p: Cell) => gathering ? !!this.resourceAt(p,copper)
      : !!target && spread(p, target) <= (order.command === 'Follow' ? 2.5 : order.command === 'Explore' || service ? 2 : .01)
    if (this.robotTarget) {
      const end = this.robotTarget
      if (isSolid(this.terrain.at(tile(end))) || this.terrain.at(tile(end)) === B.Water || !isSolid(this.terrain.at(below(tile(end))))) {
        this.route = []
        this.robotTarget = undefined
      } else {
        const gap = spread(robot.p, end)
        const rate = Math.min(1, dt * (this.save.engineering.coil?4.35:3.35) / Math.max(gap, .001))
        robot.heading = Math.atan2(end.x - robot.p.x, end.z - robot.p.z)
        robot.p.x += (end.x - robot.p.x) * rate
        robot.p.y += (end.y - robot.p.y) * rate
        robot.p.z += (end.z - robot.p.z) * rate
        if (!this.creative && !charger) robot.battery = Math.max(0, robot.battery - dt * (this.save.engineering.coil?.33:.52))
        if (rate < 1) return
        robot.p = end
        this.robotTarget = undefined
        at = tile(end)
      }
    }
    if (reached(at)) {
      if (order.command === 'Follow') { robot.status = 'Following'; return }
      if (order !== requested) { robot.status = charger ? 'Charging' : 'At base · dock needs power'; return }
      if (gathering) {
        const wood = this.resourceAt(at,copper)
        if (wood && this.validEdit(wood)) {
          const log = this.terrain.at(wood)
          if (store(robot.cargo, copper?'copper':log, 1)) { this.finish('Cargo full'); return }
          this.replace(wood, B.Air)
          this.emit({ type: 'edit', point: wood, block: log, action: 'mine' })
          this.finish(copper?'Copper collected':'Wood collected')
          return
        }
      }
      if(service&&target) {
        const id=key(target), node=this.save.infrastructure.nodes[id]
        if (!node) {
          if (order.command === 'Repair machine' && this.adventure.use(target,true)) { this.finish('Spillway station restored'); return }
          const machine = this.save.machines[id]
          this.finish(machine && hasOutput(machine.id) ? this.factory.status(id) : 'Machine removed')
          return
        }
        const name=hardware[node.kind].name
        const report=this.infrastructure.engine.inspect(id)
        if(order.command==='Repair machine'&&node.isolated) {
          if(!this.maintenanceUnlocked) {this.finish('Maintenance blueprint needed');return}
          this.infrastructure.isolate(id,false)
          this.finish(`${name} reset${this.powered.has(id)?'':' · no power'}`)
        } else {
          const broken=this.infrastructure.linked(id).filter(p=>!this.infrastructure.paths.has(`${p.from}>${p.to}`)).length
          this.finish(!this.powered.has(id)?`${name} · unpowered`:node.isolated?`${name} · isolated`:`${name} · ${report?.waiting??0} queued · ${broken} broken patches`)
        }
        return
      }
      if (order.command === 'Deliver') {
        const nearby = Object.entries(this.save.machines).find(([k, m]) => {
          if (m.id !== B.Crate) return false
          const [x = 0, y = 0, z = 0] = k.split(',').map(Number)
          return spread(robot.home, foot(cell(x, y, z))) < 9
        })
        for (let i = 0; i < robot.cargo.length; i++) {
          const cargo = robot.cargo[i]
          if (cargo) {
            cargo.count = store(nearby?.[1].stock ?? this.save.inventory, cargo.item, cargo.count, cargo.wear)
            if (!cargo.count) robot.cargo[i] = null
          }
        }
        this.finish(nearby ? 'Delivered to base locker' : 'Delivered to backpack')
      } else {
        this.finish(order.command === 'Return' ? 'At base' : 'Destination reached')
      }
      return
    }
    this.replan -= dt
    if (this.replan <= 0 && (!this.route.length || order.command === 'Follow')) {
      this.route = findPath(this.terrain, robot.p, reached, target)
      this.noteRobot(`Route search · ${this.route.length} steps`)
      this.replan = 1.1
    }
    const step = this.route.shift()
    if (step) {
      this.robotTarget = foot(step)
      this.noteRobot(`Move to ${key(step)}`)
      robot.status = order.command
      this.emit({ type: 'robot', sound: 'move' })
    } else if (!this.route.length) robot.status = gathering ? (copper?'Searching for reachable copper':'Searching for reachable wood') : 'Searching for a route'
  }
  private patrol() {
    const bot=this.save.robot
    if(!this.save.infrastructure.patrol||!this.maintenanceUnlocked||!bot.repaired||bot.cursor<bot.orders.length||bot.battery<18)return
    const candidates=Object.entries(this.save.infrastructure.nodes).flatMap(([id,n])=>n.isolated?[parseCell(id)]:[])
      .filter(p=>spread(bot.p,p)<=16).sort((a,b)=>spread(bot.p,a)-spread(bot.p,b))
    // Reuse one bounded BFS to find the closest accessible maintenance position.
    const targetAt=(p:Cell)=>candidates.find(target=>spread(p,target)<=2)
    if(!candidates.length)return
    const route=findPath(this.terrain,bot.p,p=>!!targetAt(p)), target=targetAt(route.at(-1)??tile(bot.p))
    if(target)this.program([{command:'Repair machine',target}])
  }
  constructionKit(site:Facility) {
    const state=this.save.infrastructure
    if(state.kit||site!=='relay'||spread(this.save.player,center(contractAnchor('relay',this.terrain)))>7)return false
    const inventory=structuredClone(this.save.inventory)
    for(const [item,count] of [[B.Generator,1],[B.Cable,12],[B.DataCable,12],[B.Client,1],[B.Compute,1],[B.Monitor,1]] as const) {
      if(store(inventory,item,count))return false
    }
    this.save.inventory=inventory;state.kit=true
    this.emit({type:'notice',message:'Relay construction kit added to your backpack.'})
    return true
  }
  startContract(id:ContractId,scope?:Facility) {
    const anchor=scope?contractAnchor(scope,this.terrain):undefined
    if(!scope&&!this.creative||anchor&&spread(this.save.player,center(anchor))>7)return false
    return this.infrastructure.start(id,scope,anchor)
  }
  claimContract(scope?:Facility) {
    const {trial,trialSite}=this.infrastructure
    if(!trial||scope!==trialSite||!trial.score().passed)return false
    const id=trial.contract.id, contract=contractById(id)!, state=this.save.infrastructure
    const previous=state.completed[id]??0
    if(previous>=9999)return false
    const inventory=structuredClone(this.save.inventory)
    if(!previous&&!this.creative) {
      if(store(inventory,'copper',3)||store(inventory,'iron',2))return false
      this.save.inventory=inventory
    }
    state.completed[id]=previous+1
    if(scope&&scope===contract.site) {
      const point=facilities[scope].signal
      if(this.terrain.at(point)===B.Glass&&this.validEdit(point)) {
        this.replace(point,B.Crystal)
        this.emit({type:'edit',point,block:B.Crystal,action:'place',silent:true})
      }
    }
    const point=scope?facilities[scope].panel:this.save.player
    this.emit({type:'mission',point,message:`${trial.contract.name} commissioned`})
    this.infrastructure.trial=undefined
    return true
  }
  placeBlueprint(blueprint:unknown,origin:Cell) {
    if(!this.creative||![origin.x,origin.y,origin.z].every(Number.isInteger)||spread(origin,this.save.player)>14) return 'Choose an anchor within 14 blocks.'
    const value=validateBlueprint(blueprint), state=this.save.infrastructure, rate=(config?:{rate:number})=>config?.rate??0
    const size=Object.keys(state.nodes).length+value.blocks.filter(e=>kindAt(e.block)).length
    const throughput=Object.values(state.nodes).reduce((sum,n)=>sum+(n.kind==='client'?n.config.rate:0),0)+value.blocks.reduce((sum,e)=>sum+(e.block===B.Client?rate(e.config):0),0)
    if(size>limits.nodes||state.cables.length+value.blocks.filter(b=>b.block===B.DataCable).length>limits.cables
      ||state.links.length+value.links.length>limits.links||throughput>limits.rate||this.edits+value.blocks.length>maxEdits
      ||this.machineCount+value.blocks.filter(b=>isMachine(b.block)).length>maxMachineCount) return 'This blueprint exceeds the remaining world or network budget.'
    const placed=value.blocks.map(e=>({...e,p:add(origin,e.p)}))
    if(placed.some(({p})=>!this.validEdit(p)||this.blocked(p)||![B.Air,B.Water].includes(this.terrain.at(p)))) return 'The blueprint needs an empty, unobstructed build area.'
    this.remember(placed.map(({p})=>({p,block:this.terrain.at(p)})))
    for(const {p,block,config} of placed) {
      this.replace(p,block,isMachine(block)?available(block):undefined,config?{kind:kindAt(block)!,config,isolated:false}:undefined,[],true)
      this.emit({type:'edit',point:p,block,action:'place',silent:true})
    }
    for(const {from,to} of value.links) state.links.push({from:key(add(origin,parseCell(from))),to:key(add(origin,parseCell(to)))})
    this.updatePower()
    this.emit({type:'notice',message:'Blueprint built.'})
    return undefined
  }
  tick(dt: number) {
    this.save.time = (this.save.time + dt / 780) % 1
    this.machineClock += dt
    if (this.machineClock >= .25) { this.machineClock -= .25; this.runMachines(); this.factory.tick() }
    this.infrastructure.tick(dt)
    this.patrolClock+=dt
    if(this.patrolClock>=1.25){this.patrolClock-=1.25;this.patrol()}
    this.tickRobot(dt)
    this.adventure.tick(dt)
    const reach = { ...this.save.player, y: this.save.player.y + .7 }
    this.save.drops = this.save.drops.filter(drop => {
      drop.age += dt
      const gap = spread(reach, drop.p)
      if (drop.age > .22 && gap < 1.9) {
        const count = store(this.save.inventory, drop.item, drop.count, drop.wear)
        if (count < drop.count) this.emit({ type: 'pickup', item: drop.item, count: drop.count - count })
        drop.count = count
      }
      return drop.count > 0 && drop.age < 900
    })
    for (const site of landmarks) if (!this.save.seen.includes(site.id) && spread(this.save.player, site.point) < site.distance) {
      this.save.seen.push(site.id)
      this.emit({ type: 'notice', message: site.name })
    }
  }
}

export const harborTerminal = cell(harbor.x - 2, harbor.y, harbor.z + 1)
export const stationTerminal = cell(fieldStation.x, fieldStation.y, fieldStation.z - 4)
