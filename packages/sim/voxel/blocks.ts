export enum B {
  Air, Grass, Dirt, Stone, Sand, Gravel, Log, Pine, Leaves, Needles, Water, Coal, Copper, Iron, Crystal,
  Planks, Alloy, Glass, Cable, Generator, Lamp, Charger, Processor, Crate, Terminal, Torch, Brick, Bedrock,
  DataCable, Client, Compute, Balancer, Database, Cache, Queue, Worker, Gateway, Monitor, Backup, ContractBoard,
  Extractor, Conveyor, CampKit, SignalDesk, BerryBush,
}

export const blocks = [
  ['Air', 0], ['Sod', .38], ['Dirt', .32], ['Stone', 1.6], ['Sand', .27], ['Gravel', .36],
  ['Alder log', .85], ['Pine log', .85], ['Alder leaves', .19], ['Pine needles', .19], ['Water', 0],
  ['Coal seam', 1.6], ['Copper seam', 1.45], ['Iron seam', 2.15], ['Lumen crystal', 1.25],
  ['Planks', .52], ['Riveted alloy', 1.6], ['Glass', .25], ['Bus cable', .35], ['Generator', 1.45],
  ['Worklight', .5], ['Charging dock', .9], ['Ore press', 1.1], ['Cargo locker', .7],
  ['Logic terminal', 1.1], ['Torch', .18], ['Kiln brick', 1.2], ['Bedrock', Infinity],
  ['Data conduit', .35], ['Client terminal', .75], ['Compute server', 1.05], ['Load balancer', .9],
  ['Database', 1.2], ['Cache', .85], ['Message queue', .9], ['Worker machine', 1.1], ['API gateway', .95],
  ['Monitoring station', .85], ['Backup node', 1.1], ['Contract board', 1.1],
  ['Vein drill', 1.4], ['Transfer belt', .55], ['Camp cot', .45], ['Signal desk', 1.1], ['Alderberry bush', .35],
] as const

export const machines = [B.Cable, B.Generator, B.Lamp, B.Charger, B.Processor, B.Crate, B.Terminal,
  B.Client, B.Compute, B.Balancer, B.Database, B.Cache, B.Queue, B.Worker, B.Gateway, B.Monitor, B.Backup, B.Extractor, B.Conveyor] as const
export type MachineBlock = typeof machines[number]
export const isMachine = (id: B): id is MachineBlock => machines.some(value => value === id)
export const conductive = (id: B) => [B.Cable, B.Generator].includes(id)
export const isSolid = (id: B) => id !== B.Air && id !== B.Water && id !== B.Torch && id !== B.Cable && id !== B.DataCable && id !== B.Conveyor && id !== B.CampKit
export const isOpen = (id: B) => !isSolid(id) || id === B.Glass || id === B.Leaves || id === B.Needles
export const isLog = (id: B) => id === B.Log || id === B.Pine
export const isStone = (id: B) => [B.Stone, B.Coal, B.Copper, B.Iron, B.Crystal, B.Alloy, B.Brick].includes(id)

export type Cell = { x: number; y: number; z: number }
export const key = ({ x, y, z }: Cell) => `${x},${y},${z}`
export const cell = (x: number, y: number, z: number): Cell => ({ x, y, z })
export const parseCell = (value: string): Cell => {
  const [x = NaN, y = NaN, z = NaN] = value.split(',').map(Number)
  return { x, y, z }
}
export const add = (a: Cell, b: Cell): Cell => cell(a.x + b.x, a.y + b.y, a.z + b.z)
export const center = (p: Cell): Cell => cell(p.x + .5, p.y + .5, p.z + .5)
export const spread = (a: Cell, b: Cell) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const faces = [cell(1, 0, 0), cell(-1, 0, 0), cell(0, 1, 0), cell(0, -1, 0), cell(0, 0, 1), cell(0, 0, -1)] as const
