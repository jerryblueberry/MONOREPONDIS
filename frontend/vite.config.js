// vite.config.js
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react({
      jsxRuntime: 'automatic',
      jsxImportSource: 'react'
    }),
    tailwindcss()
  ],
  server: {
    port: 5173,
    host: true,
    strictPort: true,
    // Cloudflare quick tunnels use random *.trycloudflare.com hosts
    allowedHosts: ['.trycloudflare.com'],
    hmr: {
      overlay: true
    }
  },
  // `vite preview` serves the production build for the tunnel demo (scripts/demo-share.sh).
  // Same-origin /api proxy keeps cookies first-party and avoids CORS from the public URL.
  preview: {
    port: 4173,
    host: true,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': {
        target: process.env.DEMO_API_TARGET || 'http://127.0.0.1:8100',
        changeOrigin: false,
        timeout: 120000,
        proxyTimeout: 120000
      }
    }
  },
  optimizeDeps: {
    force: false,
    exclude: ['pdfjs-dist'],
    include: [
      '@mui/material',
      '@mui/icons-material',
      '@mui/lab',
      '@mui/x-date-pickers',
      'react',
      'react-dom',
      'react-router-dom',
      '@tanstack/react-query',
      'react-hook-form',
      '@hookform/resolvers',
      'zod',
      'date-fns',
      'axios'
    ],
    esbuildOptions: {
      target: 'es2020'
    }
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      external: ['fs', 'path', 'os', 'crypto'],
    },
    commonjsOptions: {
      include: [/node_modules/],
      transformMixedEsModules: true
    }
  },
  resolve: {
    alias: {
      // Keep Node builtins out of the browser bundle.
      fs: fileURLToPath(new URL('./src/shims/empty.js', import.meta.url)),
      path: fileURLToPath(new URL('./src/shims/empty.js', import.meta.url)),
      os: fileURLToPath(new URL('./src/shims/empty.js', import.meta.url)),
      crypto: fileURLToPath(new URL('./src/shims/empty.js', import.meta.url)),
    },
  }
})
