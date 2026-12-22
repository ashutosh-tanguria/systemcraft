import { storm } from '../../../../packages/sim/voxel/adventure.ts'
import { buildAdventureScene } from './adventure-scene.ts'
import { buildNetworkScene } from './network-scene.ts'
import { fixtures } from '../../../../packages/curriculum/missions.ts'
import { routeDocks, routePoint, type RouteMission } from '../../../../packages/sim/voxel/engineering.ts'
import * as T from 'three'
import { B, cell, center, parseCell, spread, type Cell } from '../../../../packages/sim/voxel/blocks.ts'
import type { Game } from '../../../../packages/sim/voxel/game.ts'
import { isTool, spriteBlock, type Item } from '../../../../packages/sim/voxel/items.ts'
import { eyeHeight, look, trace, type Hit } from '../../../../packages/sim/voxel/physics.ts'
import { chunkKey, chunkOf, size } from '../../../../packages/sim/voxel/terrain.ts'
import { grain } from '../../../../packages/sim/world.ts'
import { atlasHeight, atlasWidth, tileFor } from './atlas.ts'
import { meshChunk } from './mesh.ts'

export const presets = {
  low: { radius: 3, scale: .84, ao: true, shadows: false, effects: false },
  medium: { radius: 4, scale: 1, ao: true, shadows: false, effects: true },
  high: { radius: 5, scale: 1, ao: true, shadows: true, effects: true },
} as const
export type Graphics = keyof typeof presets
type Picture = {
  game: Game; now: number; menu: boolean; third: boolean; bob: number; hide: boolean; reduced: boolean
  graphics: Graphics; fov: number; hit: Hit | null; mining: number; scanner?: boolean; placement?:Cell
}
type Chunk = { group: T.Group; sources: Cell[] }
const color = (s: string) => new T.Color(s)
const lightDay = color('#fff0cc'), lightNight = color('#6286c7'), lightDusk = color('#ffbc7a')
const clearDay = color('#a1cdd4'), clearNight = color('#263b61'), clearDusk = color('#dfaa85')
const skyDay = color('#518eb6'), skyNight = color('#101742'), skyDusk = color('#657aab')
const bottomDay = color('#dceac5'), bottomNight = color('#65637a'), bottomDusk = color('#ffd0a2')
const skyVertex = 'varying vec3 vDir; void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const skyFragment = `
  uniform vec3 zenith; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sun; uniform float day;
  varying vec3 vDir;
  void main(){
    vec3 d=normalize(vDir);
    vec3 col=mix(horizon,zenith,pow(max(0.,d.y),.55));
    col=mix(col,ground,clamp(-d.y*3.0,0.,1.));
    float disc=length((d-sun)*vec3(1.,1.2,1.));
    col+=vec3(.30,.22,.12)*exp(-disc*5.)*clamp(day*2.,0.,1.);
    if(disc<.047) col=mix(col,vec3(1.,.91,.62),clamp(day*2.,0.,1.));
    if(length(d+sun)<.028) col=mix(col,vec3(.70,.84,1.),1.-day);
    vec3 p=floor(d*245.);
    float star=step(.9965,fract(sin(dot(p,vec3(17.17,57.07,113.1)))*43758.51));
    col+= vec3(.58,.71,.91)*star*(1.-day)*step(.09,d.y);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`

const box = new T.BoxGeometry()
const flightMatrix = new T.Object3D()
const clamp = (value: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, value))
const setPosition = (object: T.Object3D, p: Cell) => object.position.set(p.x,p.y,p.z)

function parts(parent: T.Group, specifications: [number,number,number,number,number,number,string,boolean?][]) {
  const skins = new Map<string, T.Material>()
  for (const [x,y,z,w,h,d,name,glowing] of specifications) {
    let material = skins.get(name)
    if (!material) {
      material = glowing ? new T.MeshBasicMaterial({ color: name }) : new T.MeshLambertMaterial({ color: name })
      skins.set(name, material)
    }
    const model = new T.Mesh(box, material)
    model.scale.set(w,h,d); model.position.set(x,y,z); parent.add(model)
  }
}

function axle() {
  const group = new T.Group()
  parts(group, [
    [0,.28,0,.85,.32,.71,'#35535a'],[0,.45,-.005,.65,.24,.58,'#bf8456'],
    [0,.63,.06,.61,.31,.48,'#496871'],[0,.66,.303,.53,.225,.045,'#20333e'],
    [-.137,.671,.335,.102,.076,.018,'#b9f2bd',true],[.137,.671,.335,.102,.076,.018,'#b9f2bd',true],
    [0,.598,.333,.17,.026,.016,'#80c5a9',true],[-.25,.85,-.13,.058,.19,.06,'#6a7e7d'],
    [-.25,.96,-.13,.09,.09,.09,'#f4af67',true],
    [0,.31,-.38,.52,.24,.13,'#844e47'],[0,.31,.374,.44,.08,.06,'#d5a66f'],
    [-.373,.17,0,.17,.28,.75,'#26323f'],[.373,.17,0,.17,.28,.75,'#26323f'],
  ])
  for (let i = -1; i <= 1; i++) for (const x of [-.46,.46])
    parts(group, [[x,.16,i*.22,.022,.17,.14,'#657074']])
  return group
}

function avatar() {
  const group = new T.Group()
  parts(group, [
    [0,1.57,0,.46,.42,.44,'#b88769'],[0,1.78,0,.51,.17,.53,'#dfab62'],
    [0,1.60,-.229,.41,.14,.04,'#344e5b'],
    [0,1.03,0,.53,.61,.35,'#407d79'],[0,1.05,.20,.39,.47,.15,'#845846'],
    [-.35,1.02,0,.17,.60,.19,'#bd986e'],[.35,1.02,0,.17,.60,.19,'#bd986e'],
    [-.145,.37,0,.22,.74,.27,'#3f5363'],[.145,.37,0,.22,.74,.27,'#3f5363'],
  ])
  return group
}

export function makeScene(parent: HTMLElement, source: HTMLCanvasElement, onLost: () => void) {
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.domElement.className = 'voxel-canvas'
  renderer.domElement.tabIndex = 0
  renderer.domElement.setAttribute('aria-label','SystemCraft 3D world')
  parent.append(renderer.domElement)
  renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); onLost() })

  const world = new T.Scene()
  const camera = new T.PerspectiveCamera(70,1,.06,205)
  const fog = new T.Fog('#b6ced0',20,68)
  world.fog = fog
  const heldScene = new T.Scene()
  const heldCamera = new T.PerspectiveCamera(55,1,.04,8)
  const held = new T.Group()
  heldScene.add(held)
  heldCamera.lookAt(0,0,-1)
  const arm = new T.Group()
  parts(arm, [[0,-.15,0,.22,.46,.22,'#4f7374'],[0,.095,0,.205,.23,.215,'#c19671'],[0,-.31,0,.23,.12,.23,'#ba9a64']])
  arm.rotation.set(.88,-.4,-.18)
  held.add(arm)
  const handTool = new T.Group()
  parts(handTool, [[0,.17,0,.07,.65,.07,'#ad7d53'],[0,.18,.035,.038,.59,.018,'#503930']])
  const head = new T.Group()
  parts(head, [[0,.47,0,.42,.10,.10,'#acc3b4'],[-.23,.40,0,.10,.09,.1,'#728b8c'],[.21,.43,0,.095,.08,.1,'#728b8c']])
  const axeHead = new T.Group()
  parts(axeHead, [[-.115,.43,0,.26,.23,.105,'#879d9e'],[-.24,.425,0,.085,.255,.11,'#c1c7b0']])
  handTool.add(head,axeHead)
  handTool.rotation.set(-.12,.5,-.72)
  handTool.position.set(-.08,.13,-.045)
  const itemView = new T.Mesh(new T.BoxGeometry(.34,.34,.34), new T.MeshLambertMaterial({ color: '#ffffff' }))
  itemView.position.set(-.105,.20,-.09)
  itemView.rotation.set(.32,.4,-.38)
  held.add(handTool,itemView)
  heldScene.add(new T.HemisphereLight('#f4efd8','#72727f',2.1))

  const sun = new T.DirectionalLight('#fff0cc',2.05)
  const air = new T.HemisphereLight('#d5eef7','#877d73',1.55)
  world.add(sun,sun.target,air)
  sun.shadow.mapSize.set(768,768)
  Object.assign(sun.shadow.camera,{ left:-24,right:24,top:24,bottom:-24,near:8,far:92 })
  sun.shadow.normalBias = .10
  sun.shadow.bias = -.0005
  sun.shadow.camera.updateProjectionMatrix()
  const lights = Array.from({ length: 3 }, () => new T.PointLight('#ffe0a0',0,9,1.6))
  const beltLight = new T.PointLight('#efca92',0,6,1.6)
  world.add(...lights,beltLight)

  const skyUniforms = {
    zenith: { value: skyDay.clone() }, horizon: { value: clearDay.clone() }, ground: { value: bottomDay.clone() },
    sun: { value: new T.Vector3() }, day: { value: 1 },
  }
  const skydome = new T.Mesh(new T.SphereGeometry(160,24,12),
    new T.ShaderMaterial({ uniforms: skyUniforms, vertexShader: skyVertex, fragmentShader: skyFragment, side: T.BackSide, depthWrite: false, fog: false }))
  skydome.frustumCulled = false
  skydome.renderOrder = -20
  world.add(skydome)

  const atlas = new T.CanvasTexture(source)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.magFilter = T.NearestFilter
  atlas.minFilter = T.NearestMipmapNearestFilter
  atlas.anisotropy = 2
  const ground = new T.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: .51 })
  const water = new T.MeshLambertMaterial({ map: atlas, vertexColors: true, transparent: true, opacity: .80, depthWrite: false, color: '#9adbec' })
  const glow = new T.MeshBasicMaterial({ map: atlas, vertexColors: true, alphaTest: .51 })
  const outline = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.009,1.009,1.009)),
    new T.LineBasicMaterial({ color: '#eef5df', transparent: true, opacity: .8 }))
  outline.renderOrder = 3
  world.add(outline)

  const cloudSkin = new T.MeshBasicMaterial({ color: '#f6eed6', fog: false })
  const cloudCount = 40
  const clouds = new T.InstancedMesh(box,cloudSkin,cloudCount)
  clouds.frustumCulled = false
  world.add(clouds)
  const network=buildNetworkScene(world)
  const drawAdventure=buildAdventureScene(world)
  const robot = axle(), model = avatar()
  world.add(robot,model)
  const courier = new T.Group()
  parts(courier,[
    [0,.12,0,.37,.23,.33,'#996b51'],[0,.24,.025,.27,.16,.23,'#66818a'],
    [0,.25,.153,.22,.09,.023,'#bcf4c5',true],[0,.42,-.065,.036,.16,.036,'#dfb07a'],
    [-.19,.08,0,.09,.14,.31,'#243741'],[.19,.08,0,.09,.14,.31,'#243741'],
  ])
  const table = new T.InstancedMesh(box,new T.MeshBasicMaterial({color:'#ffffff'}),26)
  table.frustumCulled = false
  const stamp = new T.Object3D()
  world.add(courier,table)
  const boards = (Object.entries(routeDocks) as [RouteMission,typeof routeDocks[RouteMission]][])
  let tableKey='', tableGame:Game|undefined, energized:Cell|undefined, energizedAt=0
  let tiles:number[]=[], width=4, goal=0, start=0

  function drawCourier(frame:Picture,p:Cell) {
    const site=!frame.menu&&boards.find(([,dock])=>spread(p,dock.origin)<13)
    table.visible=courier.visible=Boolean(site)
    if(!site) {
      if(renderer.domElement.dataset.courierTile!==undefined) delete renderer.domElement.dataset.courierTile
      return
    }
    const [id,{origin,anchor}]=site
    const completion=frame.game.save.engineering.completed[id]
    const cache=`${id}:${completion?.round??-1}`
    const elapsed=energized&&spread(anchor,energized)<.1?(frame.now-energizedAt)/1000:Infinity
    const route=completion?.route??[]
    const progress=frame.reduced||!Number.isFinite(elapsed)?Math.max(0,route.length-1):Math.max(0,Math.min(route.length-1,elapsed*3.4))
    if(tableKey!==cache||tableGame!==frame.game) {
      tableKey=cache;tableGame=frame.game
      const [w,h,begin,end,...costs]=fixtures(id,frame.game.save.seed,completion?.round??0)[0]!.input
      width=w!;start=begin!;goal=end!;tiles=costs
      const plate=(i:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,tint:string)=>{
        stamp.position.set(x,y,z);stamp.scale.set(sx,sy,sz);stamp.updateMatrix()
        table.setMatrixAt(i,stamp.matrix);table.setColorAt(i,color(tint))
      }
      plate(0,origin.x+(width-1)*.33,origin.y-.12,origin.z+(h!-1)*.33,width*.66+.12,.16,h!*.66+.12,'#364944')
      tiles.forEach((cost,i)=>{
        const q=routePoint(id,i,width)
        plate(i+1,q.x,q.y-.02,q.z,.59,cost?.1:.26,.59,
          i===goal?completion?'#f4bf73':'#b77355':i===start?'#a5c58f':route.includes(i)?'#89c49e':cost>1?'#98674e':cost?'#537a70':'#3a454a')
      })
      table.count=tiles.length+1
      table.instanceMatrix.needsUpdate=true
      if(table.instanceColor)table.instanceColor.needsUpdate=true
    }
    const index = Math.floor(progress), blend=progress-index
    const current=String(route[index]??start)
    if(renderer.domElement.dataset.courierTile!==current) renderer.domElement.dataset.courierTile=current
    const a=routePoint(id,route[index]??start,width), b=routePoint(id,route[index+1]??route[index]??start,width)
    courier.position.set(a.x+(b.x-a.x)*blend,a.y+.02,a.z+(b.z-a.z)*blend)
    courier.rotation.y=a.x!==b.x||a.z!==b.z?Math.atan2(b.x-a.x,b.z-a.z):0
  }

  function commission(point:Cell) {
    energized=point;energizedAt=performance.now()
  }
  const lightBoxes = new T.InstancedMesh(box, new T.MeshBasicMaterial({ color: '#ffdd88' }), 72)
  const life = new T.InstancedMesh(box, new T.MeshBasicMaterial({ color: '#ffffff' }), 420)
  lightBoxes.frustumCulled = life.frustumCulled = false
  world.add(lightBoxes,life)
  const dust: { p: Cell; v: Cell; start: number; tint: T.Color; scale: number }[] = []

  const items = new Map<B, T.MeshLambertMaterial>()
  const itemMaterial = (id: B) => {
    let material = items.get(id)
    if (material) return material
    const texture = atlas.clone()
    const tile = tileFor(id,4)
    texture.repeat.set(1 / atlasWidth, 1 / atlasHeight)
    texture.offset.set(tile % atlasWidth / atlasWidth, 1 - (Math.floor(tile / atlasWidth) + 1) / atlasHeight)
    texture.magFilter = texture.minFilter = T.NearestFilter
    texture.needsUpdate = true
    material = new T.MeshLambertMaterial({ map: texture, alphaTest: .51 })
    items.set(id,material)
    return material
  }
  const drops = Array.from({ length: 30 }, () => new T.Mesh(box))
  world.add(...drops)
  const chunks = new Map<string,Chunk>()
  const rebuild = new Set<string>()
  let active: Game | undefined
  let graphics: Graphics | undefined
  let frameWidth = 0, frameHeight = 0
  let step = 0
  let refresh = 0
  let lightPoints: { p: Cell; size: number; tint: string }[] = []
  let lit: { p: Cell; id: B }[] = []
  let lastEdit = false

  function clearChunk(k: string) {
    const chunk = chunks.get(k)
    if (!chunk) return
    chunk.group.removeFromParent()
    for (const child of chunk.group.children as T.Mesh[]) child.geometry.dispose()
    chunks.delete(k)
  }

  function build(game: Game, x: number, z: number, preset: typeof presets[Graphics]) {
    const k = chunkKey(x,z)
    clearChunk(k)
    const built = meshChunk(game.terrain,x,z,preset.ao)
    const group = new T.Group()
    group.position.set(x * size,0,z * size)
    built.geometries.forEach((geometry,i) => {
      if (!geometry) return
      const mesh = new T.Mesh(geometry,[ground,water,glow][i])
      mesh.castShadow = i === 0 && preset.shadows
      mesh.receiveShadow = i === 0 && preset.shadows
      if (i === 1) mesh.renderOrder = 2
      group.add(mesh)
    })
    world.add(group)
    chunks.set(k,{ group, sources: built.torches.map(([a,b,c]) => cell(a,b,c)) })
    renderer.shadowMap.needsUpdate = true
  }

  function stream(game: Game, p: Cell, preset: typeof presets[Graphics]) {
    const cx = chunkOf(p.x), cz = chunkOf(p.z)
    if (rebuild.size) {
      for (const k of rebuild) {
        if (chunks.has(k)) {
          const [x = 0,z = 0] = k.split(',').map(Number)
          build(game,x,z,preset)
        }
      }
      rebuild.clear()
    }
    const targets: [number,number,number][] = []
    for (let z = -preset.radius; z <= preset.radius; z++) for (let x = -preset.radius; x <= preset.radius; x++)
      if ((x*x + z*z) <= (preset.radius + .4) ** 2 && !chunks.has(chunkKey(cx+x,cz+z))) {
        targets.push([cx+x,cz+z,(p.x - (cx+x+.5)*size)**2+(p.z - (cz+z+.5)*size)**2])
      }
    targets.sort((a,b)=>a[2]-b[2])
    const limit = chunks.has(chunkKey(cx,cz)) ? 1 : 3
    for (const [x,z] of targets.slice(0,limit)) build(game,x,z,preset)
    if (step % 30 === 0) {
      for (const k of chunks.keys()) {
        const [x = 0,z = 0] = k.split(',').map(Number)
        if (Math.hypot(x-cx,z-cz) > preset.radius + 1.5) clearChunk(k)
      }
      game.terrain.prune(cx,cz,preset.radius + 3)
    }
  }

  function project(frame: Picture) {
    const { game, now } = frame
    if (frame.menu) {
      const tide = frame.reduced ? 0 : Math.sin(now * .00010)
      camera.position.set(13 + tide * 4,26 + tide * 1.5,12 + tide*3)
      camera.lookAt(-6,17,-21)
      return
    }
    const p = game.save.player
    const head = cell(p.x,p.y+eyeHeight(p)+frame.bob,p.z)
    const aim = look(game.save.yaw,game.save.pitch)
    if (frame.third) {
      const back = cell(-aim.x,-aim.y,-aim.z)
      const collision = trace(game.terrain,head,back,3.8)
      const gap = gapFor(collision)
      camera.position.set(head.x + back.x * gap,head.y + back.y * gap,head.z + back.z * gap)
    } else setPosition(camera,head)
    camera.lookAt(head.x + aim.x*8,head.y + aim.y*8,head.z + aim.z*8)
  }
  const gapFor = (hit: Hit | null) => hit ? Math.max(0,hit.distance - .26) : 3.8

  function light(frame: Picture, p: Cell) {
    const time = frame.menu ? .386 : frame.game.save.time
    const angle = time * 2 * Math.PI
    const altitude = Math.sin(angle)
    const day = clamp(altitude * 1.65 + .13)
    const dusk = clamp(1 - Math.abs(altitude - .12) * 2.5) * day
    const direction = skyUniforms.sun.value.set(-Math.cos(angle+.24),altitude*.83,-.67).normalize()
    if (!frame.menu) direction.z = -.34
    if (frame.menu) direction.set(-.72,.32,.39).normalize()
    skyUniforms.day.value = day
    skyUniforms.zenith.value.copy(skyNight).lerp(skyDay,day).lerp(skyDusk,dusk*.42)
    skyUniforms.horizon.value.copy(clearNight).lerp(clearDay,day).lerp(clearDusk,dusk*.52)
    skyUniforms.ground.value.copy(bottomNight).lerp(bottomDay,day).lerp(bottomDusk,dusk*.76)
    fog.color.copy(skyUniforms.horizon.value)
    const squall = !frame.menu && frame.game.adventure.starts && storm(frame.game.save.adventure)
    if (squall) fog.color.lerp(clearNight,.38)
    fog.near = frame.menu ? 28 : squall ? 11 : 24
    fog.far = (presets[frame.graphics].radius + 1.2) * size
    sun.color.copy(lightNight).lerp(lightDay,day).lerp(lightDusk,dusk*.8)
    sun.intensity = .24 + day * (squall ? .85 : 1.65)
    air.intensity = .43 + day * 1.29
    cloudSkin.color.copy(clearNight).lerp(bottomDay,day).lerp(bottomDusk,dusk*.43)
    const belt = frame.menu ? undefined : frame.game.save.equipment[0]
    beltLight.intensity = belt ? 13 : 0
    beltLight.color.set(belt?.item === B.Crystal ? '#aef9d4' : '#ffcc78')
    beltLight.position.set(p.x,p.y+1.25,p.z)
    if (step % 12 === 1 || lastEdit) {
      const focus = new T.Vector3(p.x,p.y,p.z)
      sun.target.position.copy(focus)
      sun.position.copy(focus).addScaledVector(direction,48)
      if (sun.shadow.map && (step % 48 === 1 || lastEdit)) renderer.shadowMap.needsUpdate = true
    }
    const now = frame.now / 1000
    if (now >= refresh || lastEdit) {
      refresh = now + .37
      lit = Object.entries(frame.game.save.machines).filter(([k,id]) => frame.game.powered.has(k) && id.id !== B.Cable)
        .map(([k,m])=>({ p: parseCell(k), id: m.id })).filter(({p: q})=>spread(q,p)<42).slice(0,60)
      const hot = [...chunks.values()].flatMap(chunk=>chunk.sources).filter(q=>spread(p,q)<17).map(q=>({
        p:q, size:frame.game.terrain.at(q) === B.Torch ? 21 : 8, tint:frame.game.terrain.at(q) === B.Torch ? '#ffca7e' : '#a5f6bd',
      }))
      lightPoints = [...hot,...lit.filter(m=>m.id===B.Lamp).map(m=>({p:m.p,size:33,tint:'#ffd292'}))].sort((a,b)=>spread(a.p,p)-spread(b.p,p))
    }
    lights.forEach((lamp,i)=>{
      const emitter = lightPoints[i]
      lamp.intensity = emitter ? emitter.size * (.95 + Math.sin(now*7+i)*.05) : 0
      if (emitter) {
        lamp.color.set(emitter.tint)
        lamp.position.set(emitter.p.x+.5,emitter.p.y+.65,emitter.p.z+.5)
      }
    })
    let i = 0
    for (const m of lit) {
      const p = center(m.p)
      flightMatrix.position.set(p.x,p.y+(.51 + Math.sin(now*3+i)*.025),p.z)
      flightMatrix.scale.set(m.id===B.Lamp?.76:.40,.034,m.id===B.Lamp?.76:.39)
      flightMatrix.rotation.set(0,m.id===B.Processor ? now : 0,0)
      flightMatrix.updateMatrix()
      lightBoxes.setMatrixAt(i++,flightMatrix.matrix)
    }
    lightBoxes.count = i
    lightBoxes.instanceMatrix.needsUpdate = true
    water.opacity = .79 + Math.sin(now * .95) * .045
  }

  function atmosphere(frame: Picture, p: Cell) {
    const speed = frame.reduced ? 0 : frame.now * .001
    const cx = Math.floor(p.x / 24) * 24, cz = Math.floor(p.z / 24) * 24
    for (let i = 0; i < cloudCount; i++) {
      const g = Math.floor(i / 4), offsets = i % 4
      const x = cx + (g % 5 - 2) * 32 + 9 * grain(75,g,1) + offsets * 3.6 + (speed * .22 % 16)
      const z = cz + (Math.floor(g / 5) * 2 - 1) * 44 + (grain(45,g,4) - .5) * 17
      flightMatrix.position.set(x,53 + g % 3 * 2 + (offsets === 1 ? .6 : 0),z + (offsets - 1)*2)
      flightMatrix.scale.set(8 + grain(56,i,0)*7,.65+offsets*.25,4+grain(23,i,5)*6)
      flightMatrix.rotation.set(0,0,0)
      flightMatrix.updateMatrix(); clouds.setMatrixAt(i,flightMatrix.matrix)
    }
    clouds.instanceMatrix.needsUpdate = true
    let count = 0
    const particle = (x: number,y: number,z: number,w: number,h: number,d: number,tint: T.Color,rotation = 0) => {
      if (count >= 420) return
      flightMatrix.position.set(x,y,z); flightMatrix.scale.set(w,h,d); flightMatrix.rotation.set(0,rotation,rotation*.5)
      flightMatrix.updateMatrix(); life.setMatrixAt(count,flightMatrix.matrix); life.setColorAt(count++,tint)
    }
    for (let i = dust.length-1; i>=0; i--) {
      const q = dust[i]!
      const age = frame.now*.001 - q.start
      if (age > .67) { dust.splice(i,1); continue }
      const s = q.scale * (1 - age*.85)
      particle(q.p.x+q.v.x*age,q.p.y+q.v.y*age-age*age*5,q.p.z+q.v.z*age,s,s,s,q.tint,age*4)
    }
    const config = presets[frame.graphics]
    if (!frame.reduced) {
      for (let i=0;i<5;i++) {
        const a=speed*.22+i*.19
        const bx = -9 + Math.cos(a)*28+i*1.65, bz = -16 + Math.sin(a)*26+i*1.42, by = 29 + i*.55 + Math.sin(a*3)
        particle(bx,by,bz,.32,.15,.49,birdColor,a)
        const flap = Math.sin(speed*9+i)*.35
        particle(bx-.38,by+flap,bz,.57,.078,.28,birdWing,a)
        particle(bx+.38,by+flap,bz,.57,.078,.28,birdWing,-a)
      }
    }
    if (config.effects && !frame.reduced) {
      if (skyUniforms.day.value < .3) for (let i=0;i<42;i++) {
        const x=p.x+(grain(5,i,1)-.5)*29+Math.sin(speed+i), z=p.z+(grain(23,i,2)-.5)*29
        particle(x,p.y+.8+Math.sin(speed*.8+i)*1.6,z,.05,.05,.05,insectColor)
      } else for (let i=0;i<26;i++) {
        const x = Math.round(p.x/16)*16+(grain(74,i,4)-.5)*28
        const z = Math.round(p.z/16)*16+(grain(63,i,3)-.5)*28
        particle(x+Math.sin(i+speed*.85),p.y+1+((i*.33-speed*.35)%7+7)%7,z,.09,.04,.12,leafColor,speed+i)
      }
      for (const machine of lit.filter(m=>m.id===B.Generator || m.id===B.Processor).slice(0,8)) {
        for (let j=0;j<5;j++) {
          const age=(speed+j*.29)%1.35
          particle(machine.p.x+.72+age*.3,machine.p.y+1.06+age*.86,machine.p.z+.28,.09+age*.08,.08+age*.07,.09+age*.08,steamColor,j)
        }
      }
    }
    if (!frame.reduced && !frame.menu && frame.game.adventure.starts && storm(frame.game.save.adventure)) for(let i=0;i<(config.effects ? 110 : 46);i++) {
      const x=p.x+(grain(50,i,3)-.5)*29, z=p.z+(grain(50,i,4)-.5)*29
      particle(x,p.y-2+((i*1.3-speed*15)%12+12)%12,z,.025,.42,.025,rainColor,.11)
    }
    life.count = count
    life.instanceMatrix.needsUpdate = true
    if (life.instanceColor) life.instanceColor.needsUpdate = true
  }
  const birdColor=color('#334751'),birdWing=color('#435358'),insectColor=color('#d7ef89')
  const rainColor=color('#9ab8d0'),steamColor=color('#a2b1b4'),leafColor=color('#98a658')
  let lastHeld: Item | undefined

  function render(frame: Picture) {
    const { game, now } = frame
    const preset = presets[frame.graphics]
    if (active !== game || graphics !== frame.graphics) {
      if (active !== game || presets[graphics ?? frame.graphics].shadows !== preset.shadows) for (const k of chunks.keys()) clearChunk(k)
      if (active !== game) { dust.length = 0; rebuild.clear(); refresh = 0; energized=undefined }
      active = game
      graphics = frame.graphics
      sun.castShadow = renderer.shadowMap.enabled = preset.shadows
      frameWidth = 0
    }
    const w = parent.clientWidth, h = parent.clientHeight
    if (!w || !h) return
    if (w !== frameWidth || h !== frameHeight) {
      frameWidth = w; frameHeight = h
      renderer.setPixelRatio(Math.min(preset.scale * devicePixelRatio, 1.4))
      renderer.setSize(w,h,false)
      camera.aspect = heldCamera.aspect = w/h
      heldCamera.updateProjectionMatrix()
    }
    camera.fov = frame.menu ? 58 : frame.fov
    camera.updateProjectionMatrix()
    step++
    project(frame)
    const p = frame.menu ? cell(2,19,-15) : game.save.player
    stream(game,p,preset)
    skydome.position.copy(camera.position)
    light(frame,p)
    atmosphere(frame,p)
    drawCourier(frame,p)
    drawAdventure(game,p,now,frame.reduced,frame.menu)
    const packets=network.draw(game,p,!frame.menu,!!frame.scanner&&!frame.hide,frame.reduced,frame.graphics==='low',frame.placement,now)
    if(renderer.domElement.dataset.packets!==String(packets))renderer.domElement.dataset.packets=String(packets)
    const bot = game.save.robot, moving = ['Follow','Gather wood','Gather copper','Return','Deliver','Waypoint','Explore','Inspect machine','Repair machine'].includes(bot.status)
    setPosition(robot,bot.p)
    robot.rotation.set(moving ? Math.sin(now*.023)*.038 : 0,bot.heading, moving ? Math.sin(now*.016)*.05 : 0)
    if (bot.repaired && !frame.reduced) robot.position.y += moving ? Math.abs(Math.sin(now*.022))*.067 : Math.sin(now*.003)*.025
    robot.visible = spread(p,bot.p) < 64
    model.visible = !frame.menu && frame.third && spread(camera.position,p) > 1.85
    setPosition(model,p)
    model.rotation.y = game.save.yaw
    model.scale.y = game.save.player.crouch ? .73 : 1
    const shownDrops = game.save.drops.filter(drop=>spread(drop.p,p)<26).slice(0,drops.length)
    drops.forEach((mesh,i)=>{
      const drop = shownDrops[i]
      mesh.visible = !!drop
      if (!drop) return
      mesh.material = itemMaterial(spriteBlock(drop.item))
      mesh.scale.setScalar(.23)
      mesh.position.set(drop.p.x,drop.p.y-.19+Math.sin(now*.004+i)*.08,drop.p.z)
      mesh.rotation.set(.35,now*.002+i,.12)
    })
    outline.visible = !!frame.hit && !frame.hide && !frame.menu
    if (frame.hit && outline.visible) {
      setPosition(outline,center(frame.hit.point))
      outline.material.color.set(frame.mining ? '#f2b166' : '#e7eadb')
      outline.material.opacity = .66 + frame.mining*.34
    }
    renderer.autoClear = true
    renderer.render(world,camera)
    if (!frame.menu && !frame.third && !frame.hide) {
      const item = game.held?.item, tool = isTool(item)
      if (item !== lastHeld && item !== undefined && !tool) itemView.material = itemMaterial(spriteBlock(item))
      lastHeld = item
      itemView.visible = item !== undefined && !tool
      handTool.visible = tool
      head.visible = item !== 'axe'
      axeHead.visible = item === 'axe'
      const swing = frame.mining ? Math.sin(now*.020)*.14 : 0
      held.position.set(.54 * heldCamera.aspect,-.44 + frame.bob * .35,-.99+swing)
      held.rotation.set(swing*1.6,0,-.14-swing)
      renderer.autoClear = false
      renderer.clearDepth()
      const draw = renderer.info.render.calls, triangles = renderer.info.render.triangles
      renderer.render(heldScene,heldCamera)
      renderer.domElement.dataset.calls = String(draw + renderer.info.render.calls)
      renderer.domElement.dataset.triangles = String(triangles + renderer.info.render.triangles)
    } else {
      renderer.domElement.dataset.calls = String(renderer.info.render.calls)
      renderer.domElement.dataset.triangles = String(renderer.info.render.triangles)
    }
    renderer.domElement.dataset.chunks = String(chunks.size)
    lastEdit = false
  }
  function edit(p: Cell,b: B, mode: 'mine'|'place'|'undo',silent=false) {
    for (let z=p.z-1;z<=p.z+1;z++) for (let x=p.x-1;x<=p.x+1;x++) rebuild.add(chunkKey(chunkOf(x),chunkOf(z)))
    if(silent)return
    const start = performance.now() / 1000
    const tint = color(b === B.Copper ? '#cc8359' : b === B.Grass || b === B.Leaves ? '#8eb568' : b === B.Crystal ? '#9ae4b1' : '#c0a993')
    lastEdit = true
    for (let i=0;i<(mode==='mine'?19:8);i++) {
      if (dust.length>90) dust.shift()
      dust.push({ p: cell(p.x+.24+Math.random()*.52,p.y+.26+Math.random()*.53,p.z+.23+Math.random()*.53),
        v: cell((Math.random()-.5)*3,1+Math.random()*2,(Math.random()-.5)*3),start,tint,scale:.08+Math.random()*.12 })
    }
  }
  return { render, edit, commission, canvas: renderer.domElement }
}

export type VoxelScene = ReturnType<typeof makeScene>
