export type Point = { x: number; z: number }
export const parts = {
  deck: { label: 'Bus tile', cost: 1, solid: false },
  relay: { label: 'Relay', cost: 1, solid: true },
  lamp: { label: 'Worklight', cost: 2, solid: false },
  wall: { label: 'Bulkhead', cost: 1, solid: true },
}
export type Part = keyof typeof parts
export type Building = Point & { part: Part; turn: number }
export const partOrder: Part[] = ['deck', 'relay', 'lamp', 'wall']

export const stationSeed = 714
export const spawn = { x: 0, z: 7 }
export const dock = { x: -4, z: 5 }
export const depot = { x: -4, z: 2 }
export const source = { x: 0, z: 3 }
export const beacon = { x: 8, z: 3 }
export const wreck = { x: 4, z: 3 }
export const plot = { minX: 1, maxX: 7, minZ: 0, maxZ: 5 }
export const salvage: readonly Point[] = [{ x: 1, z: 7 }, { x: -8, z: 4 }, { x: 6, z: -1 }]
export const landmarks = [
  { name: 'Signal Plaza', x: -1, z: -4, width: 5, depth: 4 },
  { name: 'Logic Foundry', x: 7, z: -5, width: 6, depth: 4 },
  { name: 'Tideworks Workshop', x: -8, z: -1, width: 4, depth: 5 },
] as const
export const directions = [
  { x: 0, z: -1 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 },
] as const
export const instructions = ['north', 'east', 'south', 'west', 'collect', 'deliver'] as const
export type Instruction = (typeof instructions)[number]
export const maxProgram = 16
export const maxParts = 999

export type World = {
  schemaVersion: 1
  seed: number
  mode: 'expedition' | 'creative'
  avatar: Point
  buildings: Building[]
  stock: number
  collected: number[]
  restored: boolean
  program: Instruction[]
}

export function createWorld(seed = stationSeed, mode: World['mode'] = 'expedition'): World {
  return {
    schemaVersion: 1, seed: seed >>> 0, mode, avatar: { ...spawn }, buildings: [],
    stock: 4, collected: [], restored: false, program: [],
  }
}

export const same = (a: Point, b: Point) => a.x === b.x && a.z === b.z
export const cellKey = (p: Point) => `${p.x},${p.z}`
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function grain(seed: number, x: number, z: number, salt = 0): number {
  let bits = (seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77) ^ Math.imul(salt, 0xc2b2ae3d)) >>> 0
  bits = Math.imul(bits ^ (bits >>> 16), 0x21f0aaad)
  bits = Math.imul(bits ^ (bits >>> 15), 0x735a2d97)
  return ((bits ^ (bits >>> 15)) >>> 0) / 4294967296
}

export function terrain(seed: number, x: number, z: number): 'yard' | 'grass' | 'rock' | 'sea' {
  if (x >= -11 && x <= 11 && z >= -8 && z <= 8) {
    const yard = (x >= -5 && x <= 9 && z >= -6 && z <= 7)
      || (z >= 2 && z <= 5) || (x < -5 && z >= -3 && z <= 2)
    return yard ? 'yard' : 'grass'
  }
  const contour = (x * x) / 242 + ((z + 1) ** 2) / 163
  if (contour < 1.13 + grain(seed, x, z) * .19) return 'rock'
  return 'sea'
}

export function inPlot(p: Point) {
  return Number.isInteger(p.x) && Number.isInteger(p.z)
    && p.x >= plot.minX && p.x <= plot.maxX && p.z >= plot.minZ && p.z <= plot.maxZ
}

function overlaps(p: Point, center: Point, width: number, depth: number, radius: number) {
  return Math.abs(p.x - center.x) < width / 2 + radius && Math.abs(p.z - center.z) < depth / 2 + radius
}

export function canStand(world: World, p: Point, radius = .23): boolean {
  for (const dx of [-radius, radius]) {
    for (const dz of [-radius, radius]) {
      const tile = terrain(world.seed, Math.round(p.x + dx), Math.round(p.z + dz))
      if (tile === 'sea' || tile === 'rock') return false
    }
  }
  return !landmarks.some(site => overlaps(p, site, site.width, site.depth, radius))
    && ![source, beacon, wreck].some(site => overlaps(p, site, .86, .86, radius))
    && !world.buildings.some(site => parts[site.part].solid && overlaps(p, site, .8, .8, radius))
}

export function move(world: World, dx: number, dz: number, seconds: number, sprint: boolean) {
  const magnitude = Math.max(1, Math.hypot(dx, dz))
  const step = Math.min(.05, Math.max(0, seconds)) * (sprint ? 6.4 : 3.8) / magnitude
  const next = { ...world.avatar, x: world.avatar.x + dx * step }
  if (canStand(world, next)) world.avatar.x = next.x
  next.x = world.avatar.x
  next.z += dz * step
  if (canStand(world, next)) world.avatar.z = next.z
}

export type Revision = { removed?: Building; added?: Building }
export function build(world: World, target: Point, part: Part, turn: number): Revision | string {
  if (!inPlot(target)) return 'Choose a marked construction tile.'
  if (same(target, wreck)) return 'The damaged tile is blocked. Route around it.'
  if (world.buildings.some(p => same(p, target))) return 'Tile occupied. Remove the part first.'
  if (world.mode !== 'creative' && world.stock < parts[part].cost) return 'Out of alloy. Salvage a crate or run the rover.'
  if (parts[part].solid && overlaps(world.avatar, target, .8, .8, .24)) return 'Step clear of the tile first.'
  const added = { ...target, part, turn: ((turn % 4) + 4) % 4 }
  world.buildings.push(added)
  if (world.mode !== 'creative') world.stock -= parts[part].cost
  return { added }
}

export function remove(world: World, target: Point): Revision | string {
  const index = world.buildings.findIndex(b => same(b, target))
  const removed = world.buildings[index]
  if (!removed) return 'Nothing to remove here.'
  if (world.mode !== 'creative' && world.stock + parts[removed.part].cost > maxParts) return 'Alloy storage is full.'
  world.buildings.splice(index, 1)
  if (world.mode !== 'creative') world.stock += parts[removed.part].cost
  return { removed }
}

export function undo(world: World, revision: Revision): Revision | string {
  if (revision.added) return remove(world, revision.added)
  const removed = revision.removed
  return removed ? build(world, removed, removed.part, removed.turn) : 'Nothing to undo.'
}

function ports(item?: Building): number {
  if (!item || item.part === 'wall') return 0
  if (item.part === 'relay') return item.turn % 2 === 0 ? 0b1010 : 0b0101
  return 0b1111
}

export function circuit(world: Pick<World, 'buildings'>) {
  const byCell = new Map(world.buildings.map(part => [cellKey(part), part]))
  const powered = new Set([cellKey(source)])
  const queue: Point[] = [source]
  for (const current of queue) {
    const item = byCell.get(cellKey(current))
    if (item?.part === 'lamp') continue
    const output = same(current, source) ? 0b0010 : ports(item)
    directions.forEach((delta, side) => {
      const neighbor = { x: current.x + delta.x, z: current.z + delta.z }
      const key = cellKey(neighbor)
      const input = same(neighbor, beacon) ? 0b1000 : ports(byCell.get(key))
      if (powered.has(key) || !(output & (1 << side)) || !(input & (1 << ((side + 2) % 4)))) return
      powered.add(key)
      queue.push(neighbor)
    })
  }
  return { powered, live: powered.has(cellKey(beacon)) }
}

export function collect(world: World, index: number) {
  const spot = salvage[index]
  if (!spot || distance(spot, world.avatar) > 1.5 || world.collected.includes(index) || world.stock + 6 > maxParts) return false
  world.stock += 6
  world.collected.push(index)
  return true
}

export type Rover = { position: Point; carrying: boolean; index: number; program: readonly Instruction[]; status: string }
export function dispatch(program: readonly Instruction[]): Rover {
  return { position: { ...dock }, carrying: false, index: 0, program: program.slice(0, maxProgram), status: 'Running' }
}

export function stepRover(world: World, rover: Rover): void {
  if (rover.status !== 'Running') return
  const command = rover.program[rover.index]
  if (!command) {
    rover.status = rover.carrying ? 'Cargo aboard. Return to dock and deliver.' : 'Route complete.'
    return
  }
  let error = ''
  if (command === 'collect') {
    if (!same(rover.position, depot) || rover.carrying) error = 'Collect at the scrap bin with an empty rover.'
    else rover.carrying = true
  } else if (command === 'deliver') {
    if (!same(rover.position, dock) || !rover.carrying) error = 'Deliver at the dock with cargo aboard.'
    else if (world.stock + 5 > maxParts) error = 'Alloy storage is full.'
    else {
      rover.carrying = false
      world.stock += 5
    }
  } else {
    const offset = directions[instructions.indexOf(command)]
    if (!offset) error = 'Unknown instruction.'
    else {
      const next = { x: rover.position.x + offset.x, z: rover.position.z + offset.z }
      if (!canStand(world, next, .08)) error = 'Rover path blocked.'
      else rover.position = next
    }
  }
  rover.index++
  if (error) rover.status = error
}
