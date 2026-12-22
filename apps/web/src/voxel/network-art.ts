import { B } from '../../../../packages/sim/voxel/blocks.ts'

const casings=[
  ['#71816e','#b3bd95','#303c39','#d9b977'],['#65727a','#b4bdb8','#28353e','#e1a566'],
  ['#5d7778','#9eb8a9','#253940','#e7b16b'],['#8c8064','#c9b48a','#423f39','#e4b976'],
  ['#758b62','#b5c88c','#37463b','#d9bd7f'],['#9a704e','#deb38b','#493932','#f1cb76'],
  ['#77655e','#bfb2a1','#463936','#d99365'],['#4d6b7e','#a0b2ba','#243847','#e0b175'],
  ['#56756b','#9da987','#293f3b','#f0ce86'],['#766684','#aea5af','#383246','#d7ba86'],
] as const
export const casingTile=42
export const machineHeight=(block:B)=>[.68,.94,.59,.99,.73,.76,.94,.82,.83,.97][block-B.Client]??1
export const machineWidth=(block:B)=>[.95,.96,.92,.89,.91,.98,.92,.96,.92,.89][block-B.Client]??1

export function machineTexture(tile:number, px:(x:number,y:number,color:string,w?:number,h?:number)=>void) {
  if(tile===B.DataCable) {
    px(0,0,'#34565b',16,16);px(0,4,'#152e34',16,8);px(0,5,'#6aafa4',16,2);px(0,10,'#c58750',16,1)
    for(const x of [2,13])px(x,3,'#a49878',2,10)
    return
  }
  if(tile===B.ContractBoard) {
    px(0,0,'#3e5350',16,16);px(1,1,'#b79265',14,14);px(2,2,'#283b39',12,12);px(3,3,'#ead7a1',10,2)
    for(let y=7;y<12;y+=2) {px(4,y,'#b7d5a5',7);px(12,y,'#dcaa6f')}
    px(2,13,'#d5894b',12,1)
    return
  }
  const face=tile>=casingTile, index=face?tile-casingTile:tile-B.Client
  const palette=casings[index]
  if(!palette)return
  const [body,rim,dark,copper]=palette
  px(0,0,body,16,16);px(0,0,rim,16,1);px(0,15,dark,16,1);px(0,1,dark,1,14);px(15,1,dark,1,14)
  px(2,2,rim);px(13,2,rim);px(2,13,copper);px(13,13,copper)
  if(face) {
    px(3,3,dark,10,10);px(4,3,rim,8,1)
    for(let i=5;i<11;i+=2)px(5,i,body,6,1)
    px(1,7,copper,2,2);px(13,7,copper,2,2)
    return
  }
  if(tile===B.Client||tile===B.Monitor) {
    px(2,2,dark,12,9);px(4,3,'#213c36',8,6);px(5,4,'#9edcae',5);px(5,6,'#6ba795',4);px(5,8,'#8fc3a1',2)
    if(tile===B.Monitor) for(let i=0;i<4;i++)px(8+i,8-i,'#e4bf7f')
    for(let x=4;x<12;x+=2) px(x,12,rim)
  } else if(tile===B.Database||tile===B.Backup) {
    for(const y of [2,6,10]) {px(3,y,dark,10,4);px(5,y,rim,6);px(4,y+2,body,8);px(11,y+2,copper)}
    px(6,14,rim,4,1)
  } else if(tile===B.Compute||tile===B.Worker) {
    for(const y of [3,7,11]) {px(3,y,dark,10,3);px(4,y+1,rim,4,1);px(10,y+1,copper,2,1)}
    if(tile===B.Worker) {px(5,4,dark,6,8);px(7,5,rim,2,6);px(5,7,rim,6,2);px(7,7,copper,2,2)}
  } else if(tile===B.Queue) {
    px(3,3,dark,10,9);for(const x of [4,7,10]) {px(x,4,body,2,7);px(x,9,copper,2,1)}
  } else if(tile===B.Cache) {
    px(4,4,dark,8,7);px(5,5,'#9aaa69',6,5);px(7,6,rim,2,3)
    for(const x of [3,6,9,12]) {px(x,3,copper);px(x,11,copper)}
  } else {
    px(2,5,dark,12,6);px(3,7,copper,10,1);px(7,4,copper,2,8)
    for(const x of [3,7,11]) {px(x,6,rim,2,3);px(x,7,dark,1,1)}
  }
}
