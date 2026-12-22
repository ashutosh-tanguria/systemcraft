import { adventureDefaults, isDifficulty, maxAdventureTick, siteIds, type AdventureState } from './adventure.ts'
import { beltLimit, hasOutput } from './factory.ts'
import { isMissionId, routeMission } from '../../curriculum/missions.ts'
import { fieldLimits } from '../../runner/fieldscript.ts'
import { engineeringDefaults, missionReward, type Engineering } from './engineering.ts'
import { B, cell, isMachine, key, parseCell, type Cell } from './blocks.ts'
import { commands, maxDrops, maxEdits, maxMachineCount, maxOrders, spawn, type Machine, type Order, type Save } from './game.ts'
import { blank, inventorySize, isItem, isTool, stackSize, tools, type Inventory, type Stack } from './items.ts'
import { landmarks, height, initialMachines, newEngineeringMachines, Terrain, worldLimit } from './terrain.ts'
import { readInfrastructure } from './infrastructure.ts'
import { collides, sneaking, standing } from './physics.ts'

export const maxBackup = 5_000_000
export const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,64}$/i.test(v)
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const integer = (v: unknown, lo: number, hi: number): v is number => num(v, lo, hi) && Number.isInteger(v)
const bool = (v: unknown): v is boolean => typeof v === 'boolean'
const invalid = (entry: string): never => { throw new Error(`Invalid world backup (${entry}).`) }

function point(v: unknown, discrete = false): Cell {
  const kind = discrete ? integer : num
  if (!object(v) || !kind(v.x, -worldLimit, worldLimit) || !kind(v.y, 0, height + 5) || !kind(v.z, -worldLimit, worldLimit)) return invalid('position')
  return cell(v.x, v.y, v.z)
}

function readStack(v: unknown): Stack {
  if (!object(v) || !isItem(v.item) || !integer(v.count, 1, stackSize)) return invalid('item stack')
  if (isTool(v.item)) {
    if (v.count !== 1 || !integer(v.wear, 1, tools[v.item].limit)) return invalid('tool condition')
    return { item: v.item, count: 1, wear: v.wear }
  }
  return { item: v.item, count: v.count }
}
function readInventory(v: unknown, count: number): Inventory {
  if (!Array.isArray(v) || v.length !== count) return invalid('inventory size')
  return v.map(s => s === null ? null : readStack(s))
}
function address(k: string) {
  const p = point(parseCell(k), true)
  if (key(p) !== k || p.y < 1 || p.y >= height) return invalid('block address')
  return p
}

function engineeringState(value:unknown): Engineering {
  if(value===undefined) return engineeringDefaults()
  if(!object(value)||value.version!==1||!bool(value.coil)||!object(value.completed)) return invalid('engineering progress')
  const engineering=engineeringDefaults()
  for(const [id,progress] of Object.entries(value.completed)) {
    if(!isMissionId(id)||!object(progress)||!integer(progress.round,0,9999)||!integer(progress.best,1,fieldLimits.steps)
      ||!integer(progress.unclaimed,0,missionReward(id)[1])||!integer(progress.output,-2147483648,2147483647)
      ||!Array.isArray(progress.route)||progress.route.length>25||Array.from(progress.route).some(tile=>!integer(tile,0,24))
      ||!Array.isArray(progress.sequence)||progress.sequence.length>fieldLimits.output||Array.from(progress.sequence).some(n=>!integer(n,-2147483648,2147483647))
      ||routeMission(id)&&progress.sequence.length>0||!routeMission(id)&&progress.route.length>0) return invalid('mission progress')
    engineering.completed[id]={round:progress.round,best:progress.best,unclaimed:progress.unclaimed,output:progress.output,
      route:[...progress.route] as number[],sequence:[...progress.sequence] as number[]}
  }
  if(value.coil&&!engineering.completed.bfs) return invalid('Axle upgrade')
  engineering.coil=value.coil
  return engineering
}

function readAdventure(value: unknown): AdventureState {
  if (value === undefined) return adventureDefaults()
  if (!object(value) || value.version !== 1 || !bool(value.installed) || !isDifficulty(value.difficulty)
    || !integer(value.ticks,0,maxAdventureTick) || !num(value.health,0,100) || value.health === 0 || !num(value.food,0,100) || !num(value.energy,0,100)
    || !bool(value.armor) || !integer(value.chapter,0,5) || !integer(value.pumps,0,3) || !integer(value.relays,0,3)
    || !bool(value.starter) || !bool(value.shipment)
    || !Array.isArray(value.seen) || value.seen.length > siteIds.length || new Set(value.seen).size !== value.seen.length
    || !Array.isArray(value.forageAt) || value.forageAt.length !== 2 || !integer(value.forageAt[0],0,maxAdventureTick) || !integer(value.forageAt[1],0,maxAdventureTick)) return invalid('adventure data')
  const camp = value.camp === null ? null : point(value.camp)
  const seen = Array.from(value.seen,id=>siteIds.find(candidate=>candidate===id)??invalid('adventure site'))
  if (!value.installed && (seen.length || value.chapter) || value.chapter >= 3 && (!value.starter || !value.shipment)
    || value.chapter < 3 && value.pumps !== 0 || value.chapter >= 4 && value.pumps !== 3
    || value.chapter < 4 && value.relays !== 0 || (value.chapter === 5) !== (value.relays === 3)) return invalid('chapter progress')
  return { version:1, installed:value.installed, difficulty:value.difficulty, ticks:value.ticks, health:value.health, energy:value.energy, food:value.food, armor:value.armor,
    chapter:value.chapter, camp, seen, pumps:value.pumps, relays:value.relays, starter:value.starter, shipment:value.shipment,
    forageAt:[value.forageAt[0],value.forageAt[1]] }
}

export function validateSave(input: unknown): Save {
  if (!object(input) || input.schemaVersion !== 2) return invalid('unsupported version')
  const v = input
  if (!validId(v.id) || typeof v.name !== 'string' || !v.name.trim() || v.name.length > 42 || /[\u0000-\u001f]/.test(v.name)
    || !integer(v.seed, 0, 0xffffffff) || v.mode !== 'survival' && v.mode !== 'creative') return invalid('world details')
  if (!object(v.player) || !bool(v.player.crouch) || !num(v.yaw, -Math.PI, Math.PI) || !num(v.pitch, -1.56, 1.56)
    || !integer(v.selected, 0, 8) || !num(v.time, 0, 1)) return invalid('player')
  let player = { ...point(v.player), velocity: 0, grounded: false, crouch: v.player.crouch }
  if (!object(v.terrain) || Object.keys(v.terrain).length > maxEdits) return invalid('terrain edits')
  const terrain: Save['terrain'] = {}
  for (const [k, block] of Object.entries(v.terrain)) {
    address(k)
    if (!integer(block, B.Air, B.BerryBush)||block===B.Bedrock) return invalid('block')
    terrain[k] = block
  }
  const world = new Terrain(v.seed, terrain)
  if (collides(world, player, player.crouch ? sneaking : standing)) {
    if(v.engineering!==undefined || player.x < -34 || player.x > -24 || player.z < -13 || player.z > -3 || player.y < 7 || player.y > 13) return invalid('obstructed player position')
    let safe={...player,...spawn,crouch:false}
    while(safe.y<height&&collides(world,safe,standing)) safe={...safe,y:safe.y+1}
    player=safe
  }
  if (!object(v.machines) || Object.keys(v.machines).length > maxMachineCount) return invalid('machine list')
  const machines: Save['machines'] = {}
  for (const [k, m] of Object.entries(v.machines)) {
    const p = address(k)
    if (!object(m) || !integer(m.id, B.Cable, B.Conveyor) || !isMachine(m.id) || world.at(p) !== m.id
      || !num(m.fuel, 0, 660) || !num(m.progress, 0, 2.5)) return invalid('machine')
    const stock = readInventory(m.stock, 9)
    if (m.id === B.Processor) {
      if (stock[0] && stock[0].item !== 'copper' && stock[0].item !== 'iron' && stock[0].item !== B.Sand) return invalid('press input')
      if (stock[1] && stock[1].item !== B.Alloy && stock[1].item !== B.Glass) return invalid('press output')
    }
    if (m.output !== undefined && (!hasOutput(m.id) || !integer(m.output,0,3))) return invalid('factory output')
    if (m.target !== undefined && (m.id !== B.Processor || m.output === undefined || !integer(m.target,1,32))) return invalid('stock target')
    if ((m.id === B.Extractor || m.id === B.Conveyor) && (stock.slice(1).some(Boolean) || stock[0] && (isTool(stock[0].item)
      || stock[0].count > (m.id === B.Extractor ? 8 : beltLimit)
      || m.id === B.Extractor && !['copper','iron','fuel'].some(item=>item===stock[0]?.item)))) return invalid('factory stock')
    const machine: Machine = { id: m.id, fuel: m.fuel, stock, progress: m.progress, output:m.output, target:m.target }
    machines[k] = machine
  }
  for (const p of initialMachines) {
    const k=key(p)
    if (!isMachine(world.at(p))||machines[k]) continue
    if(v.engineering!==undefined||!newEngineeringMachines.has(k)||Object.hasOwn(terrain,k)) return invalid('missing machine state')
    machines[k]={id:p.id,fuel:0,progress:0,stock:blank(9)}
  }
  for (const [k, block] of Object.entries(terrain)) {
    if (isMachine(block) && !machines[k]) return invalid('missing placed machine state')
  }
  if (!object(v.robot) || !bool(v.robot.repaired) || !num(v.robot.heading, -Math.PI, Math.PI)
    || !num(v.robot.battery, 0, 100) || typeof v.robot.status !== 'string' || v.robot.status.length > 72
    || !Array.isArray(v.robot.orders) || v.robot.orders.length > maxOrders || !integer(v.robot.cursor, 0, v.robot.orders.length)) return invalid('Axle')
  const orders: Order[] = v.robot.orders.map(order => {
    if (!object(order)) return invalid('Axle order')
    const command = commands.find(c => c === order.command)
    if (!command) return invalid('Axle command')
    return command === 'Waypoint' || command === 'Inspect machine' || command === 'Repair machine' || command === 'Explore' && order.target !== undefined ? { command, target: point(order.target, true) } : { command }
  })
  if (!Array.isArray(v.drops) || v.drops.length > maxDrops || !Array.isArray(v.seen) || v.seen.length > landmarks.length) return invalid('world progress')
  const drops = v.drops.map(drop => {
    const stack = readStack(drop)
    if (!object(drop) || !num(drop.age, 0, 900)) return invalid('dropped item')
    return { ...stack, p: point(drop.p), age: drop.age }
  })
  const seen = v.seen.map(id => landmarks.find(site => site.id === id)?.id ?? invalid('landmark'))
  const equipment = readInventory(v.equipment, 1)
  if (equipment[0] && equipment[0].item !== B.Torch && equipment[0].item !== B.Crystal) return invalid('belt light')
  return { schemaVersion: 2, id: v.id, name: v.name, mode: v.mode, seed: v.seed, player, terrain, machines, drops, seen, engineering:engineeringState(v.engineering), infrastructure:readInfrastructure(v.infrastructure,v.seed,world,terrain,v.mode==='creative'),
    adventure:readAdventure(v.adventure), inventory: readInventory(v.inventory, inventorySize), equipment, selected: v.selected, yaw: v.yaw, pitch: v.pitch, time: v.time,
    robot: { p: point(v.robot.p), home: point(v.robot.home), repaired: v.robot.repaired, battery: v.robot.battery, orders, cursor: v.robot.cursor,
      status: v.robot.status, cargo: readInventory(v.robot.cargo, 6), heading: v.robot.heading } }
}
