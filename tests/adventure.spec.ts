import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { pumpPoints, veinPoint } from '../packages/sim/voxel/adventure.ts'
import { B, add, cell, center, key, type Cell } from '../packages/sim/voxel/blocks.ts'
import { createSave, Game, type Save } from '../packages/sim/voxel/game.ts'
import { quantity, store } from '../packages/sim/voxel/items.ts'
import { validateSave } from '../packages/sim/voxel/save.ts'

const hardware=process.env.SYSTEMCRAFT_HARDWARE==='1'
const evidence=process.env.SYSTEMCRAFT_EVIDENCE==='1'
const button=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:typeof name==='string'})
const heading=(page:Page,name:string)=>page.getByRole('heading',{name,exact:true})
const canvas=(page:Page)=>page.locator('#voxel-stage canvas')
const close=(page:Page)=>button(page,'Close panel').click()
const ready=(page:Page)=>expect(canvas(page)).toHaveAttribute('data-chunks','37',{timeout:15000})
async function capture(page:Page,info:TestInfo,name:string) {
  if (!evidence||info.project.name!=='chromium') return
  const session=await page.context().newCDPSession(page)
  try {
    const shot=await session.send('Page.captureScreenshot',{format:'png',fromSurface:true})
    await writeFile(info.outputPath(name),Buffer.from(shot.data,'base64'))
  } finally {await session.detach()}
}
function viewpoint(s:Save,p:Cell,aim:Cell) {
  s.player={...s.player,...p,velocity:0,crouch:false}
  const x=aim.x-p.x,z=aim.z-p.z
  s.yaw=Math.atan2(-x,-z)
  s.pitch=Math.atan2(aim.y-p.y-1.63,Math.hypot(x,z))
}
async function importView(page:Page,s:Save,name:string) {
  s.name=name
  try { validateSave(s) } catch (error) { throw new Error(`Invalid checkpoint ${name} at ${key(s.player)}`,{cause:error}) }
  await page.locator('#sc-import').setInputFiles({name:'coast-journey.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s))})
  await button(page,new RegExp(name)).click({timeout:12000})
  await ready(page)
}
async function saved(page:Page,leave=true): Promise<Save> {
  if (await page.locator('#sc-panel').isVisible()) await close(page)
  await page.keyboard.press('p')
  await expect(heading(page,'Paused')).toBeVisible()
  const event=page.waitForEvent('download')
  await button(page,'Export backup').click()
  const state=JSON.parse(await readFile(await(await event).path(),'utf8')) as Save
  if (leave) {
    await button(page,'Save & return to menu').click()
    await expect(heading(page,'SystemCraft.')).toBeVisible()
  } else await close(page)
  return state
}
async function use(page:Page,label:string) {
  await expect(page.locator('#sc-interact')).toContainText(label)
  await page.keyboard.press('e')
}
function supply(game:Game,item:B,p:Cell) {
  const index=game.save.inventory.findIndex(s=>s?.item===item)
  expect(index).toBeGreaterThanOrEqual(0)
  game.save.selected=index
  const floor=add(p,cell(0,-1,0))
  expect(game.place({point:floor,normal:cell(0,1,0),block:game.terrain.at(floor),distance:2})).toBeTruthy()
}
async function frames(page:Page,info:TestInfo,name='factory-performance.json') {
  if (!hardware) return
  const timing=await page.evaluate(async()=>{
    const canvas=document.querySelector<HTMLCanvasElement>('#voxel-stage canvas')!, gl=canvas.getContext('webgl2')!
    const extension=gl.getExtension('WEBGL_debug_renderer_info')
    let last=await new Promise<number>(r=>requestAnimationFrame(r))
    const values:number[]=[]
    for(let i=0;i<160;i++){const now=await new Promise<number>(r=>requestAnimationFrame(r));values.push(now-last);last=now}
    values.sort((a,b)=>a-b)
    return { samples:values.length,p50:values[80],p95:values[152],max:values.at(-1),canvas:[canvas.width,canvas.height],
      viewport:[innerWidth,innerHeight],renderer:extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):null,calls:Number(canvas.dataset.calls),triangles:Number(canvas.dataset.triangles) }
  })
  await writeFile(info.outputPath(name),JSON.stringify(timing,null,2)+'\n')
}

test('The Silent Network restores the foundry, the Warden, and both relays through first-person play',async({page},info)=>{
  test.setTimeout(155000)
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.setViewportSize(hardware?{width:1280,height:720}:{width:850,height:530})
  await page.goto('/')
  await ready(page)
  await capture(page,info,'01-living-world-menu.png')
  let state=createSave('journey',714,'Coast','survival')
  // Each checkpoint uses the previously exported state. Viewpoints skip the long walks between locations.
  const g=new Game(state)
  store(state.inventory,B.Planks,3);store(state.inventory,'copper',1);expect(g.repair()).toBeTruthy()
  store(state.inventory,B.CampKit,1);store(state.inventory,B.Planks,1)
  supply(g,B.Planks,cell(1,18,5))
  state.selected=state.inventory.findIndex(s=>s?.item===B.CampKit)
  viewpoint(state,cell(1.5,15,7.65),cell(1.5,14.9,5.5))
  await importView(page,state,'Survey Camp')
  await page.keyboard.press('t')
  await use(page,'Rest and set camp')
  await page.keyboard.press('j')
  await expect(heading(page,'Signals Below')).toBeVisible()
  await capture(page,info,'02-technology-journal.png')
  state=await saved(page)
  expect(state.adventure.camp).not.toBeNull()
  if (evidence&&info.project.name==='chromium') {
    const fern=new Game(state).adventure.creatures.find(c=>c.id==='fern')!
    viewpoint(state,cell(3.5,15,7.35),add(fern.p,cell(0,.42,0)))
    await importView(page,state,'Trail Sparkling')
    await capture(page,info,'02a-sparkling.png')
    state=await saved(page)
  }

  const { vault,foundry,warden,marsh,ridge }=g.adventure.sites
  store(state.inventory,B.Crystal,1)
  viewpoint(state,cell(-19.2,9,-6.8),center(vault))
  await importView(page,state,'Lumen Survey')
  await capture(page,info,'03-vault-glitch.png')
  await use(page,'Read terminal')
  await button(page,'Seat Lumen crystal or certified rescue').click()
  state=await saved(page)
  expect(state.adventure.chapter).toBe(2)

  viewpoint(state,add(center(foundry),cell(0,-.5,2.6)),center(foundry))
  await importView(page,state,'Tideworks Survey')
  await use(page,'Read signal desk')
  await button(page,'Take factory kit').click()
  state=await saved(page)
  expect(state.adventure.starter).toBeTruthy()

  const start=new Game(state), drill=add(veinPoint(foundry),cell(0,1,0)), belt=add(drill,cell(1,0,0)), press=add(belt,cell(1,0,0)), locker=add(press,cell(1,0,0))
  const generator=add(drill,cell(0,0,-1)), monitor=add(press,cell(0,1,0))
  for(const [p,id] of [[belt,B.Conveyor],[press,B.Processor],[locker,B.Crate],[generator,B.Generator],[add(belt,cell(0,0,-1)),B.Cable],
    [add(press,cell(0,0,-1)),B.Cable],[add(press,cell(0,1,-1)),B.Cable],[monitor,B.Monitor]] as const) supply(start,id,p)
  viewpoint(state,add(center(drill),cell(0,-.5,2.6)),add(center(drill),cell(0,-.56,0)))
  state.selected=state.inventory.findIndex(s=>s?.item===B.Extractor)
  await importView(page,state,'Foundry Construction')
  await page.keyboard.press('t')
  await use(page,'Inspect Vein drill')
  await page.getByLabel('Output direction').selectOption('0')
  await button(page,'Apply output').click()
  state=await saved(page)
  expect(state.machines[key(drill)]?.output).toBe(0)

  viewpoint(state,add(center(belt),cell(0,-.5,2.3)),add(center(belt),cell(0,-.28,0)))
  await importView(page,state,'Foundry Transfer')
  await use(page,'Inspect Transfer belt')
  await page.getByLabel('Output direction').selectOption('0')
  await button(page,'Apply output').click()
  state=await saved(page)

  viewpoint(state,add(center(press),cell(0,-.5,2.6)),center(press))
  await importView(page,state,'Foundry Automation')
  await use(page,'Inspect Ore press')
  await page.getByLabel('Output direction').selectOption('0')
  await page.getByLabel('Stock target').fill('4')
  await button(page,'Apply output').click()
  await close(page)
  await capture(page,info,'04-working-foundry.png')
  await frames(page,info)
  await expect.poll(async()=>{
    await use(page,'Inspect Ore press')
    const status=await page.locator('.sc-factory p').first().textContent()
    await close(page)
    return status
  },{intervals:[2800,1800,1700,1600,1000],timeout:23000}).toMatch(/^Stock target reached/)
  state=await saved(page)
  expect(state.adventure.shipment).toBeTruthy()
  expect(quantity(state.machines[key(locker)]!.stock,B.Alloy)).toBeGreaterThan(0)

  viewpoint(state,add(center(locker),cell(0,-.5,1.02)),center(locker))
  await importView(page,state,'Foundry Cargo')
  await use(page,'Inspect Cargo locker')
  await page.getByRole('button',{name:/Riveted alloy/}).and(page.locator('[data-scope=cargo-locker]')).click({timeout:7000})
  await page.getByRole('button',{name:/Empty slot/}).and(page.locator('[data-scope=bag]')).first().click({timeout:7000})
  state=await saved(page)
  expect(quantity(state.inventory,B.Alloy)).toBeGreaterThan(0)
  const work=new Game(state)
  // Let the placed and configured factory finish the gear needed at all three installations.
  for(let i=0;i<240;i++)work.tick(.05)
  viewpoint(state,add(center(foundry),cell(0,-.5,2.6)),center(foundry))
  await importView(page,state,'Foundry Commissioning')
  await use(page,'Read signal desk')
  await button(page,'Commission foundry').click()
  await close(page)
  await capture(page,info,'05-restored-foundry.png')
  state=await saved(page)
  expect(state.adventure.chapter).toBe(3)

  const [left,right]=pumpPoints(warden)
  const lookAtWarden=add(center(warden),cell(0,1,-2.25))
  if (evidence&&info.project.name==='chromium') {
    viewpoint(state,add(center(warden),cell(1.6,-.5,-.2)),lookAtWarden)
    await importView(page,state,'Warden Charge')
    await expect(page.locator('#sc-notices')).toContainText('Warden charging',{timeout:15000})
    await capture(page,info,'05a-warden-charge.png')
    state=await saved(page)
  }
  const take=new Game(state), produced=take.save.machines[key(locker)]!.stock[0]
  expect(produced?.item).toBe(B.Alloy)
  if (produced) {
    produced.count=store(state.inventory,produced.item,produced.count)
    if (!produced.count) take.save.machines[key(locker)]!.stock[0]=null
  }
  expect(quantity(state.inventory,B.Alloy)).toBeGreaterThanOrEqual(3)
  viewpoint(state,add(center(left),cell(.7,-.5,1.5)),center(left))
  await importView(page,state,'Spillway Coolant')
  await use(page,'Read signal desk')
  await button(page,'Start coolant pump').click()
  state=await saved(page)

  viewpoint(state,add(center(right),cell(-1,-.5,1.75)),center(right))
  state.robot.p=add(center(right),cell(-1,-.5,1))
  await importView(page,state,'Spillway Surge Shunt')
  await use(page,'Read signal desk')
  await button(page,'Send Axle to restore station').click()
  await expect(page.locator('#sc-goal')).toContainText('Spillway station restored')
  await capture(page,info,'06-axle-spillway.png')
  state=await saved(page)
  expect(state.adventure.pumps).toBe(3)

  viewpoint(state,add(center(warden),cell(1.6,-.5,-.2)),lookAtWarden)
  await importView(page,state,'Broken Guardian')
  await capture(page,info,'07-broken-warden.png')
  state=await saved(page)
  viewpoint(state,add(center(warden),cell(0,-.5,2)),center(warden))
  await importView(page,state,'Spillway Control')
  await use(page,'Read signal desk')
  await button(page,'Restore Warden · 1 alloy').click()
  state=await saved(page)
  expect(state.adventure.chapter).toBe(4)
  viewpoint(state,add(center(warden),cell(1.6,-.5,-.2)),lookAtWarden)
  if (evidence&&info.project.name==='chromium') {
    await importView(page,state,'Restored Guardian')
    await capture(page,info,'08-restored-warden.png')
    state=await saved(page)
  }

  for (const [id,point] of [['Reedwatch',marsh],['Alder Crown',ridge]] as const) {
    viewpoint(state,add(center(point),cell(0,-.5,1.7)),center(point))
    await importView(page,state,`${id} Survey`)
    await use(page,'Read signal desk')
    await button(page,'Reconnect relay · 1 alloy').click()
    if (id==='Reedwatch') state=await saved(page)
  }
  await button(page,'Travel to Reedwatch').click()
  await expect(page.locator('#sc-locus')).toHaveText('Reedwatch')
  await page.keyboard.press('j')
  await expect(heading(page,'The coast answers')).toBeVisible()
  await capture(page,info,'09-completed-campaign.png')
  state=await saved(page,false)
  expect(state.adventure.chapter).toBe(5)
  await page.reload()
  await button(page,'Continue World').click()
  await button(page,/Alder Crown Survey/).click()
  await page.keyboard.press('j')
  await expect(heading(page,'The coast answers')).toBeVisible()
  expect(errors).toEqual([])
})

test('a migrated expedition and the Copperwake Workshop cold-reload offline',async({page,context})=>{
  const external:string[]=[]
  page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4180/')&&r.url().startsWith('http'))external.push(r.url())})
  await page.setViewportSize({width:800,height:540})
  await page.goto('/')
  await expect(page.locator('#sc-offline')).toBeVisible({timeout:10000})
  const legacy=JSON.parse(gunzipSync(await readFile('tests/fixtures/phase03-save.json.gz')).toString('utf8')) as Save
  await importView(page,legacy,'Migrated Coast')
  await page.keyboard.press('j')
  await button(page,'Open coastal survey').click()
  await expect(heading(page,'The First Spark')).toBeVisible()
  await page.getByLabel('Survival difficulty').selectOption('hard')
  const migrated=await saved(page)
  expect(migrated.adventure.difficulty).toBe('hard')
  expect(migrated.terrain['2,15,7']).toBe(B.Planks)
  expect(migrated.engineering.completed.bfs).toBeDefined()
  expect(migrated.infrastructure.completed.first).toBe(1)
  await context.setOffline(true)
  await page.reload()
  await button(page,'Continue World').click()
  await button(page,/Migrated Coast/).click()
  await page.keyboard.press('j')
  await expect(page.getByLabel('Survival difficulty')).toHaveValue('hard')
  await page.goto('/?workshop=1')
  await expect(page.getByRole('link',{name:/Alder Coast/i})).toBeVisible()
  expect(external).toEqual([])
})

test('the expedition journal fits a narrow viewport and exposes keyboard focus and progress',async({page})=>{
  await page.setViewportSize({width:430,height:730})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  const play=button(page,'Play')
  await play.focus()
  await expect(play).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('combobox',{name:/^Difficulty/}).selectOption('peaceful',{timeout:7000})
  await button(page,'Enter world').click()
  await expect(page.locator('#sc-vitals')).toHaveText('Peaceful')
  await page.keyboard.press('j')
  const dialog=page.getByRole('dialog',{name:'Field journal'})
  await expect(dialog).toHaveAccessibleName('Field journal')
  await expect(dialog.getByRole('heading',{name:'Technology'})).toBeVisible()
  await expect(dialog.locator('[aria-current=step]')).toContainText('The First Spark')
  const fits=await dialog.evaluate(el=>el.clientWidth>=el.scrollWidth)
  expect(fits).toBe(true)
  const closeButton=dialog.getByRole('button',{name:'Close panel'})
  await closeButton.focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await page.keyboard.press('p')
  await button(page,'Settings').click()
  await expect(page.getByLabel('Reduced motion')).toBeChecked()
})

test('an aborted storage write preserves the saved world and allows session export',async({page})=>{
  await page.goto('/')
  await button(page,'Play').click()
  await button(page,'Enter world').click()
  await expect(page.locator('#sc-save')).toHaveText('Saved locally')
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(value,key) {
      const request=put.call(this,value,key)
      if (typeof key==='string'&&key.startsWith('voxel/world/')) this.transaction.abort()
      return request
    }
  })
  await page.keyboard.down('ArrowDown')
  await page.waitForTimeout(300)
  await page.keyboard.up('ArrowDown')
  await page.keyboard.press('p')
  await expect(page.locator('#sc-save')).toHaveText('Save failed')
  const event=page.waitForEvent('download')
  await button(page,'Export backup').click()
  const latest=JSON.parse(await readFile(await(await event).path(),'utf8')) as Save
  expect(latest.pitch).toBeLessThan(-.10)
  await page.reload()
  await button(page,'Continue World').click()
  await button(page,/Alder Coast/).click()
  expect((await saved(page,false)).pitch).toBeCloseTo(-.065)
})

test('headed downpour renders the charging Warden while sampling frame cadence',async({page,browserName},info)=>{
  test.skip(!hardware||browserName!=='chromium','Local integrated GPU evidence')
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/')
  const state=createSave('storm',714,'Storm','survival'), {warden}=new Game(state).adventure.sites
  Object.assign(state.adventure,{ticks:1328,chapter:3,starter:true,shipment:true})
  viewpoint(state,add(center(warden),cell(1.6,-.5,-.2)),add(center(warden),cell(0,1,-2.25)))
  await importView(page,state,'Spillway Squall')
  await expect(page.locator('#sc-vitals')).toContainText('Squall')
  await expect(page.locator('#sc-notices')).toContainText('Warden charging')
  await capture(page,info,'warden-squall.png')
  await frames(page,info,'squall-performance.json')
})
