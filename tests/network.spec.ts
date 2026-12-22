import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { B, cell, key, type Cell } from '../packages/sim/voxel/blocks.ts'
import { facilities } from '../packages/sim/voxel/infrastructure.ts'
import { createSave, Game, type Save } from '../packages/sim/voxel/game.ts'

const evidence=process.env.SYSTEMCRAFT_EVIDENCE==='1'
const hardware=process.env.SYSTEMCRAFT_HARDWARE==='1'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const canvas=(page:Page)=>page.locator('#voxel-stage canvas')
const panel=(page:Page)=>page.locator('#sc-panel')
const grid=(page:Page)=>page.locator('#sc-network-coordinate')
const stat=(page:Page,name:string)=>page.locator('.net-metrics div').filter({has:page.getByText(name,{exact:true})}).locator('dd').first()
async function hold(page:Page,input:string,ms:number) {
  await page.keyboard.down(input);await page.waitForTimeout(ms);await page.keyboard.up(input);await page.waitForTimeout(110)
}
async function capture(page:Page,info:TestInfo,file:string) {
  if(evidence&&info.project.name==='chromium')await page.screenshot({path:info.outputPath(file),animations:'disabled'})
}
async function close(page:Page) {
  await button(page,'Close panel').click();await expect(panel(page)).toBeHidden()
}
async function backup(page:Page):Promise<Save> {
  const download=page.waitForEvent('download')
  await button(page,'Export backup').click()
  return JSON.parse(await readFile(await (await download).path(),'utf8')) as Save
}
async function load(page:Page,value:Save) {
  await page.locator('#sc-import').setInputFiles({name:'phase03-world.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))})
  await page.getByRole('button',{name:new RegExp(value.name)}).click({timeout:9000})
  await expect(canvas(page)).toHaveAttribute('data-chunks','37',{timeout:12000})
}

async function aimBuild(page:Page,z:number) {
  for(let i=0;i<18;i++) {
    const text=(await grid(page).textContent())??'', match=/Build (-?\d+),15,(-?\d+)/.exec(text)
    if(match&&Number(match[2])===z)return Number(match[1])
    const hit=/^(-?\d+),(-?\d+),(-?\d+)/.exec(text), current=match?Number(match[2]):hit?Number(hit[3]):-99
    await hold(page,current<z?'ArrowDown':'ArrowUp',65)
  }
  throw new Error(`Could not aim at build row ${z}. Scanner reads ${await grid(page).textContent()}`)
}
async function shiftColumn(page:Page,target:number,z?:number) {
  for(let attempt=0;attempt<14;attempt++) {
    const x=Number((await grid(page).textContent())?.split(',')[0])
    if(x===target){if(z!==undefined)await aimBuild(page,z);return}
    await hold(page,x<target?'d':'a',Math.abs(x-target)>1?130:85)
  }
  throw new Error(`Could not reach column ${target}. Scanner reads ${await grid(page).textContent()}`)
}

async function pointAtClient(page:Page,x:number,z:number) {
  for(let i=0;i<9;i++) {
    if((await grid(page).textContent())?.startsWith(`${x},15,${z}`))return
    await hold(page,'ArrowUp',53)
  }
  throw new Error(`Could not inspect client at ${x},15,${z}. Scanner reads ${await grid(page).textContent()}`)
}

test('empty sandbox builds a powered client and data conduit, commissions First Request, and saves a blueprint',async({page},info)=>{
  const errors:string[]=[], external:string[]=[]
  page.on('pageerror',error=>errors.push(error.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('request',r=>{if(r.url().startsWith('http')&&!r.url().startsWith('http://127.0.0.1:4180/'))external.push(r.url())})
  await page.setViewportSize(hardware?{width:1280,height:720}:{width:800,height:550})
  await page.goto('/')
  await button(page,'System Design Sandbox').click()
  await expect(page.locator('#sc-locus')).toHaveText('System Design Sandbox')
  await expect(canvas(page)).toHaveAttribute('data-chunks','37')
  await capture(page,info,'01-sandbox.png')
  await page.keyboard.press('n')
  // The only initial structures are the yard and its board. All six infrastructure pieces come from the hotbar.
  await page.keyboard.press('4');const left=await aimBuild(page,-8);await page.keyboard.press('t')
  await page.keyboard.press('5');await shiftColumn(page,left+1,-8);await page.keyboard.press('t')
  await shiftColumn(page,left+2,-8);await page.keyboard.press('t')
  await page.keyboard.press('3');expect(await aimBuild(page,-7)).toBe(left+2);await capture(page,info,'02-building.png');await page.keyboard.press('t')
  await page.keyboard.press('2');await shiftColumn(page,left+1,-7);await page.keyboard.press('t')
  await page.keyboard.press('1');await shiftColumn(page,left,-7);await page.keyboard.press('t')
  await pointAtClient(page,left,-7)
  await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:'Client terminal',exact:true})).toBeVisible()
  await expect(stat(page,'Status')).toHaveText('Online')
  await expect(page.getByText('2 hops',{exact:false})).toBeVisible()
  await button(page,'Patch').click()
  await expect(button(page,'Unpatch')).toBeVisible()
  await button(page,'Network report').click()
  await expect.poll(async()=>Number(await stat(page,'Completed').textContent())).toBeGreaterThan(0)
  await button(page,'Pause simulation').click()
  await expect(button(page,'Single step')).toBeEnabled()
  await button(page,'Single step').click()
  await button(page,'Resume simulation').click()
  await button(page,'8×').click()
  await button(page,'Contracts').click()
  await button(page,'Run commissioning test').click()
  await expect(page.getByText('Passed. Ready to commission.',{exact:false})).toBeVisible({timeout:12000})
  await button(page,'Commission facility').click()
  await expect(page.getByText('Facility commissioned.',{exact:true})).toBeVisible()
  await button(page,'Blueprints').click()
  await page.getByLabel('Blueprint name').fill('Weather desk')
  await button(page,'Store locally').click()
  await expect(page.getByText('Blueprint saved locally.')).toBeVisible()
  const download=page.waitForEvent('download')
  await button(page,'Export blueprint').click()
  const path=await (await download).path()
  const file=await readFile(path)
  const plan=JSON.parse(file.toString()) as {blocks:unknown[];links:unknown[]}
  expect(plan.blocks).toHaveLength(6);expect(plan.links).toHaveLength(1)
  await page.locator('#net-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"version":27}')})
  await expect(page.getByText('Invalid infrastructure blueprint version or size.')).toBeVisible()
  await page.locator('#net-file').setInputFiles({name:'desk.json',mimeType:'application/json',buffer:file})
  await expect(page.getByText('Blueprint validated.')).toBeVisible()
  await page.getByLabel('Anchor X').fill(String(left+6));await page.getByLabel('Anchor Z').fill('-7')
  await button(page,'Build blueprint').click()
  await expect(page.getByText('Blueprint placed.')).toBeVisible()
  await close(page)
  await expect.poll(async()=>Number(await canvas(page).getAttribute('data-packets'))).toBeGreaterThan(0)
  await capture(page,info,'03-live-packets.png')
  await page.keyboard.press('p')
  const saved=await backup(page)
  expect(Object.keys(saved.infrastructure.nodes)).toHaveLength(4)
  expect(saved.infrastructure.links).toHaveLength(2)
  expect(saved.infrastructure.completed.first).toBe(1)
  expect(saved.infrastructure.blueprints[0]?.name).toBe('Weather desk')
  await button(page,'Save & return to menu').click()
  await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
  await page.reload();await button(page,'System Design Sandbox').click()
  await page.keyboard.press('b')
  await expect.poll(async()=>Number(await stat(page,'Completed').textContent())).toBeGreaterThan(0)
  expect(errors).toEqual([]);expect(external).toEqual([])
})

const build=(game:Game,p:Cell,block:B)=>{
  game.save.inventory[0]={item:block,count:64}
  expect(game.place({point:cell(p.x,p.y-1,p.z),normal:cell(0,1,0),block:B.Planks,distance:2}),`build ${key(p)}:${B[block]}`).toBe(true)
}
const aim=(save:Save,p:Cell,from:Cell)=>{
  save.player={...save.player,...from}
  const dx=p.x+.5-from.x,dz=p.z+.5-from.z,dy=p.y+.48-from.y-1.63
  save.yaw=Math.atan2(-dx,-dz);save.pitch=Math.atan2(dy,Math.hypot(dx,dz))
}

function facility(workload:'mixed'|'read heavy'='mixed') {
  const save=createSave('works',714,'Copperwake reliability yard','creative',true)
  const game=new Game(save)
  const at=(x:number,z=-10)=>cell(x,15,z)
  const client=at(7),gateway=at(9),balancer=at(11),compute=at(13),cache=at(15),database=at(17),standby=at(19)
  const queue=at(9,-7),worker=at(11,-7),compute2=at(13,-7), monitor=at(16,-7)
  for(let x=7;x<=19;x++)build(game,at(x,-9),B.DataCable)
  for(const x of [9,11,13,16])build(game,at(x,-8),B.DataCable)
  for(let x=7;x<=19;x++)build(game,at(x,-11),x===8?B.Generator:B.Cable)
  for(let x=9;x<=16;x++)build(game,at(x,-6),x===10?B.Generator:B.Cable)
  for(const [p,b] of [[client,B.Client],[gateway,B.Gateway],[balancer,B.Balancer],[compute,B.Compute],[cache,B.Cache],[database,B.Database],
    [standby,B.Backup],[queue,B.Queue],[worker,B.Worker],[compute2,B.Compute],[monitor,B.Monitor]] as const)build(game,p,b)
  for(const [a,b] of [[client,gateway],[gateway,balancer],[gateway,queue],[balancer,compute],[balancer,compute2],[compute,cache],[compute2,cache],
    [cache,database],[cache,standby],[database,standby],[queue,worker]] as const) expect(game.infrastructure.patch(key(a),key(b),true)).toBe(true)
  const cfg=(p:Cell)=>game.save.infrastructure.nodes[key(p)]!.config
  game.infrastructure.configure(key(client),{...cfg(client),rate:26,workload,keyspace:4,timeout:2200,retries:0})
  game.infrastructure.configure(key(cache),{...cfg(cache),capacity:6,ttl:300,entries:1})
  game.infrastructure.configure(key(database),{...cfg(database),capacity:1,service:380,backlog:1})
  game.infrastructure.configure(key(worker),{...cfg(worker),capacity:1,service:890})
  game.infrastructure.configure(key(queue),{...cfg(queue),backlog:6})
  game.save.inventory[0]={item:B.Planks,count:64}
  game.repair();save.robot.p=cell(16.5,15,-7.5)
  aim(save,cache,cell(15.5,15,-5.05))
  return {save,cache,database,queue,balancer,client,worker,monitor}
}

async function reduceOff(page:Page) {
  await button(page,'Settings').click()
  await page.getByLabel('Reduced motion').uncheck()
  await close(page)
}

test('diagnoses a slow cache and database, changes actual hit rate, and rides through a database outage',async({page},info)=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message))
  await page.setViewportSize(hardware?{width:1280,height:720}:{width:800,height:550})
  await page.goto('/');await reduceOff(page)
  const {save}=facility('read heavy');await load(page,save)
  await page.keyboard.press('n');await page.keyboard.press('b');await button(page,'8×').click();await page.waitForTimeout(1500)
  const initial=Number((await stat(page,'Error rate').textContent())?.replace('%',''))
  expect(initial).toBeGreaterThan(20)
  await close(page);await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:'Cache',exact:true})).toBeVisible()
  await expect(stat(page,'Hits / misses')).toContainText('/')
  await capture(page,info,'05-cache-before.png')
  await page.getByLabel('Cache entries').fill('16');await page.getByLabel('Cache TTL (ms)').fill('20000')
  await button(page,'Apply configuration').click()
  await expect(page.getByText('Configuration applied.')).toBeVisible()
  await button(page,'Network report').click();await button(page,'Reset simulation').click()
  await expect.poll(async()=>Number(await stat(page,'Completed').textContent()),{timeout:12000}).toBeGreaterThan(65)
  const after=Number((await stat(page,'Error rate').textContent())?.replace('%',''))
  expect(after).toBeLessThan(initial-7)
  if(evidence)await writeFile(info.outputPath('cache-comparison.json'),JSON.stringify({initialErrorPercent:initial,tunedErrorPercent:after},null,2)+'\n')
  await button(page,'Machine').click()
  await expect.poll(async()=>Number((await stat(page,'Cache hit ratio').textContent())?.replace('%',''))).toBeGreaterThan(60)
  await capture(page,info,'06-cache-improved.png')
  await close(page)
  // The player walks east to the primary and isolates it from its own physical inspector.
  await shiftColumn(page,17)
  await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:'Database',exact:true})).toBeVisible()
  await button(page,'Isolate machine').click();await expect(stat(page,'Status')).toHaveText('Isolated')
  await capture(page,info,'10-primary-outage.png')
  await button(page,'Network report').click();await page.getByText('Network map and measurements').click()
  const offline=page.getByRole('row').filter({hasText:'Database'}).filter({hasText:'Offline'})
  await expect(offline).toBeVisible()
  const standby=page.getByRole('row').filter({hasText:'Backup node'})
  await expect(standby.getByText(/Reads [1-9]/)).toBeVisible({timeout:11000})
  const during=Number(await stat(page,'Completed').textContent())
  await expect.poll(async()=>Number(await stat(page,'Completed').textContent())).toBeGreaterThan(during+12)
  await button(page,'Machine').click();await button(page,'Restore machine').click();await expect(stat(page,'Status')).toHaveText('Online')
  await capture(page,info,'11-primary-recovery.png')
  expect(errors).toEqual([])
})

test('headed engineering yard shows worker backlog, Axle maintenance and nighttime facility traffic',async({page},info)=>{
  test.skip(!hardware||!evidence,'Headed evidence and frame measurements')
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/')
  const {save,queue,worker,balancer}=facility()
  // Give the investigator a clear line of sight down the conduit floor, past the worker lane.
  save.infrastructure.speed=4;save.time=.76;save.robot.p=cell(14.5,15,-5.5)
  aim(save,worker,cell(11.5,15,-3.8))
  await load(page,save)
  await page.waitForTimeout(1500)
  await page.keyboard.press('n')
  await page.keyboard.press('h');await capture(page,info,'08-nightyard.png');await page.keyboard.press('h')
  await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:'Worker machine'})).toBeVisible()
  await button(page,'Isolate machine').click()
  await button(page,'Send Axle to repair').click()
  await expect(panel(page)).toBeHidden()
  await expect(page.locator('#sc-goal')).toContainText('Creative Lab')
  await page.waitForTimeout(850)
  await capture(page,info,'09-axle-maintenance.png')
  await page.waitForTimeout(1400)
  await page.keyboard.press('p');const repaired=await backup(page)
  expect(repaired.infrastructure.nodes[key(worker)]?.isolated).toBe(false)
  expect(repaired.robot.status).toContain('Worker machine reset')
  await close(page);await shiftColumn(page,9);await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:'Message queue'})).toBeVisible()
  await expect.poll(async()=>Number(await stat(page,'Peak backlog').textContent())).toBeGreaterThan(2)
  await capture(page,info,'07-queue-backlog.png')
  await close(page)
  const metrics=await page.evaluate(async()=>{
    const c=document.querySelector<HTMLCanvasElement>('#voxel-stage canvas')!,gl=c.getContext('webgl2')!,ext=gl.getExtension('WEBGL_debug_renderer_info')
    let last=await new Promise<number>(resolve=>requestAnimationFrame(resolve))
    const values:number[]=[];let maxPackets=0
    for(let i=0;i<160;i++) {const now=await new Promise<number>(resolve=>requestAnimationFrame(resolve));values.push(now-last);last=now;maxPackets=Math.max(maxPackets,Number(c.dataset.packets))}
    values.sort((a,b)=>a-b)
    return {samples:values.length,p50:values[79],p95:values[151],max:values.at(-1),packets:maxPackets,
      renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,canvas:[c.width,c.height],viewport:[innerWidth,innerHeight],calls:Number(c.dataset.calls),triangles:Number(c.dataset.triangles),chunks:Number(c.dataset.chunks)}
  })
  await writeFile(info.outputPath('facility-performance.json'),JSON.stringify(metrics,null,2)+'\n')
  console.log('FACILITY_METRICS',JSON.stringify(metrics))
  expect(metrics.packets).toBeGreaterThan(0)
  expect(repaired.infrastructure.links.some(p=>p.from===key(balancer))).toBe(true)
  expect(repaired.infrastructure.nodes[key(queue)]).toBeTruthy()
})


test('Survival relay board commissions First Request, then the player repairs Traffic Overload',async({page},info)=>{
  await page.setViewportSize(hardware?{width:1280,height:720}:{width:800,height:550})
  await page.goto('/')
  const save=createSave('physical-relay',714,'Alder Relay commissioning','survival'), game=new Game(save)
  for(const [x,z,b] of [[8,-8,B.Client],[9,-8,B.DataCable],[10,-8,B.Compute],[8,-9,B.Generator],[9,-9,B.Cable],[10,-9,B.Cable]] as const)
    build(game,cell(x,15,z),b)
  game.infrastructure.patch('8,15,-8','10,15,-8',true)
  const server=save.infrastructure.nodes['10,15,-8']!
  game.infrastructure.configure('10,15,-8',{...server.config,capacity:1,service:200,backlog:1})
  save.infrastructure.speed=8
  aim(save,facilities.relay.panel,cell(6.5,15,-5.25))
  await load(page,save)
  await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:facilities.relay.name})).toBeVisible()
  await capture(page,info,'12-world-contract.png')
  await button(page,'Run commissioning test').click()
  await expect(page.getByText('Passed. Ready to commission.',{exact:false})).toBeVisible({timeout:12000})
  await button(page,'Commission facility').click()
  await close(page)
  await capture(page,info,'13-restored-relay.png')
  await page.keyboard.press('n');await page.keyboard.press('e')
  await button(page,'Traffic Overload').click();await button(page,'Run commissioning test').click()
  await expect(page.getByText('Targets missed.',{exact:false})).toBeVisible({timeout:12000})
  await button(page,'End test').click();await close(page)
  await shiftColumn(page,10);await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:'Compute server',exact:true})).toBeVisible()
  await page.getByLabel('Concurrent slots').fill('6');await button(page,'Apply configuration').click()
  await close(page);await shiftColumn(page,6);await page.keyboard.press('e')
  await button(page,'Traffic Overload').click();await button(page,'Run commissioning test').click()
  await expect(page.getByText('Passed. Ready to commission.',{exact:false})).toBeVisible({timeout:12000})
  await button(page,'Commission facility').click();await close(page)
  await page.keyboard.press('p')
  const commissioned=await backup(page)
  expect(commissioned.terrain[key(facilities.relay.signal)]).toBe(B.Crystal)
  expect(commissioned.infrastructure.completed.first).toBe(1)
  expect(commissioned.infrastructure.completed.traffic).toBe(1)
})


test('headed balancer inspection shows live dispatch to both physical servers',async({page},info)=>{
  test.skip(!hardware||!evidence,'Headed screenshot evidence')
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/')
  const {save,balancer}=facility()
  save.infrastructure.speed=4
  aim(save,balancer,cell(10.2,15,-4.7))
  await load(page,save)
  await page.keyboard.press('e')
  await expect(page.getByRole('heading',{name:'Load balancer',exact:true})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Traffic distribution'})).toBeVisible()
  await expect(page.locator('[data-net-stats] li')).toHaveCount(2)
  await capture(page,info,'04-balancer-distribution.png')
})
