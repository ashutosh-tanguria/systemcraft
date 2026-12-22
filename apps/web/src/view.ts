import type { Part, Point, Rover, World } from '../../../packages/sim/world.ts'

export type Settings = {
  view: '3d' | '2d'
  graphics: 'low' | 'high'
  sound: boolean
  reduced: boolean
}

export type Frame = {
  world: World
  settings: Settings
  menu: boolean
  target: Point
  part: Part
  rotation: number
  rover: Rover | null
  revision: number
  heading: number
  moving: boolean
  jump: number
  angle: number
  zoom: number
  time: number
}

export type View = {
  render(frame: Frame): void
  pick(x: number, y: number): Point | null
  dispose(): void
}
