import {defineConfig,devices} from '@playwright/test'
import base from './playwright.config'
export default defineConfig({...base,testIgnore:[],testMatch:'narrative-mocked.spec.ts',projects:[...base.projects!,
 {name:'ipad-chromium',use:{...devices['iPad Mini'],browserName:'chromium'}},
 ...(process.env.GRIND_WEBKIT_EXECUTABLE?[{name:'ipad-webkit',use:{...devices['iPad Mini'],browserName:'webkit' as const,launchOptions:{executablePath:process.env.GRIND_WEBKIT_EXECUTABLE}}}]:[]),
],webServer:{...base.webServer as object,command:'npm run build && npm exec vite -- preview --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173',reuseExistingServer:false,env:{VITE_SUPABASE_URL:'https://grind.test',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_mock_only',VITE_NARRATIVE_ENABLED:'true'}}})
