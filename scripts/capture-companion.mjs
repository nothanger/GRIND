// Developer-only evidence capture. Backend and account are synthetic HTTP mocks.
import {spawn} from 'node:child_process'
import {rename,writeFile} from 'node:fs/promises'
import {chromium,webkit,devices} from '@playwright/test'
import {mockBackend} from '../tests/e2e/mock-backend.ts'
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'ignore'})
const root='http://127.0.0.1:4174',out='docs/living-companion/media/'
let browser
try{
 for(let i=0;i<100;i++){try{if((await fetch(root)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=process.env.GRIND_WEBKIT_EXECUTABLE?await webkit.launch({headless:true,executablePath:process.env.GRIND_WEBKIT_EXECUTABLE}):await chromium.launch({headless:true})
 const context=await browser.newContext({...devices['iPad Mini'],viewport:{width:1024,height:768},recordVideo:{dir:out,size:{width:1024,height:768}}})
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));const mock=await mockBackend(page)
 const now=new Date().toISOString();mock.state.sessions.push({id:'synthetic-capture',subject_id:'subject-math',label:'Révision personnelle',planned_minutes:25,state:'active',started_at:now,running_since:now,worked_seconds:750,paid_minutes:0,day:null,evidence:null})
 await page.addInitScript(()=>{Math.random=()=>.3;localStorage.setItem('grind:companion:prefs:v1',JSON.stringify({enabled:true,size:72,calm:false,staticPose:false,immersive:true}))})
 await page.goto(root+'/focus');await page.getByTestId('living-companion').waitFor();await page.waitForFunction(()=>document.querySelector('[data-testid="living-companion"]')?.getAttribute('data-state')==='write')
 await page.evaluate(()=>{const p=document.createElement('div');p.textContent='Recette · données synthétiques';p.style.cssText='position:fixed;left:8px;bottom:8px;z-index:50;background:#160f29;color:#beaed5;padding:6px 10px;border-radius:6px;font:11px system-ui;pointer-events:none';document.body.append(p)})
 await page.screenshot({path:out+'focus-ipad-webkit.png'})
 await page.waitForTimeout(2500);await page.getByRole('button',{name:'Pause',exact:true}).click();await page.waitForTimeout(4500);await page.getByRole('button',{name:'Reprendre',exact:true}).click();await page.waitForTimeout(4000)
 const video=page.video();await context.close();await rename(await video.path(),out+'focus-demo.webm')
 const mobile=await browser.newContext({...devices['iPhone 13']});const mp=await mobile.newPage();await mockBackend(mp);await mp.goto(root+'/');await mp.waitForFunction(()=>document.querySelector('[data-testid="living-companion"]')?.getAttribute('data-ready')==='true');await mp.waitForTimeout(700);await mp.screenshot({path:out+'global-iphone.png'});await mobile.close()
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});const dp=await desktop.newPage();await mockBackend(dp);await dp.goto(root+'/grades');await dp.waitForFunction(()=>document.querySelector('[data-testid="living-companion"]')?.getAttribute('data-safe')==='true');await dp.waitForTimeout(700);await dp.screenshot({path:out+'global-desktop.png'});await desktop.close()
 const gallery=await browser.newContext({viewport:{width:1200,height:1540},recordVideo:{dir:out,size:{width:1200,height:1540}}});const gp=await gallery.newPage();await gp.goto(root+'/companion/review.html');await gp.waitForFunction(()=>document.querySelectorAll('figure').length===16);await gp.waitForTimeout(700);await gp.screenshot({path:out+'animations-contact-sheet.png',fullPage:true});await gp.waitForTimeout(5000);const gv=gp.video();await gallery.close();await rename(await gv.path(),out+'animations-review.webm')
 await writeFile(out+'capture-report.json',JSON.stringify({browser:process.env.GRIND_WEBKIT_EXECUTABLE?'WebKit Linux, iPad/iPhone emulation':'Chromium emulation',syntheticData:true,pageErrors:errors},null,2)+'\n')
 if(errors.length)throw Error(errors.join('; '));console.log('Captures globales, immersion et planche animée enregistrées sans erreur JavaScript.')
}finally{if(browser)await browser.close();server.kill('SIGTERM')}
