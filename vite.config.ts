import { Agent as HttpAgent } from 'node:http'
import { Agent as HttpsAgent } from 'node:https'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.MALL_SERVER || 'http://127.0.0.1:28019'
  const proxy: Record<string, ProxyOptions> = Object.fromEntries(
    ['/api/v1/', '/upload/', '/goods-img/'].map((path) => [path, { target, changeOrigin: true }]),
  )
  // 本机只暴露客服路由，购物助手的聊天、确认和凭证不经过此前端代理。
  if (
    mode === 'support' ||
    env.VITE_SUPPORT_ROUTER === 'true' ||
    (mode === 'api' && env.VITE_SUPPORT_ROUTER !== 'false')
  ) {
    const gateway = env.SUPPORT_GATEWAY || 'http://127.0.0.1:8003'
    const Agent = gateway.startsWith('https:') ? HttpsAgent : HttpAgent
    proxy['^/support/route$'] = {
      target: gateway,
      changeOrigin: true,
      agent: new Agent({ keepAlive: true, maxSockets: 32 }),
    }
  }
  return {
    base: './',
    cacheDir: 'node_modules/.vite/' + mode,
    plugins: [vue()],
    server: { proxy },
    preview: { proxy },
  }
})
