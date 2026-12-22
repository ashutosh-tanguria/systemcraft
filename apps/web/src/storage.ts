import { canStand, inPlot, instructions, maxParts, maxProgram, partOrder, salvage, type Building, type Instruction, type World } from '../../../packages/sim/world.ts'
import type { Settings } from './view.ts'

type Entry = { revision: number; value: unknown }
const defaults: Settings = { view: '3d', graphics: 'high', sound: true, reduced: false }
let database: Promise<IDBDatabase> | undefined

function connect() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('systemcraft', 1)
    request.onupgradeneeded = () => { request.result.createObjectStore('saves') }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); database = undefined }
      resolve(db)
    }
    request.onerror = () => { database = undefined; reject(request.error) }
    request.onblocked = () => { database = undefined; reject(new Error('Another tab is blocking storage.')) }
  })
  return database
}

export async function readLocal(key: string): Promise<unknown> {
  const db = await connect()
  return new Promise((resolve, reject) => {
    const request = db.transaction('saves').objectStore('saves').get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const int = (value: unknown, lo: number, hi: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= lo && value <= hi

export function parseWorld(value: unknown, mode?: World['mode']): World {
  if (!record(value) || value.schemaVersion !== 1 || !int(value.seed, 0, 4294967295)
    || (value.mode !== 'expedition' && value.mode !== 'creative') || (mode !== undefined && value.mode !== mode)
    || !record(value.avatar) || typeof value.avatar.x !== 'number' || typeof value.avatar.z !== 'number'
    || !int(value.stock, 0, maxParts) || typeof value.restored !== 'boolean'
    || !Array.isArray(value.buildings) || value.buildings.length > 42
    || !Array.isArray(value.collected) || value.collected.length > salvage.length
    || !Array.isArray(value.program) || value.program.length > maxProgram) throw new Error('Invalid or unsupported world save.')
  const buildings: Building[] = []
  for (const item of value.buildings) {
    if (!record(item) || !int(item.x, 1, 7) || !int(item.z, 0, 5) || !int(item.turn, 0, 3)) throw new Error('Invalid building.')
    const part = partOrder.find(entry => entry === item.part)
    if (!part || !inPlot({ x: item.x, z: item.z }) || buildings.some(p => p.x === item.x && p.z === item.z)) throw new Error('Invalid building in plot.')
    buildings.push({ x: item.x, z: item.z, turn: item.turn, part })
  }
  const collected: number[] = []
  for (const item of value.collected) {
    if (!int(item, 0, salvage.length - 1) || collected.includes(item)) throw new Error('Invalid salvage record.')
    collected.push(item)
  }
  const program: Instruction[] = []
  for (const item of value.program) {
    const command = instructions.find(entry => entry === item)
    if (!command) throw new Error('Invalid rover instruction.')
    program.push(command)
  }
  const world: World = {
    schemaVersion: 1, seed: value.seed, mode: value.mode, avatar: { x: value.avatar.x, z: value.avatar.z },
    buildings, stock: value.stock, collected, restored: value.restored, program,
  }
  if (!canStand(world, world.avatar)) throw new Error('Invalid player position.')
  return world
}

export async function loadWorld(mode: World['mode']): Promise<{ revision: number; value: World } | null> {
  const entry = await readLocal(mode)
  if (entry === undefined) return null
  if (!record(entry) || !int(entry.revision, 1, Number.MAX_SAFE_INTEGER)) throw new Error('Invalid save revision.')
  return { revision: entry.revision, value: parseWorld(entry.value, mode) }
}

export async function saveWorld(world: World, expected: number): Promise<number> {
  return writeRevision(world.mode, world, expected)
}

export async function writeRevision(key: string, world: unknown, expected: number): Promise<number> {
  const value = structuredClone(world)
  const db = await connect()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('saves', 'readwrite')
    const store = transaction.objectStore('saves')
    const request = store.get(key)
    let conflict = false
    request.onsuccess = () => {
      const current = request.result as Entry | undefined
      if ((current === undefined && expected !== 0) || (current !== undefined && (!record(current) || current.revision !== expected))) {
        conflict = true
        transaction.abort()
        return
      }
      store.put({ revision: expected + 1, value }, key)
    }
    transaction.oncomplete = () => resolve(expected + 1)
    transaction.onabort = () => reject(conflict ? new Error('Another tab changed this slot. Export this session or reopen the world.') : transaction.error)
  })
}

export async function loadSettings(): Promise<Settings> {
  const value = await readLocal('settings')
  return {
    ...defaults, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    ...(record(value) && {
      view: value.view === '2d' ? '2d' : '3d',
      graphics: value.graphics === 'low' ? 'low' : 'high',
      sound: value.sound !== false,
      reduced: typeof value.reduced === 'boolean' ? value.reduced : matchMedia('(prefers-reduced-motion: reduce)').matches,
    }),
  }
}

export async function saveSettings(settings: Settings) {
  return writeLocal('settings', settings)
}

export async function writeLocal(key: string, value: object) {
  const db = await connect()
  const snapshot = { ...value }
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('saves', 'readwrite')
    transaction.objectStore('saves').put(snapshot, key)
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
  })
}

export async function listLocal(prefix: string): Promise<string[]> {
  const db = await connect()
  return new Promise((resolve, reject) => {
    const request = db.transaction('saves').objectStore('saves').getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff'))
    request.onsuccess = () => resolve(request.result.filter((key): key is string => typeof key === 'string'))
    request.onerror = () => reject(request.error)
  })
}
