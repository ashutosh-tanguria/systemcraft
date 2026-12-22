import * as T from 'three'
import { linkId } from '../../../../packages/sim/network/schema.ts'
import { cell, faces, key, spread, type Cell } from '../../../../packages/sim/voxel/blocks.ts'
import type { Game } from '../../../../packages/sim/voxel/game.ts'
import { machineHeight, machineWidth } from './network-art.ts'

const colors={read:'#adf0a0',write:'#f8bc6a',job:'#a6d7f9'}
const tint=new T.Color(), stamp=new T.Object3D()
const dynamic=(count:number,geometry:T.BufferGeometry,material:T.Material)=>{
  const mesh=new T.InstancedMesh(geometry,material,count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.count=0
  return mesh
}

export function buildNetworkScene(world:T.Scene) {
  const box=new T.BoxGeometry(), diamond=new T.OctahedronGeometry(.5)
  const conduits=dynamic(192*8,box,new T.MeshLambertMaterial({color:'#fff'}))
  const ports=dynamic(48*18,box,new T.MeshBasicMaterial({color:'#fff'}))
  const pulses=dynamic(32,diamond,new T.MeshBasicMaterial({color:'#fff'}))
  const preview=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(.98,.98,.98)),new T.LineBasicMaterial({color:'#a8e5c0'}))
  world.add(conduits,ports,pulses,preview)
  let oldGame:Game|undefined, oldCables:readonly string[]|undefined, oldNodes=0, lastViewer='', oldMasks=0, lastVisible=false, lastScan=false
  function put(mesh:T.InstancedMesh,index:number,p:Cell,w:number,h:number,d:number,color:string) {
    stamp.position.set(p.x,p.y,p.z);stamp.scale.set(w,h,d);stamp.updateMatrix()
    mesh.setMatrixAt(index,stamp.matrix);mesh.setColorAt(index,tint.set(color))
  }
  function finish(mesh:T.InstancedMesh,count:number) {
    mesh.count=count;mesh.visible=count>0
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
  function draw(game:Game,viewer:Cell,enabled:boolean,scanner:boolean,reduced:boolean,low:boolean,placement:Cell|undefined,now:number) {
    const net=game.infrastructure,{state,positions,live}=net
    const area=key(cell(Math.floor(viewer.x/4),Math.floor(viewer.y/4),Math.floor(viewer.z/4)))
    const nodes=Object.entries(state.nodes)
    if(oldGame!==game||oldCables!==state.cables||oldNodes!==nodes.length||lastViewer!==area||oldMasks!==positions.size||lastVisible!==enabled||lastScan!==scanner) {
      oldGame=game;oldCables=state.cables;oldNodes=nodes.length;lastViewer=area; oldMasks=positions.size;lastVisible=enabled;lastScan=scanner
      let count=0
      if(enabled)for(const id of state.cables) {
        const p=positions.get(id)!
        if(spread(p,viewer)>35)continue
        const mask=net.conduitMask(id), middle=cell(p.x+.5,p.y+.24,p.z+.5)
        put(conduits,count++,middle,.25,.16,.25,'#78aaa3')
        put(conduits,count++,cell(middle.x,middle.y+.09,middle.z),.14,.04,.14,'#bd8b5d')
        for(const [i,f] of faces.entries()) if(mask&(1<<i)) {
          const p=cell(middle.x+f.x*.31,middle.y+f.y*.31,middle.z+f.z*.31)
          put(conduits,count++,p,f.x?.65:.12,f.y?.65:.09,f.z?.65:.12,scanner?'#7caa8c':'#477773')
        }
      }
      finish(conduits,count)
    }
    let lights=0
    if(enabled)for(const [id,n] of nodes) {
      const p=positions.get(id)!
      if(spread(p,viewer)>32)continue
      const indicator=live.indicator(id), powered=game.powered.has(id), near=spread(p,viewer)<16
      const color=n.isolated||indicator?.overloaded||scanner&&net.interrupted.has(id)?'#f79962':!(indicator?.online??powered)?'#c36551':indicator?.busy?'#cdec9c':'#689c78'
      const block=game.terrain.at(p), face=machineWidth(block)/2+.006, y=p.y+machineHeight(block)*.83
      const pulse=indicator?.busy&&!reduced?1+Math.sin(now*.027)*.25:1
      for(const dir of [1,-1]) put(ports,lights++,cell(p.x+.76,y,p.z+.5+dir*face),.085*pulse,.035*pulse,.015,color)
      if(n.kind==='queue'&&near) {
        const count=Math.min(5,Math.ceil((indicator?.backlog??0)*5/Math.max(1,n.config.backlog)))
        for(let i=0;i<count;i++) put(ports,lights++,cell(p.x+.27+i*.105,p.y+.52,p.z+.5+face),.062,.12,.019,color)
      }
      if(scanner&&near) {
        put(ports,lights++,cell(p.x+.5,p.y+1.12,p.z+.5),.14,.09,.14,color)
        const inPort=n.kind!=='client'&&n.kind!=='monitor'
        const outPort=n.kind!=='worker'&&n.kind!=='backup'&&n.kind!=='monitor'
        for(const f of faces) if(!f.y) {
          const lateral=inPort&&outPort?.065:0
          if(inPort)put(ports,lights++,cell(p.x+.5+f.x*(face+.01)+f.z*lateral,p.y+.29,p.z+.5+f.z*(face+.01)+f.x*lateral),.07,.065,.07,'#a8dbad')
          if(outPort)put(ports,lights++,cell(p.x+.5+f.x*(face+.01)-f.z*lateral,p.y+.29,p.z+.5+f.z*(face+.01)-f.x*lateral),.07,.065,.07,'#e9b572')
        }
      }
    }
    finish(ports,lights)
    let particles=0
    const max=low?18:32
    if(enabled&&!reduced)for(const packet of live.packets) {
      if(particles>=max)break
      const path=net.paths.get(linkId(packet.from,packet.to))
      if(!path||live.time>packet.end||live.time<packet.start)continue
      const t=(live.time-packet.start)/(packet.end-packet.start)
      const position=(packet.reply?1-t:t)*(path.length-1), index=Math.floor(position), a=path[index]!,b=path[index+1]??a
      if(spread(a,viewer)>35)continue
      const f=position-index, p=cell(a.x+(b.x-a.x)*f+.5,a.y+(b.y-a.y)*f+.39,a.z+(b.z-a.z)*f+.5)
      const size=packet.reply?.105:.155
      put(pulses,particles++,p,size,size*(packet.type==='write'?1.6:1),size,colors[packet.type])
    }
    finish(pulses,particles)
    preview.visible=enabled&&scanner&&!!placement
    if(preview.visible&&placement)preview.position.set(placement.x+.5,placement.y+.5,placement.z+.5)
    return particles
  }
  return {draw}
}
