import * as T from 'three'
import { beacon, depot, dock, grain, inPlot, landmarks, plot, salvage, source, terrain, wreck, type Part } from '../../../packages/sim/world.ts'

const cube = new T.BoxGeometry()
const cylinder = new T.CylinderGeometry(.5, .5, 1, 8)
const soft = new T.MeshLambertMaterial()
const flat = new T.MeshBasicMaterial()
type Stamp = { x: number; y: number; z: number; w: number; h: number; d: number; color: string; turn: number }
type Box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string, turn?: number) => void

const ink = '#263b37'
const cream = '#e5c697'
const copper = '#c16942'
const brass = '#f6ae57'
const teal = '#477f76'
const light = '#b7ead5'

export function batch(parent: T.Object3D) {
  const shapes: Record<string, Stamp[]> = { box: [], round: [], glow: [] }
  const add = (type: string): Box => (x, y, z, w, h, d, color, turn = 0) =>
    shapes[type]?.push({ x, y, z, w, h, d, color, turn })
  return {
    box: add('box'), round: add('round'), glow: add('glow'),
    flush() {
      const dummy = new T.Object3D()
      const color = new T.Color()
      for (const [type, stamps] of Object.entries(shapes)) {
        if (!stamps.length) continue
        const mesh = new T.InstancedMesh(type === 'round' ? cylinder : cube, type === 'glow' ? flat : soft, stamps.length)
        stamps.forEach((p, i) => {
          dummy.position.set(p.x, p.y, p.z)
          dummy.scale.set(p.w, p.h, p.d)
          dummy.rotation.y = p.turn
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          mesh.setColorAt(i, color.set(p.color))
        })
        parent.add(mesh)
        stamps.length = 0
      }
    },
  }
}
type Batch = ReturnType<typeof batch>

function pine(b: Batch, x: number, z: number, h: number, tint: number) {
  b.box(x, .018, z, 1.8, .035, 1.5, '#718568')
  b.box(x, h / 2, z, .22, h, .22, '#795139')
  for (let layer = 0; layer < 4; layer++) {
    const w = (1.7 - layer * .36) * h / 2.8
    b.box(x, h * (.37 + layer * .19), z, w, h * .23, w, ['#426c55', '#577f54', '#74965e', '#98aa68'][(layer + tint) % 4] ?? teal, Math.PI / 4)
  }
}

function streetlamp(b: Batch, x: number, z: number) {
  b.box(x, .1, z, .53, .2, .53, ink)
  b.box(x, 1.4, z, .13, 2.7, .13, ink)
  b.box(x + .22, 2.68, z, .57, .12, .25, ink)
  b.glow(x + .4, 2.59, z, .19, .08, .19, '#ffe3a3')
}

function hangar(b: Batch, x: number, z: number, w: number, d: number, signal: boolean) {
  b.box(x + .33, .035, z + .29, w + .75, .065, d + .65, '#9e9072')
  b.box(x, .28, z, w, .56, d, ink)
  b.box(x, 1.7, z, w - .16, 2.65, d - .16, cream)
  b.box(x, 3.12, z, w + .14, .25, d + .14, signal ? copper : teal)
  b.box(x, 3.32, z, w - .37, .18, d - .34, signal ? '#ed9d6a' : '#80a398')
  b.box(x, 1.1, z + d / 2, 1.56, 2.2, .14, ink)
  b.box(x, 1.08, z + d / 2 + .08, 1.29, 1.86, .1, '#4e7469')
  b.box(x, .09, z + d / 2 + .26, 1.85, .18, .48, copper)
  b.box(x, 2.44, z + d / 2 + .12, 1.76, .2, .24, brass)
  for (const side of [-1, 1]) {
    for (let i = .96; i < w / 2 - .1; i += .62) {
      b.box(x + side * i, 1.75, z + d / 2, .48, .94, .13, ink)
      b.box(x + side * i, 1.79, z + d / 2 + .07, .32, .73, .05, teal)
      b.glow(x + side * i - .04, 2.065, z + d / 2 + .104, .17, .07, .025, light)
    }
  }
  for (let i = -d / 2 + .5; i < d / 2; i += .65) {
    b.box(x + w / 2 - .01, 1.85, z + i, .1, .97, .46, teal)
    b.box(x + w / 2 + .04, .52, z + i, .15, .16, .32, copper)
  }
  for (const offset of [-1.2, 1.2]) {
    b.box(x + offset, 3.49, z - .65, .78, .21, 1.24, ink)
    for (let i = -.42; i <= .43; i += .18) b.box(x + offset, 3.615, z - .65 + i, .68, .05, .09, teal)
  }
}

function signalTower(b: Batch, x: number, z: number) {
  for (const dx of [-.8, .8]) {
    for (const dz of [-.65, .65]) {
      b.box(x + dx, 4.43, z + dz, .15, 2.35, .15, ink)
      b.box(x + dx, 5.62, z + dz, .23, .15, .23, brass)
    }
  }
  b.box(x, 5.8, z, 2.5, .25, 1.95, copper)
  b.box(x, 6.24, z, 1.98, .72, 1.51, teal)
  b.glow(x, 6.3, z + .77, 1.64, .22, .05, '#ffca77')
  b.box(x, 6.71, z, 2.25, .22, 1.74, cream)
  b.box(x + .55, 7.2, z, .09, .94, .09, ink)
  b.glow(x + .55, 7.69, z, .16, .14, .16, brass)
  b.box(x - .48, 6.95, z - .29, .7, .32, .56, '#a57657')
}

export function drawIsland(parent: T.Object3D, seed: number) {
  const b = batch(parent)
  const yard = ['#b6a182', '#bba88b', '#c2ad8e', '#c9b599', '#c6b092']
  const greens = ['#7b895e', '#839568', '#8e9a6c', '#899366', '#6f835b']
  const stone = ['#8f8c76', '#99917c', '#a09a84', '#a9a18c', '#b2a68d']
  b.box(0, -1.53, 0, 160, .08, 160, '#508c88')
  for (let z = -13; z <= 13; z++) {
    for (let x = -16; x <= 16; x++) {
      const type = terrain(seed, x, z)
      const n = grain(seed, x, z)
      if (type === 'sea') {
        if (n > .71) b.box(x, -1.485, z, .22 + n * .58, .016, .035, '#a3bbb0')
        continue
      }
      const i = Math.floor(n * 5)
      if (type === 'rock') {
        const top = -.77 + grain(seed, x, z, 2) * .84
        b.box(x, (top - 1.5) / 2, z, 1, top + 1.5, 1, stone[i] ?? cream)
        if (x < 0 && z < -4 && n > .56) b.box(x, top + n * .34, z, .96, n * .68, .96, greens[i] ?? cream)
      } else {
        const paved = type === 'yard'
        b.box(x, -.81, z, paved ? .993 : 1, 1.62, paved ? .993 : 1, (paved ? yard : greens)[i] ?? cream)
        if (!paved && n > .86) pine(b, x + .14, z - .16, 1.5 + grain(seed, x, z, 3) * 1.65, i)
        if (!paved && n < .34) {
          b.box(x + .24, .13, z - .28, .18, .26, .15, '#647f52')
          b.box(x + .24, .27, z - .28, .13, .07, .12, n < .14 ? '#d1a260' : '#aabc78')
        }
      }
      if (inPlot({ x, z })) {
        const edge = x === plot.minX || x === plot.maxX || z === plot.minZ || z === plot.maxZ
        b.box(x, .017, z, .972, .037, .972, edge ? '#536761' : '#5e7168')
        b.box(x - .39, .043, z + .39, .13, .012, .027, '#95a794')
        b.box(x - .455, .043, z + .33, .025, .012, .13, '#95a794')
        if (z === 3) {
          b.box(x, .043, z, .92, .012, .061, '#a3865d')
          b.box(x, .045, z, .08, .015, .14, '#ceab71')
        }
      }
    }
  }
  for (const site of landmarks) hangar(b, site.x, site.z, site.width, site.depth, site === landmarks[0])
  signalTower(b, -1, -4.35)
  for (const x of [4.65, 8.7]) {
    b.round(x, 3.67, -5.42, .55, 1.02, .55, copper)
    b.round(x, 4.19, -5.42, .73, .16, .73, ink)
    b.round(x, 4.34, -5.42, .55, .19, .55, cream)
  }
  for (const [x, z] of [[-10, 2], [-5.5, 2.7], [-2.1, 6.25], [2, -1.7], [9.8, 5], [10, -1], [-3.5, -6]] as const) streetlamp(b, x, z)
  for (const [x, z] of [[-10, 6], [-9, 7], [10.5, 6.4], [10.7, 7.8], [-5.9, -6.9], [3, -7.4]] as const) pine(b, x, z, 2.4, 0)

  for (const { x, z } of [source, beacon]) {
    b.box(x, .14, z, 1, .28, 1, ink)
    b.box(x, .33, z, .78, .11, .78, brass)
    b.box(x, .63, z, .62, .53, .58, teal)
  }
  b.box(beacon.x, 1.03, beacon.z, .34, .4, .34, ink)
  b.box(beacon.x, 1.96, beacon.z, .19, 1.8, .19, copper)
  b.box(beacon.x, 2.55, beacon.z, .54, .19, .54, ink)
  b.box(beacon.x, 3.05, beacon.z, .65, .15, .65, copper)

  b.box(wreck.x, .1, wreck.z, .96, .195, .96, '#343b32')
  b.box(wreck.x, .22, wreck.z, .76, .16, .75, '#685641', .2)
  for (let i = -2; i <= 2; i++) b.box(wreck.x + .15 * i, .33, wreck.z, .06, .07, .63, i % 2 ? copper : ink, .2)

  for (let z = 8; z <= 12; z++) {
    for (let i = 0; i < 4; i++) b.box(-4.45 + i * .33, -.62, z, .3, .18, 1.005, i % 2 ? '#a47b58' : '#b58e62')
    if (z % 2 === 0) {
      for (const x of [-4.62, -3.25]) b.box(x, -.92, z, .17, 1.12, .17, '#503e33')
    }
  }
  for (const [x, z] of [[-7, 6.55], [6, -6.96], [-7.55, -4.65], [3.3, 6.5]] as const) {
    b.box(x, .15, z, 1.76, .3, .69, '#866744')
    b.box(x, .33, z, 1.59, .11, .59, '#667c56')
    for (let i = -3; i <= 3; i++) {
      const h = .14 + grain(seed, i + 20, z | 0, 3) * .35
      b.box(x + i * .2, .36 + h / 2, z + .13 * Math.sin(i), .12, h, .14, i % 2 ? '#77965d' : '#91a865')
      if (i % 2 === 0) b.box(x + i * .2, .39 + h, z + .13 * Math.sin(i), .11, .09, .11, '#d39669')
    }
  }
  b.box(dock.x, .04, dock.z, 1.25, .08, 1.25, ink)
  b.box(dock.x, .09, dock.z, .94, .045, .94, teal)
  b.box(depot.x, .18, depot.z, .98, .36, .98, ink)
  for (let i = 0; i < 4; i++) b.box(depot.x + i * .15 - .22, .43 + i * .06, depot.z, .2, .2, .49, i % 2 ? brass : copper, i * .4)
  for (let i = 0; i < 6; i++) b.box(-4.01, .022, 2.6 + i * .35, .11, .045, .19, '#86906b')

  for (let index = 0; index < 29; index++) {
    const x = -31 + grain(seed, index, 61) * 57
    const z = -23 - grain(seed, index, 62) * 16
    const h = 1.5 + grain(seed, index, 63) * 7.5
    b.box(x, h / 2 - 1.65, z, 3 + h * .54, h, 4 + h * .49, index % 3 ? '#66918a' : '#749c90')
  }
  b.flush()
}

export function blockModel(parent: T.Object3D, part: Part, powered: boolean) {
  const b = batch(parent)
  if (part === 'deck') {
    b.box(0, .11, 0, .89, .19, .89, ink)
    b.box(0, .22, 0, .83, .08, .83, teal)
    for (const dx of [-.28, .28]) {
      for (const dz of [-.28, .28]) b.box(dx, .27, dz, .17, .03, .17, cream)
    }
    for (const axis of [0, Math.PI / 2]) b.glow(0, .27, 0, .11, .043, .82, powered ? light : copper, axis)
  } else if (part === 'relay') {
    b.box(0, .17, 0, .92, .32, .68, ink)
    b.box(0, .42, 0, .66, .24, .57, teal)
    b.box(0, .57, 0, .52, .09, .46, cream)
    b.glow(0, .63, 0, .89, .065, .12, powered ? light : brass)
  } else if (part === 'lamp') {
    b.box(0, .11, 0, .69, .2, .69, ink)
    b.box(0, .35, 0, .21, .49, .22, copper)
    b.glow(0, .66, 0, .38, .33, .38, powered ? '#ffe3a3' : '#77877d')
    b.box(0, .86, 0, .55, .1, .55, teal)
  } else {
    b.box(0, .11, 0, .98, .22, .82, ink)
    b.box(0, .56, 0, .94, .74, .44, cream)
    b.box(0, .91, 0, .98, .21, .58, copper)
    for (const dx of [-.31, -.1, .1, .31]) b.box(dx, .58, .235, .08, .31, .04, ink)
  }
  b.flush()
}

export function crateModel(parent: T.Object3D) {
  const b = batch(parent)
  b.box(0, .22, 0, .62, .44, .55, copper)
  b.box(0, .46, 0, .64, .11, .57, brass)
  for (const x of [-.2, .2]) b.box(x, .27, .01, .092, .53, .59, ink)
  b.glow(0, .34, .3, .13, .11, .025, light)
  b.flush()
}

export function engineer() {
  const root = new T.Group()
  const body = batch(root)
  body.box(0, .71, 0, .48, .55, .36, '#e39453')
  body.box(0, .69, -.19, .35, .38, .15, '#385e56')
  body.box(0, .93, .11, .49, .14, .26, cream)
  body.box(0, 1.11, 0, .42, .27, .42, '#d9ae82')
  body.box(0, 1.32, 0, .54, .18, .53, brass)
  body.box(0, 1.23, .14, .61, .08, .41, '#e7a54e')
  body.box(0, 1.134, .218, .33, .105, .032, ink)
  body.glow(-.065, 1.15, .244, .09, .043, .02, light)
  body.box(-.32, .74, 0, .13, .33, .16, teal)
  body.box(.32, .74, 0, .13, .33, .16, teal)
  body.flush()
  const legs = [-.13, .13].map(x => {
    const leg = new T.Group()
    leg.position.set(x, .49, 0)
    const b = batch(leg)
    b.box(0, -.15, 0, .19, .35, .24, ink)
    b.box(0, -.4, .043, .2, .15, .31, '#193330')
    b.flush()
    root.add(leg)
    return leg
  })
  return { root, legs }
}

export function roverModel() {
  const root = new T.Group()
  const b = batch(root)
  b.box(0, .32, 0, .67, .29, .68, '#dca460')
  b.box(0, .5, -.02, .45, .17, .42, cream)
  b.box(0, .44, .34, .42, .21, .09, ink)
  b.glow(0, .46, .396, .27, .076, .036, light)
  for (const x of [-.32, .32]) b.box(x, .14, 0, .18, .25, .65, ink)
  b.flush()
  return root
}

export const crateLocations = salvage

export function ferryModel() {
  const ferry = new T.Group()
  const b = batch(ferry)
  b.box(0, .05, 0, 1.45, .36, 3.2, '#365b55')
  b.box(0, .09, -1.4, .88, .29, 1.16, '#365b55', Math.PI / 4)
  b.box(0, .27, 0, 1.34, .12, 3.02, '#dda875')
  for (const x of [-.59, .59]) b.box(x, .43, .12, .13, .31, 2.74, '#b56a49')
  b.box(0, .65, -.48, .98, .71, .97, '#dbc19d')
  b.box(0, .95, -.48, 1.13, .17, 1.12, '#537e72')
  b.box(0, .71, -.99, .72, .24, .09, '#30665e')
  b.box(.23, 1.16, -.26, .14, .48, .16, '#34463d')
  b.glow(.23, 1.42, -.26, .15, .12, .18, '#ffd37b')
  b.box(0, .41, .71, .64, .17, .31, '#a27153')
  b.flush()
  ferry.position.set(-2.15, -1.31, 11.45)
  return ferry
}
