import { B, add, cell, isSolid, type Cell } from './blocks.ts'
import type { Terrain } from './terrain.ts'

export const radius = .29
export const standing = 1.78
export const sneaking = 1.29
export type Walker = Cell & { velocity: number; grounded: boolean; crouch: boolean }
export type Input = { sideways: number; forward: number; sprint: boolean; jump: boolean; crouch: boolean }
export const eyeHeight = (p: Walker) => p.crouch ? 1.16 : 1.63
export const look = (yaw: number, pitch: number) => cell(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
const epsilon = .001

export function overlaps(p: Cell, at: Cell, h: number, r = radius) {
  return p.x + r > at.x && p.x - r < at.x + 1 && p.z + r > at.z && p.z - r < at.z + 1 && p.y + h > at.y && p.y < at.y + 1
}

export function collides(terrain: Terrain, p: Cell, h: number, r = radius) {
  for (let y = Math.floor(p.y + epsilon); y <= Math.floor(p.y + h - epsilon); y++)
    for (let z = Math.floor(p.z - r + epsilon); z <= Math.floor(p.z + r - epsilon); z++)
      for (let x = Math.floor(p.x - r + epsilon); x <= Math.floor(p.x + r - epsilon); x++)
        if (isSolid(terrain.get(x, y, z))) return true
  return false
}

export function walk(terrain: Terrain, p: Walker, input: Input, yaw: number, seconds: number) {
  const dt = Math.max(0, Math.min(seconds, 1 / 30))
  p.crouch = input.crouch || collides(terrain, p, standing)
  const h = p.crouch ? sneaking : standing
  const inWater = terrain.get(Math.floor(p.x), Math.floor(p.y + .3), Math.floor(p.z)) === B.Water
  const speed = inWater ? 2.4 : p.crouch ? 2.05 : input.sprint ? 6.65 : 4.25
  const distance = dt * speed / Math.max(1, Math.hypot(input.sideways, input.forward))
  const dx = (input.sideways * Math.cos(yaw) - input.forward * Math.sin(yaw)) * distance
  const dz = (-input.forward * Math.cos(yaw) - input.sideways * Math.sin(yaw)) * distance
  for (const [axis, amount] of [['x', dx], ['z', dz]] as const) {
    const next = { ...p, [axis]: p[axis] + amount }
    if (!collides(terrain, next, h) && (!p.crouch || !p.grounded || inWater || collides(terrain, { ...next, y: next.y - .09 }, .085))) p[axis] = next[axis]
  }
  if (p.grounded && input.jump && !p.crouch) p.velocity = 7.35
  if (inWater && input.jump) p.velocity = 3.8
  p.velocity = Math.max(inWater ? -2.2 : -22, p.velocity - (inWater ? 7 : 21) * dt)
  const next = { ...p, y: p.y + p.velocity * dt }
  p.grounded = false
  if (collides(terrain, next, h)) {
    if (p.velocity <= 0) {
      const top = Math.floor(p.y + epsilon)
      if (!collides(terrain, { ...p, y: top }, h)) p.y = top
      p.grounded = true
    } else {
      const ceiling = Math.floor(next.y + h - epsilon) - h
      if (!collides(terrain, { ...p, y: ceiling }, h)) p.y = ceiling
    }
    p.velocity = 0
  } else p.y = next.y
  return inWater
}

export type Hit = { point: Cell; normal: Cell; block: B; distance: number }

export function trace(terrain: Terrain, start: Cell, direction: Cell, reach: number): Hit | null {
  const at = cell(Math.floor(start.x), Math.floor(start.y), Math.floor(start.z))
  const step = cell(Math.sign(direction.x), Math.sign(direction.y), Math.sign(direction.z))
  const delta = cell(1 / Math.abs(direction.x), 1 / Math.abs(direction.y), 1 / Math.abs(direction.z))
  const border = cell(Infinity, Infinity, Infinity)
  for (const axis of ['x', 'y', 'z'] as const)
    if (step[axis]) border[axis] = (at[axis] + (step[axis] > 0 ? 1 : 0) - start[axis]) / direction[axis]
  let t = 0
  let normal = cell(0, 0, 0)
  while (t <= reach) {
    const block = terrain.at(at)
    if(block===B.Cable||block===B.DataCable||block===B.Conveyor||block===B.CampKit) {
      const top=at.y+(block===B.Cable?.15:block===B.Conveyor?.28:block===B.CampKit?.32:.42)
      if(start.y+t*direction.y<=top) return {point:at,normal,block,distance:t}
      if(direction.y<0) {
        const surface=(top-start.y)/direction.y
        if(surface<=Math.min(border.x,border.y,border.z,reach)) return {point:at,normal:cell(0,1,0),block,distance:surface}
      }
    } else if (block !== B.Air && block !== B.Water) return { point: at, normal, block, distance: t }
    const axis = border.x <= border.y && border.x <= border.z ? 'x' : border.y <= border.z ? 'y' : 'z'
    t = border[axis]
    border[axis] += delta[axis]
    at[axis] += step[axis]
    normal = cell(0, 0, 0)
    normal[axis] = -step[axis]
  }
  return null
}

export const adjacent = (hit: Hit) => add(hit.point, hit.normal)
