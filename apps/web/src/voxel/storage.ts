import { validateSave } from '../../../../packages/sim/voxel/save.ts'
import type { Save } from '../../../../packages/sim/voxel/game.ts'
import { listLocal, readLocal, writeLocal, writeRevision } from '../storage.ts'
import { presets, type Graphics } from './scene.ts'

const prefix = 'voxel/world/'
const preferences = 'voxel/settings'
export type Snapshot = { value: Save; revision: number }
export type Settings = {
  graphics: Graphics; fov: number; sensitivity: number; bob: boolean; reduced: boolean
  master: number; music: number; environment: number; effects: number
}
export const baseSettings = (): Settings => ({
  graphics: 'low', fov: 70, sensitivity: .22, bob: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  master: .72, music: .32, environment: .46, effects: .74,
})
export async function settings() {
  const defaults = baseSettings()
  const stored = await readLocal(preferences)
  if (!stored || typeof stored !== 'object') return defaults
  const s = stored as Partial<Settings>
  const value = (v: unknown, lo: number, hi: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback
  return {
    graphics: s.graphics && Object.hasOwn(presets, s.graphics) ? s.graphics : defaults.graphics,
    fov: value(s.fov,52,105,defaults.fov), sensitivity: value(s.sensitivity,.05,.6,defaults.sensitivity),
    bob: typeof s.bob === 'boolean' ? s.bob : defaults.bob, reduced: typeof s.reduced === 'boolean' ? s.reduced : defaults.reduced,
    master: value(s.master,0,1,defaults.master), music: value(s.music,0,1,defaults.music),
    environment: value(s.environment,0,1,defaults.environment), effects: value(s.effects,0,1,defaults.effects),
  } satisfies Settings
}
export const storeSettings = (s: Settings) => writeLocal(preferences,s)
export const storeSave = (s: Save, revision: number) => writeRevision(prefix + s.id,s,revision)
export async function worlds() {
  const keys = await listLocal(prefix)
  const entries = await Promise.allSettled(keys.map(async k => {
    const entry = await readLocal(k) as Snapshot | undefined
    if (!entry || !Number.isSafeInteger(entry.revision) || entry.revision < 1) throw new Error('Invalid world revision.')
    const value = validateSave(entry.value)
    if (prefix + value.id !== k) throw new Error('World ID mismatch.')
    return { revision: entry.revision, value }
  }))
  return entries
}
