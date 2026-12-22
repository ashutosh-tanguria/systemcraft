import { B, blocks, isLog, isMachine, isStone } from './blocks.ts'

export const hotbarSize = 9
export const inventorySize = 36
export const stackSize = 64
export type Tool = 'pick' | 'axe' | 'ironPick'
export type Material = 'fuel' | 'copper' | 'iron' | 'berries' | 'jacket'
export type Item = B | Tool | Material
export type Stack = { item: Item; count: number; wear?: number }
export type Inventory = (Stack | null)[]
export const tools = { pick: { name: 'Stone pick', limit: 80 }, axe: { name: 'Timber axe', limit: 96 }, ironPick: { name: 'Iron pick', limit: 220 } } as const
const materials = { fuel: 'Coal', copper: 'Copper', iron: 'Iron', berries: 'Alderberries', jacket: 'Riveted jacket' } as const
export const isTool = (id: unknown): id is Tool => typeof id === 'string' && Object.hasOwn(tools, id)
export const isItem = (id: unknown): id is Item => isTool(id) || typeof id === 'string' && Object.hasOwn(materials, id)
  || typeof id === 'number' && Number.isInteger(id) && id > B.Air && id <= B.CampKit && id !== B.ContractBoard && id !== B.Bedrock && id !== B.Water
export const label = (id: Item) => typeof id === 'number' ? blocks[id][0] : isTool(id) ? tools[id].name : materials[id]
export const categories = ['All', 'Terrain', 'Building', 'Power', 'Networks', 'Factory', 'Tools'] as const
export type Category = typeof categories[number]
export function category(item: Item): Exclude<Category, 'All'> {
  if (isTool(item) || item === 'berries' || item === 'jacket' || item === B.CampKit) return 'Tools'
  if (item === B.Extractor || item === B.Conveyor) return 'Factory'
  if(typeof item==='number'&&item>=B.DataCable)return 'Networks'
  if (typeof item !== 'number' || item === B.Torch || isMachine(item)) return 'Power'
  return item >= B.Planks ? 'Building' : 'Terrain'
}
export const spriteBlock = (id: Item) => typeof id === 'number' ? id : id === 'fuel' ? B.Coal : id === 'copper' ? B.Copper : id === 'berries' ? B.BerryBush : id === 'jacket' ? B.Alloy : B.Iron
export const blank = (slots = inventorySize): Inventory => Array.from({ length: slots }, () => null)
export const quantity = (inventory: Inventory, item: Item) => inventory.reduce((total, slot) => total + (slot?.item === item ? slot.count : 0), 0)

export function store(inventory: Inventory, item: Item, count: number, wear?: number): number {
  if (!isTool(item)) for (const entry of inventory) {
    if (entry?.item !== item) continue
    const move = Math.min(count, stackSize - entry.count)
    entry.count += move
    count -= move
    if (!count) return 0
  }
  for (let i = 0; i < inventory.length && count; i++) if (!inventory[i]) {
    const take = Math.min(count, isTool(item) ? 1 : stackSize)
    inventory[i] = { item, count: take, ...(isTool(item) ? { wear: wear ?? tools[item].limit } : {}) }
    count -= take
  }
  return count
}

export function remove(inventory: Inventory, item: Item, count: number) {
  if (quantity(inventory, item) < count) return false
  for (let i = 0; i < inventory.length && count; i++) {
    const slot = inventory[i]
    if (slot?.item !== item) continue
    const take = Math.min(count, slot.count)
    slot.count -= take
    count -= take
    if (!slot.count) inventory[i] = null
  }
  return true
}

export function moveItem(from: Inventory, i: number, to: Inventory, j: number) {
  const a = from[i], b = to[j]
  if (!a || i < 0 || i >= from.length || j < 0 || j >= to.length || from === to && i === j) return
  if (b?.item === a.item && !isTool(a.item)) {
    const count = Math.min(a.count, stackSize - b.count)
    a.count -= count
    b.count += count
    if (!a.count) from[i] = null
  } else {
    from[i] = b ?? null
    to[j] = a
  }
}

type Cost = [Item, number][]
export type Recipe = { name: string; cost: Cost; result: Stack; unlock?:'first'|'balanced'|'cache'|'factory' }
export const repairCost: Cost = [[B.Planks, 2], ['copper', 1]]
export const recipes: Recipe[] = [
  { name: 'Saw planks', cost: [[B.Log, 1]], result: { item: B.Planks, count: 4 } },
  { name: 'Saw pine planks', cost: [[B.Pine, 1]], result: { item: B.Planks, count: 4 } },
  { name: 'Stone pick', cost: [[B.Planks, 2], [B.Stone, 2]], result: { item: 'pick', count: 1 } },
  { name: 'Timber axe', cost: [[B.Planks, 2], [B.Stone, 1]], result: { item: 'axe', count: 1 } },
  { name: 'Iron pick', cost: [[B.Planks, 2], ['iron', 3]], result: { item: 'ironPick', count: 1 } },
  { name: 'Torch bundle', cost: [[B.Planks, 1], ['fuel', 1]], result: { item: B.Torch, count: 4 } },
  { name: 'Bus cables', cost: [['copper', 1]], result: { item: B.Cable, count: 4 } },
  { name: 'Coal generator', cost: [[B.Stone, 5], ['copper', 3], ['fuel', 1]], result: { item: B.Generator, count: 1 } },
  { name: 'Worklight', cost: [[B.Glass, 1], ['copper', 1]], result: { item: B.Lamp, count: 1 } },
  { name: 'Charging dock', cost: [[B.Planks, 4], ['copper', 2]], result: { item: B.Charger, count: 1 } },
  { name: 'Ore press', cost: [['iron', 2], ['copper', 2], [B.Stone, 3]], result: { item: B.Processor, count: 1 } },
  { name: 'Cargo locker', cost: [[B.Planks, 4]], result: { item: B.Crate, count: 1 } },
  { name: 'Logic terminal', cost: [['copper', 3], [B.Crystal, 1], [B.Planks, 2]], result: { item: B.Terminal, count: 1 } },
  { name: 'Kiln bricks', cost: [[B.Stone, 3], ['fuel', 1]], result: { item: B.Brick, count: 4 } },
  { name: 'Data conduits', cost: [['copper',1]], result: {item:B.DataCable,count:6} },
  { name: 'Client terminal', cost: [['copper',1],[B.Planks,2]], result: {item:B.Client,count:1} },
  { name: 'Compute server', cost: [['copper',2],[B.Stone,2]], result: {item:B.Compute,count:1} },
  { name: 'Monitoring station', cost: [['copper',1],[B.Glass,1]], result: {item:B.Monitor,count:1} },
  { name: 'Load balancer', cost: [['copper',2],[B.Planks,2]], result: {item:B.Balancer,count:1}, unlock:'first' },
  { name: 'API gateway', cost: [['copper',2],[B.Glass,1]], result: {item:B.Gateway,count:1}, unlock:'first' },
  { name: 'Message queue', cost: [['copper',1],[B.Planks,3]], result: {item:B.Queue,count:1}, unlock:'first' },
  { name: 'Worker machine', cost: [['copper',1],['iron',1]], result: {item:B.Worker,count:1}, unlock:'first' },
  { name: 'Database', cost: [['copper',1],['iron',2]], result: {item:B.Database,count:1}, unlock:'balanced' },
  { name: 'Cache', cost: [['copper',1],[B.Glass,1]], result: {item:B.Cache,count:1}, unlock:'balanced' },
  { name: 'Backup node', cost: [['copper',1],['iron',2]], result: {item:B.Backup,count:1}, unlock:'cache' },
  { name: 'Camp cot', cost: [[B.Planks, 3], [B.Leaves, 2]], result: {item:B.CampKit,count:1} },
  { name: 'Riveted jacket', cost: [[B.Alloy, 2],[B.Planks, 1]], result: {item:'jacket',count:1} },
  { name: 'Vein drill', cost: [['iron',2],['copper',2],[B.Stone,3]], result: {item:B.Extractor,count:1}, unlock:'factory' },
  { name: 'Transfer belts', cost: [[B.Planks,2],['copper',1]], result: {item:B.Conveyor,count:4}, unlock:'factory' },
]

export const canPay = (inventory: Inventory, cost: Cost) => cost.every(([item, count]) => quantity(inventory, item) >= count)
export function pay(inventory: Inventory, cost: Cost) {
  if (!canPay(inventory, cost)) return false
  for (const [item, count] of cost) remove(inventory, item, count)
  return true
}

export function craft(inventory: Inventory, recipe: Recipe, creative: boolean) {
  const next = structuredClone(inventory)
  if (!creative && !pay(next, recipe.cost) || store(next, recipe.result.item, recipe.result.count)) return false
  inventory.splice(0, inventory.length, ...next)
  return true
}

export function hardness(block: B, held: Item | undefined, creative: boolean) {
  if (block === B.Bedrock||block===B.ContractBoard) return Infinity
  if (creative) return .06
  const effective = held === 'axe' && (isLog(block) || block === B.Planks) || (held === 'pick' || held === 'ironPick') && isStone(block)
  return blocks[block][1] * (effective ? held === 'ironPick' ? .24 : .38 : 1)
}

export function harvest(block: B, held: Item | undefined): Item | null {
  if (block === B.Grass) return B.Dirt
  if (block === B.Coal) return 'fuel'
  if (block === B.Copper) return 'copper'
  if (block === B.Iron) return held === 'pick' || held === 'ironPick' ? 'iron' : null
  return isItem(block) ? block : null
}
