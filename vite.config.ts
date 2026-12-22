import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.MALL_SERVER || 'http://127.0.0.1:28019'
  const proxy = Object.fromEntries(
    ['/api/v1/', '/upload/', '/goods-img/'].map((path) => [path, { target, changeOrigin: true }]),
  )
  return {
    base: './',
    cacheDir: 'node_modules/.vite/' + mode,
    plugins: [vue()],
    server: { proxy },
    preview: { proxy },
  }
})
