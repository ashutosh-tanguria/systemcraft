import { casingTile, machineTexture } from './network-art.ts'
import { B } from '../../../../packages/sim/voxel/blocks.ts'
import { isTool, spriteBlock, type Item } from '../../../../packages/sim/voxel/items.ts'
import { grain } from '../../../../packages/sim/world.ts'

const pixels = 16
export const atlasWidth = 8
export const atlasHeight = 7
const grassEdge = 40, endGrain = 41, adventureTile = 52
export const tileFor = (id: B, side: number) => id >= B.Extractor ? adventureTile + id - B.Extractor : id === B.Grass && side !== 2 ? side === 3 ? B.Dirt : grassEdge
  : (id === B.Log || id === B.Pine) && (side === 2 || side === 3) ? endGrain : id >= B.Client && id <= B.Backup && side<4 ? casingTile+id-B.Client : id
type Palette = readonly [string, string, string, string]
const colors: Palette[] = [
  ['#181f2a','#3a5271','#304459','#202938'], ['#699850','#89ae56','#46783e','#365d3a'],
  ['#79553d','#986846','#684632','#4d382f'], ['#7c8385','#a0a3a0','#606970','#525b64'],
  ['#d9af70','#ecd49c','#bf965a','#a47849'], ['#a9a89a','#c1bfa7','#818785','#6e726c'],
  ['#765039','#aa794e','#533f31','#402f2e'], ['#513d33','#8d6245','#44322e','#382e31'],
  ['#3b7551','#589054','#296048','#244839'], ['#2a604d','#3d7d58','#1f5148','#1e4039'],
  ['#367d9e','#74b9c9','#2b6e8f','#589caf'], ['#7c8385','#848b8d','#606970','#262f37'],
  ['#7c8385','#a0a3a0','#606970','#403b37'], ['#7c8385','#a0a3a0','#606970','#5b5049'],
  ['#253f60','#537d9b','#355772','#182f4a'], ['#b78754','#d6aa71','#9e6944','#714733'],
  ['#4e6d73','#9aa798','#354c57','#263642'], ['#78b5b8','#d0eee0','#518089','#315b6a'],
  ['#72514d','#eea073','#a36755','#3e4049'], ['#a76a4f','#dfaa6d','#724d45','#302e3c'],
  ['#eed287','#fff4b7','#d99451','#91634b'], ['#37676d','#81a6a0','#34535e','#283d49'],
  ['#496372','#8a9d98','#394757','#283644'], ['#88765b','#c0a77b','#655843','#302d34'],
  ['#315962','#5a9d97','#253f4d','#1a2c3a'], ['#e79745','#fff1a0','#b4693a','#754533'],
  ['#9c5e4b','#b97857','#784e45','#5f3e3e'], ['#4b4f5a','#686772','#373d47','#282d35'],
  ['#79553d','#986846','#684632','#4d382f'], ['#b48758','#d3ae77','#957048','#795739'],
]

export function createAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = atlasWidth * pixels
  canvas.height = atlasHeight * pixels
  const g = canvas.getContext('2d')!
  const px = (x: number, y: number, value: string, w = 1, h = 1) => { g.fillStyle = value; g.fillRect(x, y, w, h) }
  for(let i=0;i<adventureTile+5;i++) {
    const legacy=i===grassEdge?28:i===endGrain?29:i
    const c=colors[legacy]
    g.save()
    g.translate(i % atlasWidth * pixels, Math.floor(i / atlasWidth) * pixels)
    g.beginPath(); g.rect(0, 0, pixels, pixels); g.clip()
    if (i >= adventureTile) { adventureTexture(i-adventureTile+B.Extractor,px); g.restore(); continue }
    if(!c||i>=B.DataCable&&i<=B.ContractBoard) {machineTexture(i,px);g.restore();continue}
    px(0, 0, c[0], 16, 16)
    for (let z = 0; z < pixels; z++) for (let x = 0; x < pixels; x++) {
      const a = grain(legacy + 501, x, z), patch = grain(legacy + 714, Math.floor((x + z % 3) / 3), Math.floor(z / 2))
      if (a > .87 || patch > .85) px(x, z, c[1])
      if (a < .15 || patch < .11) px(x, z, c[2])
      if (a < .042) px(x, z, c[3])
    }
    if (i === grassEdge) for (let x = 0; x < pixels; x++) {
      const n = 2 + Math.floor(grain(86, x, 1) * 4)
      px(x, 0, colors[B.Grass]![3], 1, n + 1)
      px(x, 0, colors[B.Grass]![x % 4 === 0 ? 1 : 0], 1, n)
    }
    if (i === B.Stone || i === B.Bedrock || i === B.Gravel || i >= B.Coal && i <= B.Iron) {
      for (const [x, z] of [[1, 4], [8, 1], [9, 10], [2, 12], [13, 6]] as const) {
        px(x, z, c[2], 2, 1); px(x + 2, z + 1, c[2], 2, 1); px(x + 1, z + 1, c[1], 1, 1)
      }
    }
    if (i >= B.Coal && i <= B.Crystal) {
      const ore = [['#252731','#555663'], ['#9e593d','#ed9c5e'], ['#869194','#d0bfac'], ['#3bafaa','#c5faaf']][i - B.Coal]!
      for (const [x, z] of [[3, 2], [11, 5], [6, 7], [2, 11], [11, 13]] as const) {
        px(x, z, ore[0]!, 3, 2); px(x + 1, z + 1, ore[0]!, 3, 2); px(x + 1, z, ore[1]!, 2, 1)
        if (i === B.Crystal) { px(x + 1, z + 1, '#fcffc3', 1, 1); px(x, z - 1, '#68bfab', 1, 3) }
      }
    }
    if (i === B.Log || i === B.Pine) for (let x = 0; x < 16; x += 3) {
      const k = Math.floor(grain(14, i, x) * 6)
      px(x, k, c[3], 1, 9); px(x + 1, k + 3, c[1], 1, 11); px(x + 2, 0, c[2], 1, 5)
    }
    if (i === endGrain) {
      for (const n of [2, 5, 7]) {
        g.strokeStyle = c[3]; g.strokeRect(n + .5, n + .5, 15 - n * 2, 15 - n * 2)
      }
    }
    if (i === B.Leaves || i === B.Needles) {
      for (let z = 0; z < 16; z += 2) for (let x = 0; x < 16; x += 2) {
        const v = grain(i + 50, x, z)
        if (v > .76) g.clearRect(x, z, 1 + Number(v > .93), 1 + Number(v > .93))
        else if (v < .19) { px(x, z, c[2], 2, 2); px(x, z, c[1]) }
      }
    }
    if (i === B.Water) for (const [x, y, w] of [[1, 4, 5], [11, 9, 3], [4, 13, 7], [10, 2, 3]] as const) {
      px(x, y, c[1], w, 1); px(x + 1, y + 1, c[3], w + 1, 1)
    }
    if (i === B.Planks || i === B.Brick) for (let y = 3; y < 16; y += 4) {
      const x = (y * 5) % 13
      px(0, y, c[3], 16, 1); px(0, y + 1, c[1], 16, 1)
      px(x, y - 3, c[3], 1, 3); px(x + 1, y - 3, c[2], 1, 3)
    }
    if (i === B.Glass) {
      g.clearRect(0, 0, 16, 16)
      px(0, 0, c[2], 16, 1); px(0, 15, c[3], 16, 1); px(0, 0, c[3], 1, 16); px(15, 0, c[2], 1, 16)
      for (let x = 2; x < 6; x++) px(x, 10 - x, c[1])
      for (let x = 10; x < 14; x++) px(x, 23 - x, c[0])
    }
    if (i === B.Alloy || i >= B.Cable && i <= B.Terminal) {
      px(0, 0, c[1], 16); px(0, 15, c[3], 16); px(0, 0, c[2], 1, 16); px(15, 0, c[3], 1, 16)
      for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]] as const) {
        px(x, y, c[3], 2, 2); px(x, y, c[1])
      }
      if (i === B.Cable) { px(1, 5, '#362e36', 14, 6); px(0, 6, c[1], 16, 2); px(0, 9, '#57a4a5', 16, 1) }
      if (i === B.Generator || i === B.Processor) {
        px(4, 4, '#292e39', 8, 7)
        for (let y = 5; y < 10; y += 2) px(5, y, c[2], 6)
        px(5, 12, '#e8a36c', 5, 1)
      }
      if (i === B.Charger || i === B.Terminal) { px(3, 4, '#203a43', 10, 7); px(5, 6, '#74cdad', 6, 1); px(5, 8, '#55a9a0', 4, 1) }
      if (i === B.Lamp) { px(3, 3, c[3], 10, 10); px(4, 4, c[1], 8, 8); px(7, 4, c[2], 2, 8); px(4, 7, c[2], 8, 2) }
      if (i === B.Crate) { px(1, 7, c[3], 14, 3); px(6, 6, '#caa467', 4, 4); px(7, 7, c[3], 2, 2) }
    }
    if (i === B.Torch) {
      g.clearRect(0, 0, 16, 16)
      px(6, 7, '#784630', 4, 9); px(6, 7, '#c2844e', 1, 9)
      px(5, 2, '#d77532', 6, 6); px(6, 1, '#f3ad43', 4, 7); px(7, 0, '#ffda66', 2, 6); px(7, 3, '#fff2ae', 2, 4)
    }
    g.restore()
  }
  return canvas
}

function adventureTexture(id: B, px: (x:number,y:number,color:string,w?:number,h?:number)=>void) {
  if (id === B.BerryBush) {
    for (const [x,y,w,h] of [[2,6,12,9],[4,3,8,12],[5,1,6,5],[1,8,3,5],[12,7,3,5]] as const) px(x,y,'#48774d',w,h)
    for (const [x,y] of [[4,5],[10,3],[7,9],[11,11],[3,12]] as const) { px(x,y,'#bb695d',2,2); px(x,y,'#e39a83') }
    px(6,13,'#9d7756',3,3)
    return
  }
  px(0,0,'#394b4c',16,16); px(1,1,'#8a7963',14,14); px(2,2,'#293c40',12,12)
  for (const [x,y] of [[1,1],[13,1],[1,13],[13,13]] as const) px(x,y,'#dcab74',2,2)
  if (id === B.CampKit) {
    px(2,3,'#ae744e',12,10); px(3,3,'#d6c5a7',5,10); px(8,4,'#ca9070',5,8); px(9,5,'#735a4c',1,6)
  } else if (id === B.Conveyor) {
    for (let y=3;y<14;y+=3) { px(3,y,'#657579',10); px(3,y+1,'#46565b',10) }
    px(2,3,'#d59b62',1,10); px(13,3,'#d59b62',1,10)
  } else if (id === B.Extractor) {
    for (let i=0;i<4;i++) { px(4+i,4+i,'#d4a263',8-i*2,2); px(4+i,11-i,'#8b6350',8-i*2) }
    px(7,7,'#e2c69a',2,2)
  } else {
    px(3,3,'#587b70',10,8); px(4,4,'#203a37',8,6); px(5,5,'#b1e3a9',4); px(5,7,'#83b48d',6); px(6,12,'#dcab74',4,1)
  }
}

export function icons(atlas: HTMLCanvasElement) {
  const cache = new Map<Item, string>()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 24
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = false
  return (item: Item) => {
    const existing = cache.get(item)
    if (existing) return existing
    g.clearRect(0, 0, 24, 24)
    if (isTool(item)) {
      for (let i = 0; i < 13; i++) {
        g.fillStyle = '#563d32'; g.fillRect(17 - i, 5 + i, 4, 4)
        g.fillStyle = '#b2844d'; g.fillRect(17 - i, 5 + i, 2, 2)
      }
      const color = item === 'ironPick' ? '#d5d8c3' : '#93aaa2'
      for (let i = 0; i < 11; i++) {
        if (item === 'axe' && i > 6) break
        g.fillStyle = '#314551'; g.fillRect(9 + i, 2 + Math.floor(i / 2), 4, 5)
        g.fillStyle = color; g.fillRect(9 + i, 2 + Math.floor(i / 2), 3, 2)
      }
      if (item === 'axe') { g.fillStyle = color; g.fillRect(7, 3, 7, 7) }
    } else {
      const id = spriteBlock(item)
      const tile = tileFor(id,2), sx = (tile % atlasWidth) * pixels, sy = Math.floor(tile / atlasWidth) * pixels
      if (typeof item === 'string') {
        g.save()
        g.beginPath(); g.moveTo(3, 13); g.lineTo(7, 5); g.lineTo(17, 4); g.lineTo(22, 10); g.lineTo(19, 19); g.lineTo(11, 22); g.lineTo(4, 18); g.closePath(); g.clip()
        g.drawImage(atlas, sx + 2, sy + 2, 8, 8, 2, 2, 21, 21); g.restore()
      } else g.drawImage(atlas, sx, sy, pixels, pixels, 2, 2, 20, 20)
    }
    const url = canvas.toDataURL()
    cache.set(item, url)
    return url
  }
}
