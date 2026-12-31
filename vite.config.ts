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
  // Local development only. Production injects this header in an authenticated
  // backend. Never expose the service key via a VITE_ variable or to arbitrary origins.
  if (env.VITE_VOICE_ENABLED === 'true' && env.VOICE_GATEWAY_KEY) {
    const endpoints = new Map([
      ['/support/voice/session', ['POST']],
      ['/support/voice/status', ['GET']],
      ['/support/voice/admin/login', ['POST']],
      ['/support/voice/admin/logout', ['POST']],
      ['/support/voice/admin/config', ['GET', 'PUT']],
    ])
    proxy['^/support/voice/'] = {
      target: env.VOICE_GATEWAY || 'http://127.0.0.1:8004',
      changeOrigin: true,
      bypass(req) {
        const host = req.headers.host || ''
        const url = req.url || ''
        const admin = url.startsWith('/support/voice/admin/')
        if (
          !endpoints.get(url)?.includes(req.method || '') ||
          !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
          (req.method !== 'GET' && req.headers.origin !== 'http://' + host) ||
          (req.headers.origin && req.headers.origin !== 'http://' + host) ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
          (admin && req.headers['x-voice-admin'] !== '1') ||
          (url === '/support/voice/status' && req.headers['x-voice-client'] !== '1')
        ) {
          return false
        }
        const cookie = req.headers.cookie?.split(/;\s*/).find((s) => /^hm_voice_admin=[\w-]{32}$/.test(s))
        delete req.headers.cookie
        if (admin && cookie) req.headers.cookie = cookie
        delete req.headers.authorization
        delete req.headers.token
        req.headers['x-voice-key'] = env.VOICE_GATEWAY_KEY
      },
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
