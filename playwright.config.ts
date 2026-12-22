import { defineConfig } from '@playwright/test'
const demo = 'http://127.0.0.1:5187'
const api = 'http://127.0.0.1:5188'
export default defineConfig({
  testDir: './tests/browser',
  workers: 2,
  timeout: 30000,
  use: {
    baseURL: demo,
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
    headless: true,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev -- --port 5187 --strictPort --bypass-lock',
      url: demo,
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev:api -- --port 5188 --strictPort --bypass-lock',
      url: api,
      reuseExistingServer: false,
    },
  ],
})
