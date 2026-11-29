import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({ build:{sourcemap:false}, plugins: [react(), tailwind(), VitePWA({
 registerType: 'prompt',
 includeAssets: ['avatar.svg','landscape.svg','icons/*.png'],
 manifest: {
  name: 'GRIND', short_name: 'GRIND', lang: 'fr', start_url: '/', display: 'standalone',
  background_color: '#201735', theme_color: '#201735',
  icons: [
   {src:'/icons/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
   {src:'/icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
   {src:'/icons/icon-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
  ],
 },
 workbox: {
  cleanupOutdatedCaches: true,
  globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
  navigateFallback: '/index.html',
  navigateFallbackDenylist: [/^\/auth\//,/^\/rest\//],
  runtimeCaching: [],
 },
})], test:{include:['src/**/*.test.ts']}})
