import {defineConfig,devices} from '@playwright/test'
import base from './playwright.config'
export default defineConfig({...base,testMatch:['companion-mocked.spec.ts','progressive-pay-mocked.spec.ts'],projects:[
 {name:'ipad-chromium',use:{...devices['iPad Mini'],browserName:'chromium'}},
 {name:'ipad-webkit',use:{...devices['iPad Mini'],browserName:'webkit',launchOptions:{executablePath:process.env.GRIND_WEBKIT_EXECUTABLE}}},
]})
