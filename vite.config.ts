import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({ plugins: [react(), tailwind(), VitePWA({ registerType: 'prompt', includeAssets:['avatar.svg','landscape.svg','icon-192.png','icon-512.png'], manifest:{name:'GRIND — Saison I',short_name:'GRIND',lang:'fr',start_url:'/',display:'standalone',background_color:'#201735',theme_color:'#201735',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]}, workbox:{globPatterns:['**/*.{js,css,html,svg,png,woff2}'],navigateFallback:'/index.html',navigateFallbackDenylist:[/^\/auth\//,/^\/rest\//],runtimeCaching:[]} })], test:{include:['src/**/*.test.ts']}})
