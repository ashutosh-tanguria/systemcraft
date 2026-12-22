import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { B, cell } from '../packages/sim/voxel/blocks.ts'
import { createSave, Game, type Save } from '../packages/sim/voxel/game.ts'
import { quantity } from '../packages/sim/voxel/items.ts'

const evidence = process.env.SYSTEMCRAFT_EVIDENCE === '1'
const hardware = process.env.SYSTEMCRAFT_HARDWARE === '1'
const canvas = (page: Page) => page.locator('#voxel-stage canvas')
const dialog = (page: Page) => page.locator('#sc-panel')
const button = (page: Page,name: string|RegExp) => page.getByRole('button',{name,exact:typeof name==='string'})
const seconds = (page: Page,n: number) => page.waitForTimeout(n*1000)
async function screen(page: Page,info: TestInfo,name: string) {
  if (!evidence || info.project.name!=='chromium') return
  const session=await page.context().newCDPSession(page)
  try {
    const result=await session.send('Page.captureScreenshot',{format:'png',fromSurface:true})
    await writeFile(info.outputPath(name),Buffer.from(result.data,'base64'))
  } finally { await session.detach() }
}
async function lockLook(page: Page) {
  if (!await page.evaluate(()=>!!document.pointerLockElement)) await button(page,/Click to look/).click()
  await page.waitForFunction(()=>!!document.pointerLockElement,undefined,{timeout:10000})
  await seconds(page,.19)
}
async function pause(page: Page) {
  await page.keyboard.press('Escape')
  if(hardware) {
    try { await expect(dialog(page)).toBeVisible({timeout:700}) }
    catch { await page.keyboard.press('p') }
  }
  await expect(dialog(page)).toBeVisible()
  await expect(page.getByRole('heading',{name:'Paused'})).toBeVisible()
}
async function resume(page: Page) {
  await button(page,'Resume').click()
  await expect(dialog(page)).toBeHidden()
  await page.waitForFunction(()=>!document.pointerLockElement)
}
async function backup(page: Page): Promise<Save> {
  const download=page.waitForEvent('download')
  await button(page,'Export backup').click()
  return JSON.parse(await readFile(await (await download).path(),'utf8')) as Save
}
async function load(page: Page,value: Save) {
  await page.locator('#sc-import').setInputFiles({
    name:'SystemCraft-fixture.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(value)),
  })
  await button(page,new RegExp(value.name)).click({timeout:9000})
  await expect(page.locator('#sc-hud')).toBeVisible()
  await expect(canvas(page)).toHaveAttribute('data-chunks',/^[1-9]\d?$/)
}
async function keyFor(page: Page,key: string,n: number) {
  await page.keyboard.down(key);await seconds(page,n);await page.keyboard.up(key)
}
async function stable(page: Page) {
  await expect(canvas(page)).toHaveAttribute('data-chunks','37',{timeout:15000})
}
const renderErrors = (page: Page) => {
  const errors: string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
  return errors
}

test('voxel expedition starts, captures first-person input, moves, jumps, pauses, adjusts graphics and reloads',async({page,browserName},info)=>{
  const errors=renderErrors(page)
  const external: string[]=[]
  page.on('request',r=>{if(r.url().startsWith('http')&&!r.url().startsWith('http://127.0.0.1:4180/'))external.push(r.url())})
  await page.setViewportSize(hardware?{width:1280,height:720}:{width:760,height:460})
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
  await expect(page.locator('#voxel-stage')).toHaveAttribute('data-view','3d')
  await stable(page)
  await screen(page,info,'01-menu.png')
  await button(page,'Play').click()
  await expect(page.getByLabel('Seed')).toHaveValue('714')
  await button(page,'Enter world').click()
  await expect(page.locator('#sc-hud')).toBeVisible()
  if(!hardware) await lockLook(page)
  await stable(page)
  await screen(page,info,'02-first-person-forest.png')
  if (hardware && browserName==='chromium') {
    const timing=await page.evaluate(async()=>{
      const take=async(n:number)=>{
        let last=await new Promise<number>(r=>requestAnimationFrame(r))
        const times: number[]=[]
        for(let i=0;i<n;i++){const now=await new Promise<number>(r=>requestAnimationFrame(r));times.push(now-last);last=now}
        times.sort((a,b)=>a-b)
        return {samples:n,p50:times[Math.floor(n*.5)],p95:times[Math.floor(n*.95)],max:times[n-1]}
      }
      const c=document.querySelector<HTMLCanvasElement>('#voxel-stage canvas')!
      const gl=c.getContext('webgl2')!, ext=gl.getExtension('WEBGL_debug_renderer_info')
      return { idle:await take(120), fpsHardware:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,
        canvas:[c.width,c.height],viewport:[innerWidth,innerHeight],calls:Number(c.dataset.calls),triangles:Number(c.dataset.triangles),chunks:Number(c.dataset.chunks) }
    })
    const walking=page.evaluate(async()=>{
      let last=await new Promise<number>(r=>requestAnimationFrame(r))
      const times:number[]=[]
      for(let i=0;i<100;i++){const now=await new Promise<number>(r=>requestAnimationFrame(r));times.push(now-last);last=now}
      times.sort((a,b)=>a-b)
      return {samples:times.length,p50:times[50],p95:times[95],max:times.at(-1)}
    })
    await keyFor(page,'w',1.5)
    const metrics={...timing,walking:await walking}
    await writeFile(info.outputPath('performance.json'),JSON.stringify(metrics,null,2))
    console.log('VOXEL_METRICS',JSON.stringify(metrics))
    await page.keyboard.down('s');await seconds(page,1.3);await page.keyboard.up('s')
  }
  await keyFor(page,'w',.7)
  if (hardware) await keyFor(page,'ArrowLeft',.08)
  await pause(page)
  const moved=await backup(page)
  expect(moved.player.z).toBeLessThan(8)
  if (hardware && browserName==='chromium') expect(Math.abs(moved.yaw)).toBeGreaterThan(.03)
  await resume(page)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await seconds(page,.55)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await keyFor(page,'ArrowRight',.32)
  await page.keyboard.press('F5')
  await page.keyboard.press('h')
  await expect(page.locator('#sc-hud')).toBeHidden()
  await page.keyboard.press('h')
  await pause(page)
  const turned=await backup(page)
  expect(turned.player.z).toBeLessThan(moved.player.z-.8)
  expect(Math.abs(turned.yaw-moved.yaw)).toBeGreaterThan(.12)
  await resume(page)
  await page.keyboard.down('Space')
  await page.evaluate(async()=>{
    for(let i=0;i<4;i++) await new Promise<number>(resolve=>requestAnimationFrame(resolve))
  })
  await page.keyboard.up('Space')
  await pause(page)
  expect((await backup(page)).player.y).toBeGreaterThan(15.28)
  await button(page,'Settings').click()
  await page.getByLabel('Graphics').selectOption('high')
  await page.getByLabel('Graphics').selectOption('medium')
  await page.getByLabel('Graphics').selectOption('low')
  await page.getByLabel('View bobbing').uncheck()
  await button(page,'Close panel').click()
  await pause(page)
  await button(page,'Save & return to menu').click()
  await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
  await page.reload()
  await button(page,'Continue World').click()
  await button(page,/Alder Coast/).click()
  await expect(page.locator('#sc-locus')).toContainText('Alder Coast')
  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('first-person sprint stops at a solid wall and crouching lowers the player',async({page})=>{
  await page.setViewportSize({width:760,height:460})
  await page.goto('/')
  const s=createSave('collision',714,'Trail Wall','survival')
  for(let x=-1;x<=1;x++) for(let y=15;y<=16;y++) s.terrain[`${x},${y},5`]=B.Brick
  await load(page,s)
  await page.keyboard.down('Shift')
  await keyFor(page,'w',1.2)
  await page.keyboard.up('Shift')
  await page.keyboard.down('Control')
  await page.evaluate(async()=>{
    for(let i=0;i<4;i++) await new Promise<number>(resolve=>requestAnimationFrame(resolve))
  })
  await pause(page)
  await page.keyboard.up('Control')
  const record=await backup(page)
  expect(record.player.z).toBeGreaterThanOrEqual(6.288)
  expect(record.player.z).toBeLessThan(6.42)
  expect(record.player.crouch).toBe(true)
})

test('voxel mining yields a pickup, drag-and-drop crafting supplies a placed block and restores its backup',async({page},info)=>{
  const errors=renderErrors(page)
  await page.setViewportSize(hardware?{width:1040,height:590}:{width:770,height:490})
  await page.goto('/')
  const s=createSave('mining',714,'Mining Run','survival')
  s.player={...s.player,z:7.25}
  s.pitch=-.33
  s.terrain['0,15,5']=B.Log
  await load(page,s)
  await expect(page.locator('#sc-target')).toHaveText('Alder log')
  await page.keyboard.down('r')
  await expect(page.locator('#sc-mining')).toBeVisible()
  if (evidence && info.project.name==='chromium') await page.waitForFunction(()=>document.querySelector<HTMLProgressElement>('#sc-mining')!.value>.32)
  await screen(page,info,'05-mining.png')
  await expect(page.locator('#sc-item')).toHaveText('Alder log',{timeout:6000})
  await page.keyboard.up('r')
  await page.keyboard.press('p')
  await expect(page.getByRole('heading',{name:'Paused'})).toBeVisible()
  const mined=await backup(page)
  expect(new Game(mined).terrain.get(0,15,5)).toBe(B.Air)
  await resume(page)
  await page.keyboard.press('i')
  await expect(page.getByRole('heading',{name:'Backpack'})).toBeVisible()
  await screen(page,info,'06-inventory.png')
  await button(page,/Saw planks/).filter({hasNotText:'pine'}).click()
  const first=page.locator('[data-scope=bag][data-slot="0"]'),second=page.locator('[data-scope=bag][data-slot="1"]')
  await expect(first).toHaveAccessibleName(/Planks, 4/)
  await first.dragTo(second)
  await expect(second).toHaveAccessibleName(/Planks, 4/)
  await button(page,'Close panel').click()
  await page.keyboard.press('2')
  await expect(page.locator('#sc-item')).toHaveText('Planks')
  await keyFor(page,'ArrowDown',.17)
  await expect(page.locator('#sc-target')).toHaveText(/Gravel|Sod|Dirt/)
  await page.keyboard.press('t')
  await expect(page.locator('#sc-hotbar [aria-current=true] .sc-count')).toHaveText('3')
  await pause(page)
  const after=await backup(page)
  expect(Object.entries(after.terrain).some(([id,block])=>block===B.Planks&&mined.terrain[id]!==B.Planks)).toBe(true)
  expect(quantity(after.inventory,B.Planks)).toBe(3)
  await button(page,'Save & return to menu').click()
  await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
  await page.reload()
  await button(page,'Continue World').click()
  await button(page,/Mining Run/).click()
  await expect(page.locator('#sc-item')).toHaveText('Planks')
  await pause(page)
  expect((await backup(page)).terrain).toEqual(after.terrain)
  expect(errors).toEqual([])
})

test('Axle repairs and physically gathers wood, then a placed cable powers the station',async({page},info)=>{
  const errors=renderErrors(page)
  await page.setViewportSize(hardware?{width:1040,height:590}:{width:770,height:490})
  await page.goto('/')
  const s=createSave('automation',714,'Axle Run','survival')
  s.player={...s.player,x:.5,y:15,z:-15.1}
  s.pitch=-.36
  s.inventory[0]={item:B.Planks,count:2}
  s.inventory[1]={item:'copper',count:1}
  s.terrain['-1,15,-19']=B.Log
  await load(page,s)
  await expect(page.locator('#sc-interact')).toContainText('Inspect Axle')
  await page.keyboard.press('e')
  await button(page,'Repair Axle').click()
  await button(page,'Close panel').click()
  await expect(page.locator('#sc-interact')).toContainText('Axle commands')
  await page.keyboard.press('h')
  await screen(page,info,'08-axle.png')
  await page.keyboard.press('h')
  await page.keyboard.press('e')
  await expect(button(page,'Gather wood')).toBeVisible({timeout:4500})
  await button(page,'Gather wood').click()
  await button(page,'Run commands').click()
  await expect(page.locator('#sc-goal')).toContainText('Wood collected',{timeout:18000})
  await pause(page)
  const after=await backup(page)
  expect(after.robot.repaired).toBe(true)
  expect(after.robot.p).not.toEqual(s.robot.p)
  expect(quantity(after.robot.cargo,B.Log)+quantity(after.robot.cargo,B.Pine)).toBe(1)
  await button(page,'Save & return to menu').click()
  await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
  const p=createSave('circuit',714,'Powered Relay','creative')
  p.player={...p.player,x:2.5,y:15,z:-13.04}
  p.pitch=-.45
  p.selected=4
  await load(page,p)
  await expect(page.locator('#sc-target')).toHaveText('Planks')
  await page.keyboard.press('t')
  await expect(page.locator('#sc-notices')).toContainText('Power connected')
  await page.keyboard.press('h')
  await screen(page,info,'09-powered-relay.png')
  await page.keyboard.press('u')
  await pause(page)
  expect((await backup(page)).terrain['2,15,-17']).toBeUndefined()
  expect(errors).toEqual([])
})

test('creative is accessible from the menu and the old workshop remains available without WebGL',async({page})=>{
  await page.goto('/')
  await button(page,'Creative Mode').click()
  await button(page,'Enter Creative Mode').click()
  await expect(page.locator('#sc-goal')).toHaveText('Creative')
  await page.keyboard.press('i')
  await expect(page.getByRole('heading',{name:'Block palette'})).toBeVisible()
  await button(page,'Terrain').click()
  await button(page,'Give Lumen crystal').click()
  await button(page,'Close panel').click()
  await expect(page.locator('#sc-item')).toHaveText('Lumen crystal')
  await page.addInitScript(()=>{
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext,{
      apply(fn,self,args:unknown[]){return args[0]==='webgl2'?null:Reflect.apply(fn,self,args)},
    })
  })
  await page.goto('/')
  await expect(page.locator('#voxel-stage')).toHaveAttribute('data-view','fallback')
  await page.getByRole('link',{name:/Copperwake Workshop/}).click()
  await expect(page.locator('#stage')).toHaveAttribute('data-view','2d')
})

test('capture the coast, cave, shelter and night world from validated local saves',async({page},info)=>{
  test.skip(!evidence||info.project.name!=='chromium','Optional release screenshot run')
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/')
  const scene=async(name:string,point:[number,number,number],yaw:number,pitch:number,file:string,time=.39,fixture?:Save)=>{
    const s=fixture??createSave('evidence',714,name,'creative')
    s.name=name
    s.player={...s.player,...cell(...point)}
    s.yaw=yaw;s.pitch=pitch;s.time=time
    await load(page,s);await stable(page)
    await page.keyboard.press('h')
    await seconds(page,.36)
    await screen(page,info,file)
    await pause(page)
    await button(page,'Save & return to menu').click()
    await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
  }
  await scene('Harbor Vista',[52.5,13,-15.5],1.47,-.06,'03-coast.png')
  await scene('Lumen Vault',[-16.5,9,-5.2],1.11,-.04,'04-cave.png',.20)
  const design=createSave('shelter',714,'Trail Shelter','creative'), g=new Game(design)
  const set=(x:number,y:number,z:number,id:B)=>{
    design.inventory[0]={item:id,count:64}
    const p=cell(x,y,z)
    if (g.terrain.at(p)!==B.Air) return
    if (!g.place({point:cell(x,y-1,z),normal:cell(0,1,0),block:B.Stone,distance:2})) throw new Error('Could not place shelter block')
  }
  for(let z=-4;z<=1;z++)for(let x=-1;x<=4;x++){
    for(let y=15;y<=18;y++){
      const wall=x===-1||x===4||z===-4||z===1
      if(y===18||wall&&!(z===1&&x===1&&y<17))
        set(x,y,z,y===18?B.Planks:y===16&&wall&&x!==-1&&x!==4&&x!==1?B.Glass:B.Brick)
    }
    if(z>=-3&&z<=0&&x>=0&&x<=3)set(x,19,z,B.Alloy)
  }
  set(-1,19,-4,B.Torch);set(4,19,1,B.Torch);set(2,15,0,B.Lamp)
  set(2,15,-1,B.Cable);set(2,15,-2,B.Generator);set(-1,17,2,B.Torch);set(4,17,2,B.Torch)
  await scene('Trail Shelter',[3.2,15,8.5],.30,.04,'07-shelter.png',.33,structuredClone(design))
  await scene('Night at the Shelter',[3.2,15,8.5],.30,.083,'10-night.png',.75,structuredClone(design))
})

test('timed first expedition repairs Axle with resources mined from a new Survival world', async ({page,browserName},info) => {
  test.skip(!hardware || browserName !== 'chromium','Timed on the local integrated GPU')
  test.setTimeout(150_000)
  const errors=renderErrors(page)
  const milestones: Record<string,number>={}
  await page.setViewportSize({width:1280,height:720})
  await page.goto('/')
  await button(page,'Play').click()
  await button(page,'Enter world').click()
  const start=Date.now()
  const mark=(name: string)=>{milestones[name]=Date.now()-start}
  const read=async()=>{
    await page.keyboard.press('p')
    await expect(page.getByRole('heading',{name:'Paused'})).toBeVisible()
    const state=await backup(page)
    await resume(page)
    return state
  }
  async function aim(x: number,y: number,z: number,current?: Save) {
    const s=current??await read()
    const dx=x-s.player.x,dy=y-s.player.y-1.63,dz=z-s.player.z
    const yaw=Math.atan2(-dx,-dz)-s.yaw
    const pitch=Math.atan2(dy,Math.hypot(dx,dz))-s.pitch
    const turn=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    if(Math.abs(turn)>.02) await keyFor(page,turn>0?'ArrowLeft':'ArrowRight',Math.abs(turn)/1.72)
    if(Math.abs(pitch)>.02) await keyFor(page,pitch>0?'ArrowUp':'ArrowDown',Math.abs(pitch)/1.25)
    return s
  }
  async function move(x: number,z: number) {
    // A VM frame can arrive late on the shared laptop. Recheck the actual position before aiming again.
    for(let i=0;i<6;i++) {
      const s=await read()
      const dx=x-s.player.x,dz=z-s.player.z
      if(Math.hypot(dx,dz)<.18) return
      await aim(x,s.player.y+1.63,z,s)
      await keyFor(page,'w',Math.hypot(dx,dz)/4.25)
    }
    const s=await read()
    expect(Math.hypot(x-s.player.x,z-s.player.z)).toBeLessThan(.45)
  }
  await move(-3.5,6.5)
  await aim(-3.5,15.55,5.5)
  await expect(page.locator('#sc-target')).toHaveText('Alder log')
  await page.keyboard.down('r')
  await expect(page.locator('#sc-notices')).toContainText('Alder log')
  await page.keyboard.up('r')
  mark('wood')
  await page.keyboard.press('i')
  await button(page,/^Saw planks/).click()
  await button(page,'Close panel').click()
  mark('planks')
  await move(.5,6.5)
  await move(.5,-2.5)
  await move(-4.5,-2.5)
  await move(-3.65,-3.25)
  await aim(-3.5,15.76,-4.55)
  await expect(page.locator('#sc-target')).toContainText('Copper')
  await page.keyboard.down('r')
  await expect(page.locator('#sc-notices')).toContainText('Copper')
  await page.keyboard.up('r')
  mark('copper')
  await move(-4.5,-2.5)
  await move(.5,-2.5)
  const frames=page.evaluate(async()=>{
    const times: number[]=[]
    let last=await new Promise<number>(r=>requestAnimationFrame(r))
    for(let i=0;i<160;i++){const now=await new Promise<number>(r=>requestAnimationFrame(r));times.push(now-last);last=now}
    times.sort((a,b)=>a-b)
    return {samples:times.length,p50:times[80],p95:times[152],max:times.at(-1)}
  })
  await move(.5,-15.35)
  mark('relay')
  await aim(.5,15.55,-17.5)
  await expect(page.locator('#sc-interact')).toContainText('Inspect Axle')
  await page.keyboard.press('e')
  await button(page,'Repair Axle').click()
  await expect(button(page,'Gather wood')).toBeVisible()
  mark('repair')
  await button(page,'Close panel').click()
  await screen(page,info,'onboarding-axle.png')
  expect((await read()).robot.repaired).toBe(true)
  const metrics={milestonesMilliseconds:milestones,relayJourneyFrames:await frames}
  await writeFile(info.outputPath('onboarding.json'),JSON.stringify(metrics,null,2)+'\n')
  console.log('ONBOARDING',JSON.stringify(metrics))
  expect(errors).toEqual([])
})

test('a Lumen terminal runs FieldScript, animates the valid rescue route and reloads its world changes',async({page},info)=>{
  const errors=renderErrors(page)
  await page.setViewportSize(hardware?{width:1280,height:720}:{width:875,height:590})
  await page.goto('/')
  const s=createSave('vault-mission',714,'Lumen Survey','survival')
  s.player={...s.player,x:-21.5,y:9,z:-5.65}
  s.pitch=-.55
  await load(page,s)
  await expect(page.locator('#sc-interact')).toContainText('Read terminal')
  await page.keyboard.press('e')
  await button(page,/The Missing Surveyor/).click()
  await expect(page.getByRole('heading',{name:'The Missing Surveyor'})).toBeVisible()
  const editor=page.getByRole('textbox',{name:'FieldScript source'})
  await editor.fill('loop:\ngoto loop')
  await button(page,'Run tests').click()
  await expect(page.locator('.field-verdict')).toContainText('instruction limit')
  await expect(button(page,'Apply to world')).toBeDisabled()
  await button(page,'Reset starter').click()
  await expect(editor).toHaveValue(/let w = input/)
  await page.locator('summary').filter({hasText:/^Hint$/}).click()
  await button(page,'Load guided BFS').click()
  await button(page,'Run tests').click()
  await expect(page.locator('.field-status')).toContainText('4 of 4')
  await button(page,'Next step').click()
  await expect(page.locator('[data-field-step]')).toContainText('Step 2')
  await page.getByLabel('Trace position').press('End')
  await expect(page.locator('[data-field-step]')).toContainText('finish 6')
  await dialog(page).evaluate(el=>{el.scrollTop=0})
  await screen(page,info,'01-rescue-editor.png')
  await button(page,'Apply to world').click()
  const timing=hardware?page.evaluate(async()=>{
    const times:number[]=[]
    let last=await new Promise<number>(r=>requestAnimationFrame(r))
    for(let i=0;i<120;i++){const now=await new Promise<number>(r=>requestAnimationFrame(r));times.push(now-last);last=now}
    times.sort((a,b)=>a-b)
    const c=document.querySelector<HTMLCanvasElement>('#voxel-stage canvas')!
    return {samples:times.length,p50:times[60],p95:times[114],max:times.at(-1),
      canvas:[c.width,c.height],calls:Number(c.dataset.calls),triangles:Number(c.dataset.triangles),chunks:Number(c.dataset.chunks)}
  }):undefined
  await expect(page.locator('#sc-notices')).toContainText('Controller restored')
  await expect(canvas(page)).toHaveAttribute('data-courier-tile','15')
  if(timing) await writeFile(info.outputPath('rescue-performance.json'),JSON.stringify(await timing,null,2)+'\n')
  await pause(page)
  const restored=await backup(page)
  expect(restored.terrain['-32,9,-9']).toBe(B.Air)
  expect(restored.engineering.completed.bfs?.route).toEqual([0,4,8,9,10,14,15])
  expect(quantity(restored.inventory,'iron')).toBe(3)
  await button(page,'Save & return to menu').click()
  await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
  await page.reload()
  await button(page,'Continue World').click()
  await button(page,/Lumen Survey/).click()
  await expect(page.locator('#sc-interact')).toContainText('Read terminal')
  await page.keyboard.press('e')
  await expect(button(page,/The Missing Surveyor/)).toContainText('Restored')
  await button(page,/The Missing Surveyor/).click()
  await button(page,'Generate replay').click()
  await expect(page.getByLabel('Test case').locator('option:checked')).toHaveText(/Generated survey 1/)
  if(hardware) {
    await button(page,'Close panel').click()
    await pause(page)
    await button(page,'Save & return to menu').click()
    await expect(page.getByRole('heading',{name:'SystemCraft.'})).toBeVisible()
    const vista={...restored,id:'vault-vista',name:'Lumen Annex Vista',player:{...restored.player,x:-27.65,y:9,z:-9.33},yaw:2.57,pitch:-.48}
    await load(page,vista)
    await page.keyboard.press('h')
    await stable(page)
    await screen(page,info,'02-rescue-dungeon.png')
  }
  expect(errors).toEqual([])
})

test('Axle builds visual blocks, rejects invalid code and delivers cargo after a scripted route',async({page},info)=>{
  const errors=renderErrors(page)
  await page.setViewportSize(hardware?{width:1280,height:720}:{width:875,height:590})
  await page.goto('/')
  const s=createSave('runner',714,'Axle Field Controller','survival')
  s.player={...s.player,x:.5,y:15,z:-15.1}
  s.pitch=-.36
  Object.assign(s.robot,{repaired:true,battery:70,status:'Standing by'})
  s.terrain['-1,15,-19']=B.Log
  s.terrain['-1,15,-18']=B.Brick
  await load(page,s)
  await expect(page.locator('#sc-interact')).toContainText('Axle commands')
  await page.keyboard.press('e')
  await button(page,'Logic blocks').click()
  await button(page,'+ Wait').click()
  await button(page,'+ Gather wood').click()
  await button(page,'Move Gather wood up').click()
  await expect(page.locator('.field-orders li').first()).toContainText('Gather wood')
  await button(page,'Remove Wait').click()
  await button(page,'+ Deliver').click()
  await screen(page,info,'03-axle-blocks.png')
  await button(page,'Command queue').click()
  await button(page,'FieldScript').click()
  const code=page.getByRole('textbox',{name:'FieldScript source'})
  await code.fill('emit waypoint 33000, 15, -4')
  await button(page,'Build orders').click()
  await expect(page.locator('.field-status')).toContainText('outside the world')
  await expect(button(page,'Dispatch plan')).toBeDisabled()
  await code.fill('emit gather\nemit deliver\nreturn 0')
  await button(page,'Build orders').click()
  await expect(page.locator('.field-status')).toContainText('2 orders prepared')
  await button(page,'Next step').click()
  await expect(page.locator('[data-field-step]')).toContainText('order deliver')
  await screen(page,info,'04-axle-code.png')
  await button(page,'Dispatch plan').click()
  await expect(page.locator('#sc-goal')).toContainText('Delivered to base locker',{timeout:22000})
  await pause(page)
  const loaded=await backup(page)
  const stock=loaded.machines['-3,15,-17']!.stock
  expect(quantity(stock,B.Log)+quantity(stock,B.Pine)).toBe(1)
  expect(loaded.robot.cursor).toBe(2)
  expect(loaded.robot.orders.map(o=>o.command)).toEqual(['Gather wood','Deliver'])
  expect(errors).toEqual([])
})
