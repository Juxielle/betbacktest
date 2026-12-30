import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    // Reports are polled by the ranking page. Avoid reloading open simulations on each update.
    watch: { ignored: ["**/public/model-grid/**"] },
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.BETLAB_API_PROXY ?? 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/sanctum': {
        target: process.env.BETLAB_API_PROXY ?? 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
