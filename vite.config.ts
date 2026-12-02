/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 本地开发时 Go 服务的地址。生产不用它 —— 前端产物由 Nginx 与 /api/admin/v1
// 挂在同一个域名下，同源，因此代码里的请求路径永远是相对路径。
const DEV_API_TARGET = process.env.VITE_DEV_API_TARGET ?? 'http://127.0.0.1:8080'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      // 按包边界切几块，避免单文件超过 500kB 的告警，也让第三方库在
      // 业务代码更新后仍能命中浏览器缓存。
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          query: ['@tanstack/react-query'],
          form: ['react-hook-form', 'zod', '@hookform/resolvers/zod'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // 把 /api 代理到 Go，制造与生产一致的同源假象：不必配 CORS，
    // 会话 Cookie 也不必是跨站 Cookie（它带 SameSite=Strict，跨站根本发不出去）。
    proxy: {
      '/api': { target: DEV_API_TARGET, changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/vitest.setup.ts'],
    css: false,
  },
})
