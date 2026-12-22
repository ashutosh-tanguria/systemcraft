import { defineConfig, devices } from '@playwright/test'

const hardware = process.env.SYSTEMCRAFT_HARDWARE === '1'

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 2,
  timeout: 90_000,
  use: { baseURL: 'http://127.0.0.1:4180', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview -- --port 4180 --strictPort',
    url: 'http://127.0.0.1:4180',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], headless: !hardware, launchOptions: { args: ['--ignore-gpu-blocklist', '--use-angle=gl', ...(hardware ? [] : ['--enable-unsafe-swiftshader'])] } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
})
