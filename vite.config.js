import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: {
    assetsInlineLimit: 100000,
    // The entire Three.js game is one offline-capable document.
    chunkSizeWarningLimit: 650,
  },
})
