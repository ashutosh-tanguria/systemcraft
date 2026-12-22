import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { World } from '../packages/sim/world.ts'

async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, self, args: unknown[]) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, self, args)
      },
    })
  })
}

async function settings(page: Page) {
  await page.getByRole('button', { name: /settings/i }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

async function exportWorld(page: Page): Promise<World> {
  await settings(page)
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export world' }).click()
  const download = await pending
  const path = await download.path()
  const world: World = JSON.parse(await readFile(path, 'utf8'))
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  return world
}

test('new expedition moves, collides, salvages, powers, edits, saves and reloads', async ({ page, browserName }, info) => {
  const world3d = browserName === 'chromium' && process.env.SYSTEMCRAFT_HARDWARE === '1'
  if (!world3d) await disableWebGL(page)
  const errors: string[] = []
  const external: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4180/')) external.push(request.url())
  })
  await page.goto('/?workshop=1')
  await expect(page.getByRole('heading', { name: 'SystemCraft' })).toBeVisible()
  if (world3d) {
    await expect(page.locator('#stage')).toHaveAttribute('data-view', '3d')
    await page.screenshot({ path: info.outputPath('title.png') })
  } else {
    await settings(page)
    await page.getByLabel('World view').selectOption('2d')
    await page.getByRole('button', { name: 'Close dialog' }).click()
  }
  await page.getByRole('button', { name: 'New expedition' }).click()
  await expect(page.getByRole('button', { name: 'Salvage crate' })).toBeVisible()
  await page.keyboard.press('e')
  await expect(page.locator('#stock')).toHaveText('10')
  if (world3d) {
    await settings(page)
    await page.getByLabel('Graphics').selectOption('low')
    await page.getByRole('button', { name: 'Close dialog' }).click()
  }
  await page.keyboard.down('w')
  await page.waitForTimeout(2400)
  await page.keyboard.up('w')
  const atFeed = await exportWorld(page)
  expect(atFeed.avatar.x).toBe(0)
  expect(atFeed.avatar.z).toBeGreaterThan(3.65)
  expect(atFeed.avatar.z).toBeLessThan(3.95)
  await page.locator('.station').focus()
  await page.keyboard.press('Enter')
  for (const direction of ['Right', 'Up', 'Right', 'Right', 'Right', 'Down', 'Right', 'Right']) {
    await page.keyboard.press(`Arrow${direction}`)
    await page.keyboard.press('Enter')
  }
  await expect(page.getByText('BEACON ONLINE')).toBeVisible()
  await expect(page.locator('#stock')).toHaveText('1')
  if (world3d) {
    await page.mouse.click(739, 515, { button: 'right' })
  } else await page.keyboard.press('x')
  await expect(page.getByText('BEACON DISCONNECTED')).toBeVisible()
  await page.keyboard.press('u')
  await expect(page.getByText('BEACON ONLINE')).toBeVisible()
  if (world3d) {
    await page.screenshot({ path: info.outputPath('harbor.png') })
    const metrics = await page.evaluate(async samples => {
      const times: number[] = []
      let last = await new Promise<number>(resolve => requestAnimationFrame(resolve))
      for (let i = 0; i < samples; i++) {
        const now = await new Promise<number>(resolve => requestAnimationFrame(resolve))
        times.push(now - last)
        last = now
      }
      times.sort((a, b) => a - b)
      const canvas = document.querySelector<HTMLCanvasElement>('#stage canvas')
      const gl = canvas?.getContext('webgl2')
      const info = gl?.getExtension('WEBGL_debug_renderer_info')
      return {
        samples: times.length, p50: times[Math.ceil(samples * .5) - 1], p95: times[Math.ceil(samples * .95) - 1],
        drawCalls: canvas?.dataset.drawCalls, gpu: info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL),
      }
    }, 90)
    console.log(`COPPERWAKE FRAME METRICS ${JSON.stringify(metrics)}`)
    expect(Number(metrics.drawCalls)).toBeGreaterThan(0)
  }
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Save now' }).click()
  await expect(page.getByText('World saved.')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Continue expedition' }).click()
  await expect(page.getByText('BEACON ONLINE')).toBeVisible()
  await expect(page.locator('#stock')).toHaveText('1')
  await settings(page)
  await page.getByLabel('Graphics').selectOption('low')
  await page.getByLabel('World view').selectOption('2d')
  await page.getByLabel('Game audio').uncheck()
  await page.getByLabel('Reduced motion').check()
  await expect(page.locator('#stage')).toHaveAttribute('data-view', '2d')
  await page.reload()
  await settings(page)
  await expect(page.getByLabel('Graphics')).toHaveValue('low')
  await expect(page.getByLabel('World view')).toHaveValue('2d')
  await expect(page.getByLabel('Game audio')).not.toBeChecked()
  await expect(page.getByLabel('Reduced motion')).toBeChecked()
  expect(errors).toEqual([])
  expect(external).toEqual([])
})

test('narrow 2D layout, pointer build, rover routes and backup validation', async ({ page, browserName }, info) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await disableWebGL(page)
  await page.goto('/?workshop=1')
  await expect(page.locator('#stage')).toHaveAttribute('data-view', '2d')
  if (browserName === 'chromium') await page.screenshot({ path: info.outputPath('mobile.png') })
  await page.getByRole('button', { name: 'New expedition' }).click()
  await page.getByRole('button', { name: 'Salvage crate' }).click()
  const stage = await page.locator('#stage').boundingBox()
  if (!stage) throw new Error('Missing stage dimensions')
  const cell = Math.min(stage.width / 31, stage.height / 25)
  const pos = { x: stage.width / 2 + cell, y: stage.height * .52 + 3 * cell }
  const canvas = page.locator('#stage canvas')
  await canvas.click({ position: pos })
  await expect(page.locator('#stock')).toHaveText('9')
  await canvas.click({ position: pos, button: 'right' })
  await expect(page.locator('#stock')).toHaveText('10')
  await page.getByRole('button', { name: 'Open rover console' }).click()
  await page.getByRole('button', { name: 'deliver', exact: true }).click()
  await page.getByRole('button', { name: 'Run route' }).click()
  await expect(page.getByText('Deliver at the dock with cargo aboard.')).toBeVisible()
  await page.getByRole('button', { name: 'Open rover console' }).click()
  await page.getByRole('button', { name: 'Load sample route' }).click()
  await expect(page.getByRole('list', { name: 'Program instructions' }).getByRole('listitem')).toHaveCount(8)
  await page.getByRole('button', { name: 'Run route' }).click()
  await expect(page.locator('#stock')).toHaveText('15')
  const world = await exportWorld(page)
  expect(world.program).toHaveLength(8)
  await settings(page)
  const backup = page.locator('input[name=backup]')
  await backup.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByText('Invalid or unsupported world save.')).toBeVisible()
  page.once('dialog', async dialog => { await dialog.accept() })
  await backup.setInputFiles({ name: 'world.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...world, stock: 29 })) })
  await expect(page.getByText('Backup restored.')).toBeVisible()
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await expect(page.locator('#stock')).toHaveText('29')
  await page.reload()
  await page.getByRole('button', { name: 'Creative workshop' }).click()
  await expect(page.locator('#stock')).toHaveText('∞')
  await expect(page.getByRole('heading', { name: 'Light the harbor' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393)
})

test('a stale tab preserves the newer local revision', async ({ context, page }) => {
  await disableWebGL(page)
  await page.goto('/?workshop=1')
  await page.getByRole('button', { name: 'New expedition' }).click()
  await expect(page.getByText('Saved locally')).toBeVisible()
  const second = await context.newPage()
  await disableWebGL(second)
  await second.goto('/?workshop=1')
  await second.getByRole('button', { name: 'Continue expedition' }).click()
  await page.getByRole('button', { name: 'Salvage crate' }).click()
  await page.locator('.station').click()
  await page.getByRole('button', { name: 'Save now' }).click()
  await expect(page.getByText('World saved.')).toBeVisible()
  await second.getByRole('button', { name: 'Place', exact: false }).click()
  await second.locator('.station').click()
  await second.getByRole('button', { name: 'Save now' }).click()
  await expect(second.getByText('Could not save.', { exact: false })).toBeVisible()
  await second.reload()
  await second.getByRole('button', { name: 'Continue expedition' }).click()
  await expect(second.locator('#stock')).toHaveText('10')
})


test('3D scene renders and an edit updates it', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', '3D CI coverage uses Chromium.')
  await page.setViewportSize({ width: 800, height: 530 })
  await page.goto('/?workshop=1')
  const canvas = page.getByLabel('3D view of Copperwake harbor')
  await expect(canvas).toHaveAttribute('data-draw-calls', /^[1-9]/)
  await page.getByRole('button', { name: 'New expedition' }).click()
  await page.keyboard.press('Enter')
  await expect(page.locator('#stock')).toHaveText('3')
  await page.keyboard.press('u')
  await expect(page.locator('#stock')).toHaveText('4')
})
