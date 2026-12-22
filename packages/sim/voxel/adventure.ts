import { B, add, cell, center, isSolid, key, spread, type Cell } from './blocks.ts'
import type { Game } from './game.ts'
import { annexConsole, vaultTerminal } from './engineering.ts'
import { quantity, remove, store } from './items.ts'
import { collides, standing, trace } from './physics.ts'
import { surface, type Terrain } from './terrain.ts'

export const difficulties = ['peaceful', 'normal', 'hard'] as const
export type Difficulty = typeof difficulties[number]
export const isDifficulty = (value: unknown): value is Difficulty => difficulties.some(d => d === value)
export const chapters = ['The First Spark', 'Signals Below', 'The Forgotten Factory', 'The Broken Warden', 'The Network Awakens'] as const
export const siteIds = ['vault', 'foundry', 'warden', 'marsh', 'ridge'] as const
export type SiteId = typeof siteIds[number]
export const siteNames: Record<SiteId, string> = { vault: 'Lumen Vault', foundry: 'Tideworks Foundry', warden: 'Warden Spillway', marsh: 'Reedwatch', ridge: 'Alder Crown' }
export type AdventureState = {
  version: 1; installed: boolean; difficulty: Difficulty; ticks: number; health: number; energy: number; food: number
  armor: boolean; camp: Cell | null; chapter: number; seen: SiteId[]; pumps: number; relays: number
  starter: boolean; shipment: boolean; forageAt: [number, number]
}
export const adventureDefaults = (difficulty: Difficulty = 'peaceful'): AdventureState => ({
  version: 1, installed: false, difficulty, ticks: 0, health: 100, energy: 100, food: 100, armor: false,
  camp: null, chapter: 0, seen: [], pumps: 0, relays: 0, starter: false, shipment: false, forageAt: [0, 0],
})

export const maxAdventureTick = 0x7fffffff
const after = (time: number, duration: number) => Math.min(maxAdventureTick, time + duration)
export const storm = (state: AdventureState) => state.ticks % 1800 >= 1320 && state.ticks % 1800 < 1500
export const dark = (time: number) => time > .53 || time < .025
const at = (p: Cell, x: number, y: number, z: number) => add(p, cell(x, y, z))

export function adventureSites(seed: number) {
  const plot = (x: number, z: number) => cell(x, Math.max(13, surface(seed, x, z) + 1), z)
  return { vault: vaultTerminal, foundry: plot(16, 6), warden: plot(19, -35), marsh: plot(-10, 19), ridge: plot(-10, -37) }
}
export const pumpPoints = (warden: Cell) => [at(warden, -4, 0, 3), at(warden, 4, 0, 3)] as const
export const veinPoint = (foundry: Cell) => at(foundry, -3, -1, -2)
const vaultSignal = at(vaultTerminal,0,2,0)
const beacon = (p: Cell) => at(p, 0, 3, 0)
export function adventureLayout(seed: number) {
  const sites = adventureSites(seed)
  const tiles = new Map<string, { p: Cell; block: B }>()
  const put = (p: Cell, block: B) => tiles.set(key(p), { p, block })
  for (const id of ['foundry', 'warden', 'marsh', 'ridge'] as const) {
    const p = sites[id], large = id === 'foundry' || id === 'warden', width = large ? 5 : 2, depth = large ? 4 : 2
    const floor = id === 'marsh' ? B.Planks : id === 'ridge' ? B.Stone : B.Brick
    for (let x = -width; x <= width; x++) for (let z = -depth; z <= depth + 1; z++) {
      const column = at(p, x, 0, z)
      const top = surface(seed, column.x, column.z)
      for (let y = Math.min(top, p.y - 1); y < p.y - 1; y++) put({ ...column, y }, B.Stone)
      put(at(column, 0, -1, 0), large && (x === 0 || z === -depth) ? B.Alloy : floor)
      for (let y = p.y; y <= Math.max(p.y + 4, top + 5); y++) put({ ...column, y }, B.Air)
      if (Math.abs(x) === width && (z === -depth || z === depth)) {
        for (let y = 0; y < (large ? 4 : 2); y++) put(at(column, 0, y, 0), B.Alloy)
        put(at(column, 0, large ? 4 : 2, 0), B.Torch)
      }
      if (id === 'foundry' && z === -depth) put(at(column, 0, 3, 0), B.Alloy)
    }
    put(p, B.SignalDesk)
    put(at(p, 0, 2, 0), B.Alloy)
    put(beacon(p), B.Glass)
    const rampDirection = id === 'marsh' ? -1 : 1
    const startZ = depth + (rampDirection > 0 ? 2 : 1)
    let previous = p.y - 1
    for (let distance=startZ; distance<=startZ+9; distance++) {
      const z = distance*rampDirection
      previous += Math.sign(Math.max(11,surface(seed,p.x,p.z+z)) - previous)
      for (let x = -2; x <= 2; x++) {
        const q = at(p, x, 0, z), y = surface(seed, q.x, q.z)
        for (let fill = Math.min(y, previous); fill <= previous; fill++) put({ ...q, y:fill },floor)
        for (let cut = previous+1; cut <= Math.max(y+6,previous+2); cut++) put({ ...q,y:cut },B.Air)
      }
    }
  }
  put(vaultSignal,B.Glass)
  const { foundry, warden, marsh, ridge } = sites
  put(veinPoint(foundry), B.Copper)
  for (let x = -5; x <= -4; x++) put(at(foundry, x, -1, -2), B.Iron)
  for (const p of pumpPoints(warden)) { put(p, B.SignalDesk); put(at(p, 0, 1, 0), B.Glass) }
  for (const x of [-3, 3]) for (let y = 0; y < 2; y++) put(at(warden, x, y, 0), B.Brick)
  for (const p of [at(marsh, -2, 0, 0), at(ridge, 2, 0, 0)]) put(p, B.BerryBush)
  return [...tiles.values()]
}

export function plantSites(terrain: Terrain, clearance?: Cell) {
  const changes = adventureLayout(terrain.seed).filter(({ p, block }) => terrain.at(p) !== block)
  if (changes.some(({ p }) => Object.hasOwn(terrain.changes, key(p)) || clearance && spread(center(p), clearance) < 4)) return false
  if (Object.keys(terrain.changes).length + changes.length > 24_000) return false
  for (const { p, block } of changes) terrain.set(p, block)
  return true
}

export type Creature = { id: string; kind: 'sparkling' | 'glitch' | 'warden'; p: Cell; home: Cell; heading: number; phase: 'idle' | 'watch' | 'charge' | 'restored'; until: number; integrity: number }
const floorAt = (p: Cell) => cell(Math.floor(p.x), Math.floor(p.y + .05), Math.floor(p.z))
const eye = (p: Cell, h: number) => at(p, 0, h, 0)
function visible(terrain: Terrain, from: Cell, to: Cell) {
  const distance = spread(from, to)
  return distance < .05 || !trace(terrain, cell(from.x, from.y, from.z), cell((to.x-from.x)/distance,(to.y-from.y)/distance,(to.z-from.z)/distance), distance-.18)
}

export class Expedition {
  readonly sites: ReturnType<typeof adventureSites>
  readonly creatures: Creature[] = []
  private clock = 0
  private hurtUntil = 0
  private swingUntil = 0
  private fallSpeed = 0
  private wardenCooldown = 0
  private rationClock = 0
  private followingUntil = 0
  constructor(private game: Game) {
    this.sites = adventureSites(game.save.seed)
    if (!game.save.infrastructure.lab) this.populate()
  }
  get state() { return this.game.save.adventure }
  get pressured() { return this.state.installed && !this.game.creative && this.state.difficulty !== 'peaceful' }
  get chapter() { return this.state.chapter }
  get starts() { return this.state.installed && !this.game.save.infrastructure.lab }
  certified(id: SiteId) {
    const { engineering: {completed:field}, infrastructure: {completed:contracts} } = this.game.save
    if (id === 'vault') return !!(field.bfs || field.binary)
    if (id === 'warden') return !!(field.knapsack && contracts.cache && contracts.database)
    if (id === 'marsh') return !!(field.heap && contracts.queue && contracts.internet)
    if (id === 'ridge') return !!(field.dijkstra && contracts.first && contracts.traffic)
    return false
  }
  hasPart(id: SiteId) {
    return this.game.creative || this.certified(id) || quantity(this.game.save.inventory,id==='vault'?B.Crystal:B.Alloy)>0
  }
  private spendPart(id: SiteId) {
    return this.game.creative || this.certified(id) || remove(this.game.save.inventory,id==='vault'?B.Crystal:B.Alloy,1)
  }
  private announce(message: string, p?: Cell) {
    this.game.emit(p ? { type: 'mission', point: p, message } : { type: 'notice', message })
  }
  private populate() {
    if (!this.starts) return
    const { terrain } = this.game
    const start = (x: number, z: number) => {
      for (let y = surface(terrain.seed,x,z)+1; y >= 12; y--) {
        const p = cell(x+.5,y,z+.5)
        if (!collides(terrain,p,.7,.23) && isSolid(terrain.get(x,y-1,z)) && terrain.get(x,y,z)!==B.Water) return p
      }
      return cell(x+.5,15,z+.5)
    }
    const sites = this.sites
    const entries = [
      ['fern','sparkling',start(3,5)], ['reed','sparkling',at(center(sites.marsh),-1,-.5,1)],
      ['echo','glitch',cell(-19.5,9,-6.5)], ['slag','glitch',at(center(sites.foundry),3,-.5,-1)],
      ['warden','warden',at(center(sites.warden),0,-.5,-2.25)],
    ] as const
    for (const [id, kind, p] of entries) this.creatures.push({ id, kind, p: { ...p }, home: p, heading: 0, phase: 'idle', until: 0, integrity: 3 })
  }
  install() {
    if (this.starts || this.game.save.infrastructure.lab || !plantSites(this.game.terrain, this.game.save.player)) return false
    this.state.installed = true
    this.game.refreshTerrain(adventureLayout(this.game.save.seed).map(({ p }) => p))
    this.populate()
    return true
  }
  sprint(wanted: boolean, dt: number) {
    if (!this.pressured) return wanted
    const s = this.state
    const sprinting = wanted && s.energy >= 3
    s.energy = Math.max(0, Math.min(100, s.energy + (sprinting ? -7.4 : s.food > 14 ? 9 : 4) * dt))
    return sprinting
  }
  landing(velocity: number, wet: boolean, grounded: boolean) {
    if (!grounded) this.fallSpeed = wet ? 0 : Math.min(this.fallSpeed, velocity)
    else {
      if (!wet && this.fallSpeed < -15.5) this.hurt(Math.round((-this.fallSpeed - 14) * 3), 'Hard landing')
      this.fallSpeed = 0
    }
  }
  hurt(amount: number, source: string) {
    const s = this.state
    if (!this.pressured || s.ticks < this.hurtUntil) return
    this.hurtUntil = after(s.ticks, 10)
    s.health = Math.max(0, s.health - Math.max(1, Math.round(amount * (s.armor ? .65 : 1) * (s.difficulty === 'hard' ? 1.45 : 1))))
    if (!s.health) {
      const camp = this.game.respawn(s.camp ?? undefined)
      this.fallSpeed = 0
      s.health = 100; s.energy = 100; s.food = Math.max(45, s.food)
      this.hurtUntil = after(s.ticks, 30)
      this.announce(`${source} · Recovered at ${camp ? 'your camp' : 'the trailhead'}.`)
    } else this.game.emit({ type: 'hurt', message: `${source} · ${Math.ceil(s.health)} health` })
  }
  snack() {
    if (this.game.creative || !remove(this.game.save.inventory, 'berries', 1)) return false
    this.state.food = Math.min(100, this.state.food + 35)
    this.state.health = Math.min(100, this.state.health + 12)
    this.announce('Alderberries · Nourishment and health restored.')
    return true
  }
  equip() {
    if (this.state.armor || !remove(this.game.save.inventory, 'jacket', 1)) return false
    this.state.armor = true
    return true
  }
  private close(p: Cell, distance = 5) { return spread(this.game.save.player, center(p)) <= distance }
  camp(p: Cell) {
    const { terrain, save } = this.game
    if (terrain.at(p) !== B.CampKit || !this.close(p)) return false
    for (const delta of [cell(1,0,0),cell(-1,0,0),cell(0,0,1),cell(0,0,-1)]) {
      const q = at(center(add(p,delta)),0,-.5,0)
      if (!isSolid(terrain.at(at(floorAt(q),0,-1,0))) || terrain.at(floorAt(q)) === B.Water || collides(terrain,q,standing)) continue
      this.state.camp = q
      this.state.health = 100; this.state.energy = 100
      const roofed = Array.from({ length: 5 }, (_, i) => terrain.at(at(p,0,i+2,0))).some(isSolid)
      if (this.starts && save.robot.repaired && this.chapter === 0 && roofed) this.advance(p)
      else this.announce(save.robot.repaired && this.chapter === 0 ? 'Camp set. Add a roof 2–6 blocks over the cot to finish the shelter.' : 'Rested · Personal recovery point set.')
      return true
    }
    return false
  }
  forage(p: Cell) {
    if (!this.close(p) || this.game.terrain.at(p) !== B.BerryBush) return false
    const index = p.x === this.sites.marsh.x - 2 && p.z === this.sites.marsh.z ? 0 : 1
    if (this.state.forageAt[index] > this.state.ticks) return false
    const inventory = structuredClone(this.game.save.inventory)
    if (store(inventory, 'berries', 3)) return false
    this.game.save.inventory = inventory
    this.state.forageAt[index] = after(this.state.ticks, 900)
    this.announce('Picked three alderberries.')
    return true
  }
  private advance(p: Cell) {
    const title = chapters[this.state.chapter++]
    this.announce(`${title} complete`, p)
  }
  private lamp(p: Cell) { this.game.adventureEdit(p, B.Glass, B.Crystal) }
  siteAt(p: Cell): SiteId | undefined {
    if (!this.starts) return undefined
    return siteIds.find(id => key(this.sites[id]) === key(p) || id === 'vault' && key(annexConsole) === key(p) || id === 'warden' && pumpPoints(this.sites.warden).some(q => key(q) === key(p)))
  }
  use(p: Cell, axle = false) {
    if (axle ? spread(this.game.save.robot.p,center(p)) > 3 : !this.close(p)) return false
    const s = this.state, id = this.siteAt(p)
    if (!id || (id === 'vault' ? this.game.terrain.at(p) !== B.Terminal : this.game.terrain.at(p) !== B.SignalDesk)) return false
    if (axle && (id !== 'warden' || key(p) === key(this.sites.warden))) return false
    switch (id) {
      case 'vault':
        if (s.chapter !== 1 || !this.spendPart(id)) return false
        this.lamp(vaultSignal); this.advance(p); return true
      case 'foundry':
        if (s.chapter !== 2) return false
        if (!s.starter) {
          const inv = structuredClone(this.game.save.inventory)
          for (const [item,count] of [[B.Extractor,1],[B.Conveyor,3],[B.Processor,1],[B.Crate,1],[B.Generator,1],[B.Cable,8],[B.Monitor,1],[B.DataCable,5],['fuel',2]] as const) {
            if (store(inv,item,count)) return false
          }
          this.game.save.inventory = inv; s.starter = true
          this.announce('Foundry kit added to your backpack.')
          return true
        }
        if (!s.shipment) return false
        this.lamp(beacon(p)); this.advance(p); return true
      case 'warden': {
        if (s.chapter !== 3) return false
        const pump = pumpPoints(this.sites.warden).findIndex(q => key(q) === key(p))
        if (pump !== -1) {
          if (s.pumps & (1 << pump)) return false
          s.pumps |= 1 << pump
          this.lamp(at(p,0,1,0)); this.announce(pump === 0 ? 'Coolant circulating' : 'Surge shunt grounded', p)
          return true
        }
        if (s.pumps !== 3 || !this.spendPart(id)) return false
        this.lamp(beacon(p)); this.advance(p); return true
      }
      case 'marsh': case 'ridge': {
        const bit = id === 'marsh' ? 1 : 2
        if (s.chapter !== 4 || (s.relays & bit) || !this.spendPart(id)) return false
        s.relays |= bit
        this.lamp(beacon(p))
        if (s.relays === 3) this.advance(p)
        else this.announce(`${siteNames[id]} transmitting`, p)
        return true
      }
    }
  }
  travel(from: Cell) {
    if (this.chapter < 5 || !this.close(from) || this.game.terrain.at(from) !== B.SignalDesk) return false
    const id = this.siteAt(from)
    if (id !== 'marsh' && id !== 'ridge') return false
    const to = this.sites[id === 'marsh' ? 'ridge' : 'marsh']
    const landing = at(center(to),0,-.5,1)
    if (collides(this.game.terrain,landing,standing) || !isSolid(this.game.terrain.at(at(floorAt(landing),0,-1,0)))) return false
    this.game.respawn(landing)
    return true
  }
  creatureAt(bearing: Cell) {
    const p = eye(this.game.save.player, this.game.save.player.crouch ? 1.16 : 1.63)
    return this.creatures.find(c => {
      if (c.integrity <= 0) return false
      const head = eye(c.p,c.kind === 'warden' ? 1.4 : .42), gap = spread(p,head)
      return gap < 3.4 && gap > .05 && ((head.x-p.x)*bearing.x+(head.y-p.y)*bearing.y+(head.z-p.z)*bearing.z)/gap > .87 && visible(this.game.terrain,p,head)
    })
  }
  greet(c: Creature) {
    if (c.kind !== 'sparkling') return false
    if (!this.creatures.includes(c) || spread(c.p,this.game.save.player) > 4) return false
    this.followingUntil = after(this.state.ticks, 90)
    this.announce(c.id === 'fern' ? 'Fern chirps. Follow the crystal markers down to Lumen Vault.' : 'Reed chirps. Alderberries grow beside the relay desk.')
    return true
  }
  strike(c: Creature) {
    if (!this.creatures.includes(c) || spread(c.p,this.game.save.player) > 3.5 || this.game.creative || c.kind !== 'glitch' || this.state.difficulty === 'peaceful' || c.integrity <= 0) return false
    if (this.swingUntil > this.state.ticks) return true
    this.swingUntil = after(this.state.ticks, 5)
    c.integrity -= this.game.damageTool() ? 2 : 1
    c.phase = 'idle'; c.until = after(this.state.ticks, c.integrity > 0 ? 16 : 300)
    this.announce(c.integrity > 0 ? 'Glitch staggered' : 'Glitch dispersed')
    return true
  }
  private move(c: Creature, target: Cell, speed: number) {
    const d = Math.hypot(target.x - c.p.x, target.z - c.p.z)
    if (d < .44) return
    const dx = (target.x-c.p.x)/d * speed, dz = (target.z-c.p.z)/d * speed
    c.heading = Math.atan2(dx,dz)
    for (const [x,z] of [[dx,dz],[dx,0],[0,dz]] as const) {
      for (const y of [0,-1,1]) {
        const p = at(c.p,x,y,z), q = floorAt(p)
        if (this.game.terrain.at(q) === B.Water || !isSolid(this.game.terrain.at(at(q,0,-1,0))) || collides(this.game.terrain,p,.55,.20)) continue
        c.p = p
        return
      }
    }
  }
  private updateCreature(c: Creature) {
    const { player, time } = this.game.save, ticks = this.state.ticks
    const gap = spread(c.p,player)
    if (c.kind === 'warden') {
      if (this.chapter >= 4) { c.phase = 'restored'; return }
      if (this.chapter !== 3 || gap > 13 || !this.pressured || this.state.pumps === 3) { c.phase = 'idle'; return }
      if (c.phase === 'charge' && ticks >= c.until) {
        if (gap < 10 && visible(this.game.terrain,eye(c.p,1.15),eye(player,1.0))) this.hurt(ticks % 2 ? 22 : 26,'Warden surge')
        this.wardenCooldown = after(ticks, this.state.pumps === 0 ? 32 : 47)
        c.phase = 'watch'
      } else if (c.phase !== 'charge' && ticks >= this.wardenCooldown) {
        c.phase = 'charge'; c.until = after(ticks, 11)
        this.announce('Warden charging · Break line of sight behind brick cover.')
      }
      return
    }
    if (gap > 32) return
    if (c.integrity <= 0) {
      if (ticks < c.until || spread(c.home,player) < 10) return
      c.integrity = 3; c.p = { ...c.home }; c.phase = 'idle'
    }
    if (c.kind === 'glitch' && this.pressured && (dark(time) || storm(this.state) || c.id === 'echo' || this.state.difficulty === 'hard') && spread(c.home,player) < 10) {
      if (c.phase === 'charge') {
        if (ticks >= c.until) {
          if (gap < 1.8 && visible(this.game.terrain,eye(c.p,.45),eye(player,.8))) this.hurt(14,'Glitch discharge')
          c.phase = 'idle'; c.until = after(ticks, 15)
        }
        return
      }
      if (ticks < c.until) return
      if (gap < 1.65 && visible(this.game.terrain,eye(c.p,.45),eye(player,.8))) {
        c.phase = 'charge'; c.until = after(ticks, 7); this.announce('Glitch winding up · Step back or strike.')
      } else { c.phase = 'watch'; this.move(c,player,.28) }
    } else {
      c.phase = 'idle'
      const angle = ticks * .028 + c.home.x
      const follow = c.kind === 'sparkling' && ticks < this.followingUntil && gap > 1.6 && gap < 6 && spread(c.home,player)<8
      this.move(c,follow ? player : at(c.home,Math.cos(angle)*2,0,Math.sin(angle)*2),c.kind === 'sparkling' ? .24 : .13)
    }
  }
  tick(dt: number) {
    if (!this.starts) return
    this.clock += dt
    if (this.clock < .2) return
    this.clock -= .2
    const s = this.state
    s.ticks = after(s.ticks, 1)
    if (this.pressured) {
      const p = floorAt(this.game.save.player)
      if (storm(s) && s.ticks % 5 === 0 && !Array.from({length:8},(_,i)=>this.game.terrain.at(at(p,0,i+2,0))).some(isSolid)) {
        s.energy = Math.max(0,s.energy-(s.difficulty==='hard'?11:6))
      }
      s.food = Math.max(0, s.food - (s.difficulty === 'hard' ? .033 : .021))
      if (++this.rationClock >= 50) {
        this.rationClock = 0
        if (s.food <= 0 && s.health > 25) this.hurt(3,'Exhaustion')
        else if (s.food > 65 && s.health < 100 && s.ticks >= this.hurtUntil) s.health = Math.min(100,s.health+1)
      }
      if (s.ticks % 1800 === 1320) this.announce('A squall is moving in. Glitches become active in the rain.')
    }
    for (const id of siteIds) if (!s.seen.includes(id) && spread(this.game.save.player,center(this.sites[id])) < (id === 'vault' ? 6 : 11)) {
      s.seen.push(id); this.announce(siteNames[id])
    }
    for (const creature of this.creatures) this.updateCreature(creature)
  }
  guidance() {
    const s = this.state
    if (s.chapter === 0) return this.game.save.robot.repaired ? 'Craft a camp cot, place it under a roof and rest.' : 'Follow the trail to Alder Relay. Axle needs two planks and one copper.'
    if (s.chapter === 1) return 'Follow the crystal markers west of the trailhead into Lumen Vault. Bring one Lumen crystal to the signal desk at the existing logic terminal.'
    if (s.chapter === 2) return s.starter ? 'Place the drill on the copper tile. Route drill → belt → press → locker. Connect the drill and press to power. Collect alloy for later repairs and commission here once the locker receives a shipment.' : 'Find the brick Tideworks Foundry east of the trailhead. Recover the factory kit from its signal desk.'
    if (s.chapter === 3) return 'Find the Warden Spillway northeast of Alder Relay. Switch on both side stations, use the brick cover, then fit one alloy plate into the center desk.'
    if (s.chapter === 4) return 'Bring one alloy to each relay desk. Reedwatch is south of the trailhead and Alder Crown is northwest of Alder Relay.'
    return 'Reedwatch and Alder Crown are broadcasting again. Their desks can now move you between stations. An answering signal came from beyond the coast.'
  }
  get supplies() { return quantity(this.game.save.inventory,B.Alloy) }
}
