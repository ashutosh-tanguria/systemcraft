import { beacon, cellKey, circuit, dock, inPlot, landmarks, salvage, source, terrain, wreck, type Point } from '../../../packages/sim/world.ts'
import type { Frame, View } from './view.ts'

export function makeMap(parent: HTMLElement): View {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-label', '2D map of Copperwake harbor')
  parent.replaceChildren(canvas)
  const context = canvas.getContext('2d')
  let size = 1
  let left = 0
  let top = 0
  let previous: Frame | undefined
  let previousX = NaN
  let previousZ = NaN
  let previousStep = -1
  const palette = { yard: '#a99b7f', grass: '#71865f', rock: '#717d70', sea: '#2e5d59' }
  const tiles = { deck: '#8bc4b1', relay: '#dc9d5d', lamp: '#f4db97', wall: '#dbc0a0' }
  return {
    render(f) {
      if (!context) return
      const w = parent.clientWidth
      const h = parent.clientHeight
      if (!w || !h) return
      if (w === canvas.width && h === canvas.height && previous?.revision === f.revision
        && previous?.target.x === f.target.x && previous.target.z === f.target.z
        && previous.rotation === f.rotation && previous.part === f.part && previous.menu === f.menu
        && previousX === f.world.avatar.x && previousZ === f.world.avatar.z
        && previousStep === (f.rover?.index ?? -1)) return
      canvas.width = w
      canvas.height = h
      previous = f
      previousX = f.world.avatar.x
      previousZ = f.world.avatar.z
      previousStep = f.rover?.index ?? -1
      size = Math.max(7, Math.min(w / (f.menu && w > h ? 48 : 31), h / 25))
      left = w * (f.menu && w > h ? .7 : .5)
      top = h * (f.menu && w <= h ? .39 : .52)
      const px = (x: number) => left + x * size
      const py = (z: number) => top + z * size
      function tile(p: Point, color: string, scale = 1) {
        if (!context) return
        context.fillStyle = color
        context.fillRect(px(p.x) - size * scale / 2, py(p.z) - size * scale / 2, size * scale, size * scale)
      }
      context.fillStyle = palette.sea
      context.fillRect(0, 0, w, h)
      for (let z = -13; z <= 13; z++) {
        for (let x = -16; x <= 16; x++) {
          const p = { x, z }
          const type = terrain(f.world.seed, x, z)
          if (type !== 'sea') tile(p, palette[type], 1.01)
          if (inPlot(p)) {
            tile(p, '#435d54', .95)
            if (z === 3) context.fillStyle = '#a88d61'
            else context.fillStyle = '#91a18c'
            context.fillRect(px(x) - size * .33, py(z) + size * .32, size * .17, 1)
          }
        }
      }
      for (const site of landmarks) {
        context.fillStyle = '#263d36'
        context.fillRect(px(site.x - site.width / 2), py(site.z - site.depth / 2), site.width * size, site.depth * size)
        context.fillStyle = '#f4daba'
        context.font = `bold ${Math.max(9, size * .45)}px system-ui`
        context.textAlign = 'center'
        context.fillText(site.name, px(site.x), py(site.z) + 4, site.width * size - 3)
      }
      const power = circuit(f.world)
      for (const part of f.world.buildings) {
        tile(part, tiles[part.part], .72)
        if (part.part === 'relay') {
          context.fillStyle = '#364a40'
          const horizontal = part.turn % 2 === 0
          const x = horizontal ? .3 : .08
          const z = horizontal ? .08 : .3
          context.fillRect(px(part.x) - size * x, py(part.z) - size * z, 2 * size * x, 2 * size * z)
        }
        if (power.powered.has(cellKey(part))) tile(part, '#e9f5c8', .19)
      }
      tile(wreck, '#846048', .78)
      tile(wreck, '#3e4b43', .44)
      tile(dock, '#a7c5b1', .83)
      tile(f.rover?.position ?? dock, '#ed9b53', .48)
      tile(source, '#a7dfb8', .88)
      tile(beacon, power.live ? '#ffcf79' : '#344e43', .88)
      salvage.forEach((p, index) => { if (!f.world.collected.includes(index)) tile(p, '#d38955', .66) })
      if (!f.menu && inPlot(f.target)) {
        context.strokeStyle = '#ffe2a2'
        context.lineWidth = 2
        context.strokeRect(px(f.target.x) - size * .44, py(f.target.z) - size * .44, size * .88, size * .88)
      }
      const p = f.world.avatar
      context.beginPath()
      context.arc(px(p.x), py(p.z), size * .25, 0, Math.PI * 2)
      context.fillStyle = '#ffe6b5'
      context.fill()
      context.strokeStyle = '#263b37'
      context.stroke()
    },
    pick(x, y) {
      const rect = canvas.getBoundingClientRect()
      return { x: Math.round((x - rect.left - left) / size), z: Math.round((y - rect.top - top) / size) }
    },
    dispose() { parent.replaceChildren() },
  }
}
