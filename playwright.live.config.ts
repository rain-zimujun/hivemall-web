import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// 真实写入注册、地址、购物车与订单。只允许显式指定的隔离测试服务。
if (process.env.HIVEMALL_TEST_MUTATIONS !== '1')
  throw new Error('请先准备隔离商城测试库，再设置 HIVEMALL_TEST_MUTATIONS=1')
for (const name of ['MALL_SERVER', 'SUPPORT_GATEWAY']) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env[name] ?? ''))
    throw new Error(`请为 ${name} 显式指定测试地址 http://127.0.0.1:端口`)
}

const baseURL = 'http://127.0.0.1:5190'
export default defineConfig({
  ...base,
  testDir: './tests/live',
  timeout: 60000,
  workers: 1,
  use: { ...base.use, baseURL, trace: 'off', serviceWorkers: 'block' },
  webServer: {
    command: 'npm run dev:api -- --port 5190 --strictPort --bypass-lock',
    env: { VITE_SUPPORT_ROUTER: 'true' },
    url: baseURL,
    reuseExistingServer: false,
  },
})
