import { defineConfig } from '@playwright/test'
import base from './playwright.config'

const baseURL = 'http://127.0.0.1:5189'
export default defineConfig({
  ...base,
  testDir: './tests/connected',
  use: { ...base.use, baseURL },
  webServer: {
    command: 'npm run dev:support -- --port 5189 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
  },
})
