import { B, add, cell, key, parseCell, spread } from './blocks.ts'
import type { Game, Machine } from './game.ts'
import type { Item, Stack } from './items.ts'

export const directions = [cell(1,0,0),cell(0,0,1),cell(-1,0,0),cell(0,0,-1)] as const
export const directionNames = ['East (+X)', 'South (+Z)', 'West (−X)', 'North (−Z)'] as const
export const hasOutput = (id: B) => id === B.Extractor || id === B.Conveyor || id === B.Processor
export const pressInput = (item: Item) => item === 'copper' || item === 'iron' || item === B.Sand
const outputSlot = (m: Machine) => m.id === B.Processor ? 1 : 0
const productLimit = 64
export const beltLimit = 4

export class Factory {
  readonly moving = new Map<string, { item: Item; target: string }>()
  private monitorCache = new Map<string, string[]>()
  constructor(private game: Game) {}

  private monitors(address: string) {
    const cached = this.monitorCache.get(address)
    if (cached !== undefined) return cached
    const { terrain, powered } = this.game
    const origin = parseCell(address), queue = [origin], visited = new Set([address])
    const connections = [...directions,cell(0,1,0),cell(0,-1,0)]
    const connected: string[] = []
    for (let i = 0; i < queue.length && i < 64; i++) {
      for (const delta of connections) {
        const next = add(queue[i]!,delta), at = key(next)
        if (visited.has(at)) continue
        visited.add(at)
        const block = terrain.at(next)
        if (block === B.Monitor && powered.has(at) && !this.game.save.infrastructure.nodes[at]?.isolated) connected.push(at)
        if (block === B.DataCable) queue.push(next)
      }
    }
    this.monitorCache.set(address,connected)
    return connected
  }
  observation(monitor: string) {
    if (!this.game.powered.has(monitor) || this.game.save.infrastructure.nodes[monitor]?.isolated) return []
    const local = Object.entries(this.game.save.machines).filter(([address,machine])=>machine.id===B.Processor && spread(parseCell(monitor),parseCell(address))<=16).slice(0,16)
    this.monitorCache.clear()
    return local.filter(([address])=>this.monitors(address).includes(monitor)).map(([address,machine])=>({address,status:this.status(address),input:machine.stock[0]?.count??0,output:machine.stock[1]?.count??0,target:machine.target}))
  }
  canProcess(address: string, press: Machine) {
    if (press.target === undefined) return true
    const input = press.stock[0]
    if (!input || press.output === undefined || !this.monitors(address).length) return false
    const item = input.item === B.Sand ? B.Glass : B.Alloy
    const next = this.destination(address,press.output,item)
    return !!next && !this.reachedTarget(press,next.machine,item)
  }
  status(address: string) {
    const machine = this.game.save.machines[address]
    if (!machine) return 'Removed'
    if (machine.id !== B.Conveyor && !this.game.powered.has(address)) return 'Unpowered'
    if (machine.target !== undefined && !this.monitors(address).length) return 'Waiting for powered monitor'
    const source = machine.stock[outputSlot(machine)]
    const input = machine.id === B.Processor ? machine.stock[0] : null
    const product = source?.item ?? (input ? input.item === B.Sand ? B.Glass : B.Alloy : undefined)
    if (machine.output !== undefined && product !== undefined) {
      const next = this.destination(address,machine.output,product)
      if (!next) return 'Output blocked'
      if (this.reachedTarget(machine,next.machine,product)) return 'Stock target reached'
    }
    if (machine.id === B.Extractor && !source && !this.ore(address)) return 'Vein exhausted'
    if (machine.id === B.Processor && !machine.stock[0]) return 'Waiting for input'
    return machine.id === B.Conveyor && !source ? 'Belt empty' : 'Ready'
  }
  configure(p: string, output: number | null, target: number | null) {
    const machine = this.game.save.machines[p]
    if (!machine || !hasOutput(machine.id) || spread(this.game.save.player,parseCell(p)) > 6) return false
    if (output !== null && (!Number.isInteger(output) || !directions[output])) return false
    if (target !== null && (machine.id !== B.Processor || output === null || !Number.isInteger(target) || target < 1 || target > 32)) return false
    machine.output = output ?? undefined
    machine.target = target ?? undefined
    return true
  }
  private ore(address: string) {
    const point = add(parseCell(address),cell(0,-1,0)), block = this.game.terrain.at(point)
    if (block === B.Copper || block === B.Iron || block === B.Coal) return { point, block, item: block === B.Copper ? 'copper' : block === B.Iron ? 'iron' : 'fuel' } as const
    return undefined
  }
  private destination(address: string, direction: number, item: Item) {
    const target = key(add(parseCell(address),directions[direction]!))
    const machine = this.game.save.machines[target]
    if (!machine) return undefined
    if (machine.id === B.Processor && pressInput(item) && this.space(machine,0,item,productLimit)) return { target,machine,slot:0 }
    if (machine.id === B.Conveyor && this.space(machine,0,item,beltLimit)) return { target,machine,slot:0 }
    if (machine.id === B.Crate) {
      const index = machine.stock.findIndex(s => s?.item === item && s.count < productLimit)
      const slot = index < 0 ? machine.stock.indexOf(null) : index
      if (slot >= 0) return { target,machine,slot }
    }
    return undefined
  }
  private space(m: Machine, slot: number, item: Item, capacity: number) {
    const s = m.stock[slot]
    return !s || s.item === item && s.count < capacity
  }
  private reachedTarget(source: Machine, destination: Machine, item: Item) {
    return source.target !== undefined && (destination.id !== B.Crate || destination.stock.reduce((n,s) => n + (s?.item === item ? s.count : 0),0) >= source.target)
  }
  private extract(address: string, machine: Machine) {
    if (machine.stock[0]) return
    const ore = this.ore(address)
    if (!ore) return
    machine.progress += .25
    if (machine.progress < 2.5) return
    if (this.game.creative || this.game.adventureEdit(ore.point,ore.block,B.Stone)) machine.stock[0] = { item: ore.item, count: 8 }
    machine.progress = 0
  }
  tick() {
    this.monitorCache.clear()
    this.moving.clear()
    const transfers: { address: string; machine: Machine; source: Stack }[] = []
    for (const address in this.game.save.machines) {
      const machine = this.game.save.machines[address]!
      if (!hasOutput(machine.id) || machine.id !== B.Conveyor && !this.game.powered.has(address)) continue
      if (machine.id === B.Extractor) this.extract(address,machine)
      const source = machine.stock[outputSlot(machine)]
      if (machine.output !== undefined && source) transfers.push({ address,machine,source })
    }
    // Snapshot the sources before moving stock so an item cannot cross several belts in one tick.
    for (const { address,machine,source } of transfers) {
      if (machine.target !== undefined && !this.monitors(address).length) continue
      const next = this.destination(address,machine.output!,source.item)
      if (!next || this.reachedTarget(machine,next.machine,source.item)) continue
      if (machine.stock[outputSlot(machine)] !== source) continue
      const { slot,target } = next, to = next.machine.stock[slot]
      if (to) to.count++
      else next.machine.stock[slot] = { item:source.item,count:1 }
      if (--source.count === 0) machine.stock[outputSlot(machine)] = null
      this.moving.set(address,{ item:source.item,target })
      if (machine.id === B.Processor && next.machine.id === B.Crate && source.item === B.Alloy && spread(parseCell(target),this.game.adventure.sites.foundry) < 14) this.game.save.adventure.shipment = true
    }
  }
}
