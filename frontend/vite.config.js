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
    hmr: {
      overlay: true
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
