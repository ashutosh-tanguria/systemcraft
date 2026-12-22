import { annexConsole, rescueHatch, signalPoints } from './engineering.ts'
import { grain } from '../world.ts'
import { B, cell, isMachine, key, parseCell, type Cell, type MachineBlock } from './blocks.ts'

export const size = 16
export const height = 56
export const worldLimit = 32_000
export const sea = 11
export const defaultSeed = 714
export const fieldStation = cell(0, 15, -16)
export const dock = cell(3, 15, -17)
export const harbor = cell(34, 13, -20)
export const grotto = cell(-16, 12, 3)
export const landmarks = [
  { id: 'station', name: 'Alder Relay Station', point: fieldStation, distance: 10 },
  { id: 'harbor', name: 'Copperwake Harbor', point: harbor, distance: 13 },
  { id: 'vault', name: 'The Lumen Vault', point: cell(-20, 8, -8), distance: 8 },
  { id: 'ridge', name: 'Rookglass Ridge', point: cell(-35, 32, -51), distance: 20 },
] as const
export type Landmark = typeof landmarks[number]['id']
const wrap = (v: number) => (v % size + size) % size
export const chunkOf = (n: number) => Math.floor(n / size)
export const chunkKey = (x: number, z: number) => `${x},${z}`
export const index = (x: number, y: number, z: number) => (y * size + z) * size + x
const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (n: number) => n * n * (3 - 2 * n)
const noise = (seed: number, x: number, z: number, scale: number, salt: number) => {
  const ax = Math.floor(x / scale), az = Math.floor(z / scale)
  const dx = ease(x / scale - ax), dz = ease(z / scale - az)
  return mix(mix(grain(seed, ax, az, salt), grain(seed, ax + 1, az, salt), dx),
    mix(grain(seed, ax, az + 1, salt), grain(seed, ax + 1, az + 1, salt), dx), dz)
}

export function surface(seed: number, x: number, z: number) {
  const latitude = x + 5 * Math.sin(z / 23)
  const coast = clamp((latitude - 22) / 20) * 8.5
  const ridge = Math.max(0, 1 - Math.hypot((x + 40) / 39, (z + 62) / 52)) * 37
  const hills = noise(seed, x, z, 45, 1) * 9 + noise(seed, x, z, 13, 2) * 5
  const riverCenter = -37 + Math.sin(z / 18) * 6 + z * .17
  const river = clamp(1 - Math.abs(x - riverCenter) / 5) * 9 * clamp((z - 5) / 20)
  const raw = 8 + hills + ridge - coast - river
  // Blend hand-built landmarks into the procedural contours.
  const clearing = Math.max(clamp((13 - Math.abs(x)) / 8) * clamp((26 - Math.abs(z + 7)) / 7),
    clamp((9 - Math.abs(x + 13)) / 4) * clamp((10 - Math.abs(z - 4)) / 5))
  const harborPad = clamp((15 - Math.abs(x - 34)) / 6) * clamp((13 - Math.abs(z + 20)) / 6)
  return clamp(Math.floor(mix(mix(raw, 14, clearing), 12, harborPad)), 4, 46)
}

const fixtures = new Map<string, B>()
function set(x: number, y: number, z: number, id: B) { fixtures.set(key(cell(x, y, z)), id) }
function station(x0: number, y0: number, z0: number, w: number, d: number, coastal: boolean) {
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const edgeX = x === 0 || x === w - 1, back = z === 0, front = z === d - 1
    set(x0 + x, y0 - 1, z0 + z, z === 0 ? B.Alloy : B.Planks)
    for (let y = 0; y < 6; y++) {
      let id = B.Air
      if (y < 4 && ((edgeX && (back || front)) || back)) id = y === 3 ? B.Alloy : B.Brick
      if (edgeX && !back && !front && y < 3) id = y === 1 ? B.Glass : B.Alloy
      if (front && x !== Math.floor(w / 2) && Math.abs(x - w / 2) > 1.6 && y < 3) id = y === 1 ? B.Glass : B.Brick
      if (y === 4 || (y === 5 && x > 1 && x < w - 2 && z > 0 && z < d - 1)) id = x === 0 || x === w - 1 || front ? B.Alloy : B.Brick
      if (!coastal && y >= 4 && x > w - 4 && z > 1 && z < 5) id = B.Air
      set(x0 + x, y0 + y, z0 + z, id)
    }
  }
  set(x0 + 1, y0 + 2, z0 + d - 2, B.Torch)
  set(x0 + w - 2, y0 + 2, z0 + d - 2, B.Torch)
}
station(-5, 15, -22, 11, 8, false)
for (let y = 19; y <= 25; y++) set(-4, y, -20, B.Alloy)
for (let x = -6; x <= -2; x++) set(x, 23, -20, x === -4 ? B.Alloy : B.Glass)
set(-4, 25, -20, B.Crystal)
for (const x of [-5, 5]) {
  for (let z = -16; z <= -13; z++) set(x, 18, z, B.Planks)
  set(x, 15, -13, B.Brick)
  set(x, 16, -13, B.Alloy)
  set(x, 17, -13, B.Torch)
}
set(-3, 15, -17, B.Crate)
set(0, 15, -20, B.Terminal)
set(-3, 15, -20, B.Processor)
set(1, 15, -17, B.Generator)
set(dock.x, dock.y, dock.z, B.Charger)
set(2, 15, -18, B.Lamp)
for (let z = -14; z <= 10; z++) for (let x = -1; x <= 1; x++)
  set(x, 14, z, x === 0 || (z + x * 3) % 4 !== 0 ? B.Gravel : B.Grass)
for (const [x, y, z, id] of [[-4,15,5,B.Log],[-4,16,5,B.Log],[-4,17,5,B.Log],[-3,15,-5,B.Stone],[-4,15,-5,B.Copper],
  [-4,15,-6,B.Stone],[-5,15,-6,B.Copper],[-5,15,-5,B.Stone],[-4,16,-6,B.Coal],[-3,15,-4,B.Gravel]] as const) set(x, y, z, id)
station(28, 13, -26, 13, 9, true)
set(32, 13, -19, B.Terminal)
set(35, 13, -19, B.Generator)
set(36, 13, -19, B.Cable)
set(37, 13, -19, B.Lamp)
set(39, 13, -21, B.Charger)
set(31, 13, -23, B.Crate)
for (let x = 36; x < 56; x++) for (let z = -17; z <= -14; z++) {
  set(x, 12, z, B.Planks)
  if (x % 4 === 0 && z !== -16 && z !== -15) {
    set(x, 13, z, B.Alloy)
    set(x, 14, z, B.Torch)
    for (let y = 7; y < 12; y++) set(x, y, z, B.Log)
  }
}
for (let y = 13; y < 21; y++) set(39, y, -25, B.Alloy)
for (let y = 17; y < 19; y++) for (let x = 37; x < 42; x++) for (let z = -27; z < -22; z++)
  set(x, y, z, y === 17 ? B.Brick : B.Crystal)
for (let y = 9; y <= 12; y++) for (let x = -25; x <= -15; x++) for (let z = -12; z <= -4; z++) {
  const edge = x === -25 || x === -15 || z === -12 || z === -4
  set(x, y, z, edge && ((x + z) % 4 === 0) ? B.Brick : B.Air)
  set(x, 8, z, (x + z) % 3 === 0 ? B.Alloy : B.Stone)
}
for (let z = -5; z <= 10; z++) {
  const y = Math.min(14, Math.max(8, Math.floor((z + 4) / 2) + 8))
  for (let x = -18; x <= -14; x++) {
    set(x, y, z, B.Stone)
    for (let j = 1; j <= (z > 2 ? 11 : 3); j++) set(x, y + j, z, B.Air)
  }
  if (z % 4 === 0) set(-18, y + 1, z, B.Crystal)
}
for (const [x, z] of [[-23,-9],[-24,-5],[-18,-11],[-21,-10],[-24,-11],[-16,-8]] as const) set(x, 9, z, B.Crystal)
set(-22, 9, -8, B.Terminal)
set(-20, 9, -11, B.Crate)
for (let x=-33;x<=-25;x++) for(let z=-12;z<=-4;z++) {
  set(x,8,z,(x+z)%4===0?B.Alloy:B.Brick)
  for(let y=9;y<=12;y++) {
    const edge=(z===-12||z===-4||x===-33) && !(x===-33&&z===-9)
    set(x,y,z,y===12||edge?B.Brick:B.Air)
  }
}
for(const {x,y,z} of rescueHatch) set(x,y,z,B.Alloy)
for(let x=-33;x<=-32;x++) for(let z=-10;z<=-8;z++) {
  set(x,8,z,B.Alloy)
  if(z!==-9) set(x,9,z,B.Brick)
}
set(-33,9,-9,B.Crate)
set(-26,11,-8,B.Torch)
set(-31,11,-6,B.Torch)
set(annexConsole.x,annexConsole.y,annexConsole.z,B.Terminal)
export const newEngineeringMachines = new Set([key(annexConsole),key(cell(-33,9,-9))])
for (const {x,y,z} of Object.values(signalPoints)) set(x,y,z,B.Glass)


const deposits = new Map<string, { x: number; y: number; z: number; id: MachineBlock }>()
for (const [id, type] of fixtures) if (isMachine(type)) deposits.set(id, { ...parseCell(id), id: type })
export const initialMachines = [...deposits.values()]
const fixtureChunks = new Map<string, [number, B][]>()
for (const [position, block] of fixtures) {
  const { x, y, z } = parseCell(position)
  const k = chunkKey(chunkOf(x), chunkOf(z))
  const edits = fixtureChunks.get(k) ?? []
  edits.push([index(wrap(x), y, wrap(z)), block])
  fixtureChunks.set(k, edits)
}

function floorBlock(seed: number, x: number, z: number, y: number, top: number, cave: boolean): B {
  if (!y) return B.Bedrock
  if (y > top) return y <= sea ? B.Water : B.Air
  const depth = top - y
  if (depth < 3) {
    if (top <= sea + 1) return B.Sand
    if (top >= 28) return top >= 34 ? B.Stone : B.Gravel
    return !depth ? B.Grass : B.Dirt
  }
  const vein = grain(seed, Math.floor(x / 2), Math.floor(z / 2), Math.floor(y / 2) + 92)
  if (cave && y > 2 && depth > 4) {
    const pocket = noise(seed + Math.floor(y / 4), x + y * .42, z - y * .28, 10, 77)
    if (pocket > .63 && y < top - 4) return pocket > .735 || vein > .2 ? B.Air : B.Crystal
  }
  const ore = (vein * 2 + grain(seed, x, z, y + 42)) / 3
  if (ore > .88 && y < 11) return B.Crystal
  if (ore > .82 && depth > 6) return B.Iron
  if (ore > .76) return B.Copper
  if (ore > .7) return B.Coal
  return B.Stone
}

export function generate(seed: number, cx: number, cz: number): Uint8Array {
  const data = new Uint8Array(size * size * height)
  const originX = cx * size, originZ = cz * size
  const setLocal = (x: number, y: number, z: number, id: B) => {
    const lx = x - originX, lz = z - originZ
    if (lx >= 0 && lx < size && lz >= 0 && lz < size && y < height) data[index(lx, y, lz)] = id
  }
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const wx = originX + x, wz = originZ + z
    const top = surface(seed, wx, wz)
    const cave = noise(seed, wx, wz, 26, 73) > .46
    for (let y = 0; y <= Math.max(top, sea); y++) data[index(x, y, z)] = floorBlock(seed, wx, wz, y, top, cave)
  }
  for (let z = originZ - 3; z < originZ + size + 3; z++) for (let x = originX - 3; x < originX + size + 3; x++) {
    if (Math.abs(x) < 4 && z > -23 && z < 15 || Math.abs(x) < 7 && z < -11 && z > -25
      || Math.abs(x + 16) < 4 && Math.abs(z - 4) < 9 || Math.abs(x - 34) < 13 && Math.abs(z + 20) < 10
      || Math.hypot(x + 4, z - 5) < 3 || Math.hypot(x + 4, z + 5) < 3) continue
    const roll = grain(seed, x, z, 101)
    if (roll < .957 + noise(seed, x, z, 18, 18) * .032) continue
    const y = surface(seed, x, z)
    if (y <= sea + 1 || y > 33) continue
    const pine = y > 21 || grain(seed, x, z, 93) > .71
    const tall = (pine ? 7 : 4) + Math.floor(grain(seed, x, z, 92) * 3)
    for (let dy = pine ? -4 : -2; dy <= 1; dy++) {
      const radius = pine ? (dy > -1 ? 0 : dy < -2 ? 2 : 1) : dy === 1 ? 1 : 2
      for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > radius + 1 && grain(seed, x + dx, z + dz, dy) < .7) continue
        setLocal(x + dx, y + tall + dy, z + dz, pine ? B.Needles : B.Leaves)
      }
    }
    for (let dy = 1; dy <= tall; dy++) setLocal(x, y + dy, z, pine ? B.Pine : B.Log)
  }
  for (const [at, block] of fixtureChunks.get(chunkKey(cx, cz)) ?? []) data[at] = block
  return data
}

export class Terrain {
  private chunks = new Map<string, Uint8Array>()
  private edits = new Map<string, Map<number, B>>()
  constructor(readonly seed: number, readonly changes: Record<string, B>) {
    for (const [position, block] of Object.entries(changes)) this.patch(parseCell(position), block)
  }
  private patch(p: Cell, block: B | undefined) {
    const k = chunkKey(chunkOf(p.x), chunkOf(p.z))
    const at = index(wrap(p.x), p.y, wrap(p.z))
    const edits = this.edits.get(k) ?? new Map<number, B>()
    if (block === undefined) edits.delete(at)
    else edits.set(at, block)
    if (edits.size) this.edits.set(k, edits)
    else this.edits.delete(k)
  }
  chunk(cx: number, cz: number) {
    const k = chunkKey(cx, cz)
    let data = this.chunks.get(k)
    if (!data) {
      data = generate(this.seed, cx, cz)
      this.chunks.set(k, data)
    }
    return data
  }
  chunkEdits(cx: number, cz: number): ReadonlyMap<number, B> | undefined { return this.edits.get(chunkKey(cx, cz)) }
  get(x: number, y: number, z: number): B {
    if (y < 0 || Math.abs(x) > worldLimit || Math.abs(z) > worldLimit) return B.Bedrock
    if (y >= height) return B.Air
    const cx = chunkOf(x), cz = chunkOf(z), at = index(wrap(x), y, wrap(z))
    return this.chunkEdits(cx, cz)?.get(at) ?? this.chunk(cx, cz)[at] as B
  }
  at(p: Cell) { return this.get(p.x, p.y, p.z) }
  set(p: Cell, block: B) {
    const original = this.chunk(chunkOf(p.x), chunkOf(p.z))[index(wrap(p.x), p.y, wrap(p.z))]
    this.patch(p, block === original ? undefined : block)
    if (block === original) delete this.changes[key(p)]
    else this.changes[key(p)] = block
  }
  prune(cx: number, cz: number, radius: number) {
    for (const k of this.chunks.keys()) {
      const [x = 0, z = 0] = k.split(',').map(Number)
      if (Math.abs(x - cx) > radius || Math.abs(z - cz) > radius) this.chunks.delete(k)
    }
  }
}
