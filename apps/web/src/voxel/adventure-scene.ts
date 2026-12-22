import * as T from 'three'
import { B, parseCell, spread, type Cell } from '../../../../packages/sim/voxel/blocks.ts'
import type { Creature } from '../../../../packages/sim/voxel/adventure.ts'
import type { Game } from '../../../../packages/sim/voxel/game.ts'

export function buildAdventureScene(parent: T.Scene) {
  const geometry = new T.BoxGeometry()
  const opaque = new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),156)
  const lights = new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),60)
  opaque.frustumCulled = lights.frustumCulled = false
  opaque.count = lights.count = 0
  parent.add(opaque,lights)
  const scratch = new T.Object3D(), pose = new T.Object3D(), position = new T.Vector3(), endpoint = new T.Vector3(), colors = new Map<string,T.Color>()
  let bodyCount = 0, lightCount = 0
  function piece(x: number,y: number,z: number,w: number,h: number,d: number,tint: string, tilt = 0, lit = false) {
    if (lit ? lightCount >= 60 : bodyCount >= 156) return
    scratch.position.set(x,y,z).applyQuaternion(pose.quaternion).add(pose.position)
    scratch.rotation.set(0,pose.rotation.y,tilt)
    scratch.scale.set(w,h,d); scratch.updateMatrix()
    const instance = lit ? lights : opaque, index = lit ? lightCount++ : bodyCount++
    instance.setMatrixAt(index,scratch.matrix)
    let color = colors.get(tint)
    if (!color) { color = new T.Color(tint); colors.set(tint,color) }
    instance.setColorAt(index,color)
  }
  function body(c: Creature, time: number, reduced: boolean) {
    const move = reduced ? 0 : Math.sin(time * 7 + c.home.x), charge = c.phase === 'charge', stable = c.phase === 'restored'
    pose.rotation.set(0,c.heading,0)
    pose.position.set(c.p.x,c.p.y,c.p.z)
    if (c.kind === 'sparkling') {
      pose.position.y += .035 * move
      piece(0,.25,-.03,.49,.32,.62,'#736c57')
      piece(0,.40,.02,.47,.15,.50,'#a89864')
      piece(0,.40,.34,.37,.29,.29,'#506c64')
      piece(0,.456,.491,.28,.093,.025,'#bdeaa3',0,true)
      for (const side of [-1,1]) {
        piece(side*.142,.62,.34,.107,.23,.095,'#b88f61',side*.24)
        piece(side*.184,.73,.34,.074,.071,.078,'#d2f3ae',side*.24,true)
        piece(side*.19,.095,.16+side*.04*move,.13,.18,.15,'#525d53')
        piece(side*.19,.095,-.24-side*.04*move,.13,.18,.15,'#525d53')
      }
      piece(0,.37,-.41,.105,.12,.26,'#9cbc82',move*.14)
    } else if (c.kind === 'glitch') {
      pose.position.y += .028 * move
      piece(0,.29,0,.52,.30,.69,'#494751')
      piece(0,.43,-.08,.41,.18,.45,'#785659',.13)
      piece(0,.34,.37,.42,.18,.19,'#62454b')
      for (const side of [-1,1]) {
        piece(side*.136,.35,.478,.082,.066,.04,charge?'#fff2a0':'#e48673',0,true)
        for (const row of [-1,0,1]) {
          piece(side*.31,.24,row*.21,.245,.09,.11,'#806463',side*(.45+.24*move*row))
          piece(side*.43,.114,row*.21,.092,.18,.095,'#4c4f59',side*.23)
        }
      }
      if (charge) piece(0,.57,0,.39,.055,.45,'#ffe599',move*.12,true)
    } else {
      const skin = stable ? '#62887d' : '#576771', band = stable ? '#d1b483' : '#b6795f'
      const energy = stable ? '#b6f6c9' : charge ? '#ffe39b' : '#cf7865'
      piece(0,.32,0,1.9,.55,1.4,'#354953')
      piece(0,1.02,0,1.15,1.15,.86,skin)
      piece(0,1.14,.48,.57,.52,.18,band)
      piece(0,1.17,.59,.29,.31,.055,energy,move*.035,true)
      piece(0,1.93+.05*move,0,1.38,.49,.90,skin,move*.035)
      piece(0,1.96+.05*move,.48,.94,.16,.075,'#3a4950')
      piece(0,1.96+.05*move,.53,.70,.076,.045,energy,0,true)
      for (const side of [-1,1]) {
        piece(side*.85,1.44,0,.63,.39,.72,band,side*.19)
        piece(side*1.04,.93+move*.075,0,.43,.73,.53,skin,side*.31)
        piece(side*1.23,.49,.12,.52,.42,.66,'#354953')
        piece(side*.47,2.26+.05*move,-.055,.15,.38,.17,band,side*.18)
        piece(side*1.02,1.47,.39,.29,.058,.08,energy,0,true)
      }
      if (charge) for (let i=0;i<8;i++) {
        const angle=i*Math.PI/4 + (reduced ? 0 : time*.6)
        piece(Math.sin(angle)*2.08,.75+Math.sin(i*2)*.21,Math.cos(angle)*2.08,.15,.15,.17,energy,angle,true)
      }
    }
  }
  return (game: Game, player: Cell, now: number, reduced: boolean, menu: boolean) => {
    bodyCount = lightCount = 0
    if (!menu) {
      for (const creature of game.adventure.creatures) if (creature.integrity > 0 && spread(creature.p,player) < 41) body(creature,now/1000,reduced)
      pose.rotation.set(0,0,0); pose.position.set(0,0,0)
      for (const [address,transfer] of game.factory.moving) {
        const from = parseCell(address), to = parseCell(transfer.target)
        if (spread(from,player)>27) continue
        const t = reduced ? .55 : game.transferPhase
        position.set(from.x+.5,from.y+.43,from.z+.5).lerp(endpoint.set(to.x+.5,to.y+.43,to.z+.5),t)
        const tint = typeof transfer.item === 'number' ? '#a6d4bd' : transfer.item==='copper' ? '#e5a073' : '#bdb0a0'
        piece(position.x,position.y,position.z,.19,.14,.19,tint,t)
      }
      for (const [address,machine] of Object.entries(game.save.machines)) {
        if (machine.id !== B.Extractor || !game.powered.has(address)) continue
        const p = parseCell(address)
        if (spread(p,player)>24) continue
        const y = reduced ? 1.08 : 1.05+.11*Math.sin(now*.011)
        piece(p.x+.5,p.y+y,p.z+.5,.24,.23,.24,'#bd9b69',y)
        piece(p.x+.5,p.y+1.16,p.z+.5,.11,.065,.11,'#f2cd8e',0,true)
      }
    }
    opaque.count = bodyCount; lights.count = lightCount
    for (const mesh of [opaque,lights]) if (mesh.count) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}
