import { machineHeight, machineWidth } from './network-art.ts'
import * as T from 'three'
import { B, faces, isOpen } from '../../../../packages/sim/voxel/blocks.ts'
import { height, size, type Terrain } from '../../../../packages/sim/voxel/terrain.ts'
import { atlasHeight, atlasWidth, tileFor } from './atlas.ts'

const corners = [
  [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],
  [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],
  [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], [[1,0,0],[0,0,0],[0,1,0],[1,1,0]],
] as const
const faceLight = [.92,.87,1,.69,.86,.95] as const
const uv = [[0,0],[1,0],[1,1],[0,1]] as const
const width = size + 2
const layer = width * width
const offsets = [1, -1, layer, -layer, width, -width]
const makeBuffers = () => ({ p: [] as number[], n: [] as number[], u: [] as number[], c: [] as number[], i: [] as number[] })
type Buffers = ReturnType<typeof makeBuffers>
const isMachineSkin=(b:B)=>b>=B.Client&&b<=B.Backup
const occludes = (block: B) => !isOpen(block)
function finalize(a: Buffers) {
  if (!a.i.length) return undefined
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(a.p, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(a.n, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(a.u, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(a.c, 3))
  geo.setIndex(a.i)
  geo.computeBoundingSphere()
  return geo
}

export function meshChunk(terrain: Terrain, cx: number, cz: number, ao: boolean) {
  const solid = makeBuffers(), water = makeBuffers(), glow = makeBuffers()
  const volume = new Uint8Array(layer * (height + 2))
  const sky = new Uint8Array(layer)
  const torches: [number,number,number][] = []
  const west = cx * size, north = cz * size
  for (let z = -1; z <= size; z++) for (let x = -1; x <= size; x++) {
    const ix = (z + 1) * width + x + 1
    const chunkX = cx + (x < 0 ? -1 : x >= size ? 1 : 0)
    const chunkZ = cz + (z < 0 ? -1 : z >= size ? 1 : 0)
    const data = terrain.chunk(chunkX, chunkZ), edits = terrain.chunkEdits(chunkX, chunkZ)
    const column = ((z + size) % size) * size + (x + size) % size
    for (let y = height - 1; y >= 0; y--) {
      const at = y * size * size + column
      const block = edits?.get(at) ?? data[at] as B
      if (!sky[ix] && occludes(block)) sky[ix] = y + 1
      volume[ix + (y + 1) * layer] = block
    }
  }
  for (let y = 0; y < height; y++) for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const column = (z + 1) * width + x + 1
    const at = (y + 1) * layer + column
    const block = volume[at] as B
    if (block === B.Air || block===B.DataCable) continue
    if (block === B.Torch || block === B.Crystal) torches.push([x + west, y, z + north])
    const buffers = block === B.Water ? water : block === B.Crystal || block === B.Torch ? glow : solid
    for (let side = 0; side < faces.length; side++) {
      const face = faces[side]!, near = at + offsets[side]!, other = volume[near] as B
      if (side === 3 && y === 0 || block === other && !isMachineSkin(block) || block === B.Water && other !== B.Air || occludes(other)&&!isMachineSkin(other)) continue
      const id = tileFor(block, side), tileX = id % atlasWidth, tileY = Math.floor(id / atlasWidth)
      const start = buffers.p.length / 3
      for (const [j, v] of corners[side]!.entries()) {
        const [a, b, c] = v, [u, w] = uv[j]!
        const ground = sky[column] ?? 0
        const shadeDepth = Math.max(.22, 1 - Math.max(0, ground - y - 3) * .105)
        let contact = 1
        if (ao) {
          const edges = face.x ? [(b * 2 - 1) * layer,(c * 2 - 1) * width]
            : face.y ? [a * 2 - 1, (c * 2 - 1) * width] : [a * 2 - 1, (b * 2 - 1) * layer]
          const first = edges[0]!, second = edges[1]!
          const s1 = Number(occludes(volume[near + first] ?? B.Air))
          const s2 = Number(occludes(volume[near + second] ?? B.Air))
          const diag = Number(occludes(volume[near + first + second] ?? B.Air))
          contact -= (s1 && s2 ? 3 : s1 + s2 + diag) * .115
        }
        const shade = block === B.Crystal || block === B.Torch ? faceLight[side]! : (shadeDepth * .78 + .22) * faceLight[side]! * contact
        let bx = a as number, by = b as number, bz = c as number
        if (block === B.Water && by) by = .86
        if (block === B.Cable) by *= .15
        if (block === B.Conveyor) by *= .28
        if (block === B.CampKit) by *= .32
        if (block === B.BerryBush) { bx=.16+bx*.68; bz=.16+bz*.68; by*=.86 }
        if(isMachineSkin(block)) {
          const w=machineWidth(block)
          bx=.5+(bx-.5)*w;bz=.5+(bz-.5)*w;by*=machineHeight(block)
        }
        if (block === B.Torch) { bx = .42 + a * .16; bz = .42 + c * .16; by *= .72 }
        buffers.p.push(x + bx,y + by,z + bz)
        buffers.n.push(face.x,face.y,face.z)
        buffers.u.push((tileX + .015 + .97 * u) / atlasWidth, 1 - (tileY + .985 - .97 * w) / atlasHeight)
        buffers.c.push(shade,shade * (shadeDepth < .66 && buffers === solid ? .98 : 1),shade)
      }
      buffers.i.push(start,start+1,start+2,start,start+2,start+3)
    }
  }
  return { geometries: [finalize(solid), finalize(water), finalize(glow)], torches }
}
