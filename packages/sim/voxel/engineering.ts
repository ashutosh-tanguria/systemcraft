import { assess, type Assessment, type MissionId } from '../../curriculum/missions.ts'
import { B, cell, key, type Cell } from './blocks.ts'
import type { Item } from './items.ts'

export const vaultTerminal = cell(-22,9,-8)
export const relayConsole = cell(0,15,-20)
export const harborConsole = cell(32,13,-19)
export const annexConsole = cell(-29,9,-10)
export const engineeringSites = [
  { point:relayConsole,name:'Alder relay bench', missions:['binary','arrays','strings','stack'] },
  { point:vaultTerminal,name:'Lumen survey chamber', missions:['bfs','dfs','trees','backtrack'] },
  { point:annexConsole,name:'Lumen battery annex', missions:['knapsack','union','topo'] },
  { point:harborConsole,name:'Copperwake dispatch', missions:['dijkstra','heap','hash','sorting','greedy'] },
] as const satisfies {point:Cell;name:string;missions:readonly MissionId[]}[]

export function engineeringSite(point: Cell) {
  return engineeringSites.find(site=>key(site.point)===key(point))
}
export const rescueHatch = [cell(-32,9,-9),cell(-32,10,-9)]
export const signalPoints = {
  bfs:cell(-23,11,-10),dfs:cell(-21,11,-10),trees:cell(-22,11,-10),backtrack:cell(-20,11,-10),
  binary:cell(-1,17,-21),arrays:cell(0,17,-21),strings:cell(1,17,-21),stack:cell(2,17,-21),
  knapsack:cell(-29,11,-11),union:cell(-28,11,-11),topo:cell(-27,11,-11),
  dijkstra:cell(39,18,-25),heap:cell(30,16,-24),hash:cell(31,16,-24),sorting:cell(32,16,-24),greedy:cell(33,16,-24),
} satisfies Record<MissionId,Cell>
export const routeDocks = {
  bfs: { origin:cell(-30.5,9.18,-7.5), anchor:vaultTerminal },
  dijkstra: { origin:cell(34.5,13.18,-24.5), anchor:harborConsole },
} as const
export type RouteMission = keyof typeof routeDocks
export const routePoint = (id: RouteMission,tile:number,width:number) => {
  const origin = routeDocks[id].origin, spacing=.66
  return cell(origin.x+(tile%width)*spacing,origin.y,origin.z+Math.floor(tile/width)*spacing)
}

const rewards: Partial<Record<MissionId,readonly [Item,number]>> = {
  bfs:['iron',3],dijkstra:[B.Glass,4],binary:[B.Cable,4],heap:[B.Alloy,5],knapsack:['fuel',6],
}
export const missionReward = (id: MissionId) => rewards[id] ?? ['copper',2] as const
export type Completion = { round:number; best:number; unclaimed:number; route:number[]; output:number; sequence:number[] }
export type Engineering = { version:1; completed:Partial<Record<MissionId,Completion>>; coil:boolean }
export const engineeringDefaults = (): Engineering => ({version:1,completed:{},coil:false})

export function certify(id: MissionId, source:string, seed:number, round:number): {field:Assessment; benchmark:number} | undefined {
  const cases = assess(id,source,seed,round,-1)
  return cases.every(({passed})=>passed) ? {field:cases[0]!,benchmark:cases[round?1:0]!.run.steps} : undefined
}
