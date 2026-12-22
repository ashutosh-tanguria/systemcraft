import * as T from 'three'
import { beacon, cellKey, circuit, dock, inPlot, landmarks, salvage, same, source, wreck } from '../../../packages/sim/world.ts'
import { batch, blockModel, crateModel, drawIsland, engineer, ferryModel, roverModel } from './art.ts'
import type { Frame, View } from './view.ts'

export function makeScene(parent: HTMLElement, onLost: () => void): View {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', '3D view of Copperwake harbor')
  parent.replaceChildren(canvas)
  const handleLost = (event: Event) => {
    event.preventDefault()
    onLost()
  }
  canvas.addEventListener('webglcontextlost', handleLost, { once: true })
  const scene = new T.Scene()
  scene.background = new T.Color('#80a7a0')
  scene.fog = new T.FogExp2('#a8c0ae', .017)
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, .1, 150)
  scene.add(new T.HemisphereLight('#fff3dd', '#728c88', 1.78))
  const sun = new T.DirectionalLight('#ffe3b8', 2.46)
  sun.position.set(-12, 19, 10)
  scene.add(sun)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04

  const land = new T.Group()
  const built = new T.Group()
  const ghost = new T.Group()
  const actor = engineer()
  const rover = roverModel()
  const ferry = ferryModel()
  const crates = salvage.map(({ x, z }) => {
    const model = new T.Group()
    model.position.set(x, 0, z)
    crateModel(model)
    return model
  })
  const lamps = new T.Group()
  const lampMaterial = new T.MeshBasicMaterial({ color: '#768477' })
  const lightCore = new T.Mesh(new T.BoxGeometry(.39, .43, .39), lampMaterial)
  lightCore.position.set(beacon.x, 2.8, beacon.z)
  lamps.add(lightCore)
  const glows = batch(lamps)
  glows.glow(source.x, .96, source.z, .5, .18, .46, '#9ef6c6')
  glows.flush()
  const waveMarkers = new T.Group()
  const wave = batch(waveMarkers)
  for (const [x, z, w] of [[17, 4, 2], [17, 11, 1.5], [4, 13.7, 1.5], [-9, 13, 2.7], [-17, 2, 2.5], [13, -10, 1.5], [-15, -8, 2]] as const) {
    wave.glow(x, -1.45, z, w, .009, .055, '#a7c6b7')
    wave.glow(x + .7, -1.449, z + .27, w * .5, .009, .045, '#87ada5')
  }
  wave.flush()

  const blobGeo = new T.CircleGeometry(1, 14)
  const blobMat = new T.MeshBasicMaterial({ color: '#2a443c', transparent: true, opacity: .23, depthWrite: false })
  const shadow = new T.Mesh(blobGeo, blobMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(.42, .28, 1)
  scene.add(land, built, ghost, actor.root, rover, ...crates, lamps, shadow, waveMarkers, ferry)
  const ghostMaterial = new T.MeshBasicMaterial({ color: '#9aeac6', transparent: true, opacity: .47, depthWrite: false })
  const cursor = new T.LineLoop(
    new T.BufferGeometry().setFromPoints([[-.47, -.47], [.47, -.47], [.47, .47], [-.47, .47]].map(([x, z]) => new T.Vector3(x, .066, z))),
    new T.LineBasicMaterial({ color: '#ffe2a2' }),
  )
  scene.add(cursor)

  const labels = [...landmarks, { name: 'Power feed', ...source }, { name: 'Harbor beacon', ...beacon }, { name: 'Rover dock', ...dock }].map(site => {
    const label = document.createElement('span')
    label.className = 'world-label'
    label.textContent = site.name
    label.setAttribute('aria-hidden', 'true')
    parent.append(label)
    return { site, label }
  })

  const screen = new T.Vector3()
  const aim = new T.Vector3()
  const ray = new T.Raycaster()
  const floor = new T.Plane(new T.Vector3(0, 1, 0), -.045)
  const hit = new T.Vector3()
  let width = 0
  let height = 0
  let density = 0
  let seed = -1
  let revision = -1
  let ghostPart = ''
  let previousFrame: Frame | undefined
  let power = circuit({ buildings: [] })
  function clear(group: T.Group) {
    group.traverse(obj => {
      if (obj instanceof T.InstancedMesh) obj.dispose()
    })
    group.clear()
  }
  function render(f: Frame) {
    const w = parent.clientWidth
    const h = parent.clientHeight
    if (!w || !h) return
    const dpr = f.settings.graphics === 'low' ? .8 : Math.min(devicePixelRatio || 1, 1.5)
    if (width !== w || height !== h || density !== dpr) {
      width = w
      height = h
      density = dpr
      renderer.setPixelRatio(dpr)
      renderer.setSize(w, h)
    }
    if (seed !== f.world.seed) {
      clear(land)
      drawIsland(land, f.world.seed)
      seed = f.world.seed
    }
    if (revision !== f.revision || previousFrame?.world !== f.world) {
      power = circuit(f.world)
      clear(built)
      for (const building of f.world.buildings) {
        const model = new T.Group()
        model.position.set(building.x, 0, building.z)
        model.rotation.y = building.turn * Math.PI / 2
        blockModel(model, building.part, power.powered.has(cellKey(building)))
        built.add(model)
      }
      revision = f.revision
    }
    crates.forEach((model, i) => { model.visible = !f.world.collected.includes(i) })
    lampMaterial.color.set(power.live ? '#ffd177' : '#60776f')
    if (ghostPart !== f.part) {
      clear(ghost)
      blockModel(ghost, f.part, false)
      ghost.traverse(object => {
        if (object instanceof T.Mesh) object.material = ghostMaterial
      })
      ghostPart = f.part
    }
    const hasTarget = !f.menu && inPlot(f.target)
    ghost.visible = hasTarget && !same(f.target, wreck) && !f.world.buildings.some(p => p.x === f.target.x && p.z === f.target.z)
    ghost.position.set(f.target.x, 0, f.target.z)
    ghost.rotation.y = f.rotation * Math.PI / 2
    cursor.visible = hasTarget
    cursor.position.set(f.target.x, 0, f.target.z)
    const time = f.settings.reduced ? 0 : f.time
    ferry.position.y = -1.34 + Math.sin(time / 820) * .061
    ferry.rotation.z = Math.sin(time / 1100) * .029
    waveMarkers.position.x = Math.sin(time / 1700) * .61
    const avatar = f.world.avatar
    actor.root.position.set(avatar.x, f.jump + (f.moving && !f.settings.reduced ? Math.abs(Math.sin(time / 75)) * .066 : 0), avatar.z)
    actor.root.rotation.y = f.heading
    actor.legs.forEach((leg, index) => { leg.rotation.x = f.moving && !f.settings.reduced ? Math.sin(time / 78) * (index ? -.52 : .52) : 0 })
    shadow.position.set(avatar.x + .08, .06, avatar.z + .055)
    const roverPoint = f.rover?.position ?? dock
    if (!previousFrame || f.settings.reduced) rover.position.set(roverPoint.x, 0, roverPoint.z)
    const dx = roverPoint.x - rover.position.x
    const dz = roverPoint.z - rover.position.z
    if (Math.abs(dx) + Math.abs(dz) > .02) {
      rover.rotation.y = Math.atan2(dx, dz)
      const blend = Math.min(1, Math.max(0, (f.time - (previousFrame?.time ?? f.time)) / 95))
      rover.position.x += dx * blend
      rover.position.z += dz * blend
    }

    const aspect = width / height
    const span = f.menu ? (aspect < 1 ? 15 : 12.8) : Math.max(8.2, 12 / aspect) * f.zoom
    camera.left = -span * aspect
    camera.right = span * aspect
    camera.bottom = -span
    camera.top = span
    camera.updateProjectionMatrix()
    const angle = f.menu ? .56 : f.angle
    if (f.menu) aim.set(aspect < 1 ? .1 : -7.9, 1.45, aspect < 1 ? 3 : 5.65)
    else aim.set(avatar.x * .33 + 2.35, .5, avatar.z * .37 - 1.52)
    camera.position.set(aim.x + Math.sin(angle) * 29, aim.y + 23, aim.z + Math.cos(angle) * 29)
    camera.lookAt(aim)
    renderer.render(scene, camera)
    canvas.dataset.drawCalls = String(renderer.info.render.calls)
    for (const { label, site } of labels) {
      label.hidden = f.menu || aspect < 1
      if (label.hidden) continue
      const y = 'width' in site ? (site === landmarks[0] ? 7.85 : 4.9) : site.name === 'Harbor beacon' ? 3.45 : 1.08
      screen.set(site.x, y, site.z).project(camera)
      label.style.left = `${(screen.x + 1) * 50}%`
      label.style.top = `${(1 - screen.y) * 50}%`
      label.style.visibility = Math.abs(screen.x) > .93 || Math.abs(screen.y) > .65 ? 'hidden' : ''
    }
    previousFrame = f
  }
  return {
    render,
    pick(x, y) {
      const rect = canvas.getBoundingClientRect()
      ray.setFromCamera(new T.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2), camera)
      return ray.ray.intersectPlane(floor, hit) ? { x: Math.round(hit.x), z: Math.round(hit.z) } : null
    },
    dispose() {
      for (const group of [land, built, ghost, actor.root, rover, ...crates, lamps, waveMarkers, ferry]) clear(group)
      for (const mesh of [shadow, lightCore, cursor]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      ghostMaterial.dispose()
      canvas.removeEventListener('webglcontextlost', handleLost)
      renderer.dispose()
      renderer.forceContextLoss()
      parent.replaceChildren()
    },
  }
}
