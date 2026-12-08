import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {VitePWA} from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png','favicon.png','icon-192.png','icon-512.png'],
      manifest: {
        name: '麻雀成績帳', short_name: '麻雀成績帳', lang: 'ja',
        start_url: './', scope: './', display: 'standalone',
        background_color: '#ffffff', theme_color: '#125443',
        icons: [192, 512].map(size => ({
          src: 'icon-' + size + '.png', sizes: size + 'x' + size, type: 'image/png', purpose: 'any maskable'
        }))
      },
      workbox: {cleanupOutdatedCaches: true, globPatterns: ['**/*.{html,js,css}']}
    })
  ]
})
