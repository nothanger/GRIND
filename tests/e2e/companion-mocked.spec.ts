import {test,expect} from '@playwright/test'
import {mockBackend} from './mock-backend'

async function countFrames(page:import('@playwright/test').Page){return page.evaluate(()=>Number(Reflect.get(window,'companionTestFrames')))}
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window);let frames=0
  window.requestAnimationFrame=callback=>raf(time=>{frames++;callback(time)})
  Object.defineProperty(window,'companionTestFrames',{get:()=>frames})
 })
})
test('companion mock — persistance des routes, canvas net et contrôles libres',async({page})=>{
 const mock=await mockBackend(page);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto('/');const canvas=page.getByTestId('living-companion');await expect(canvas).toHaveAttribute('data-ready','true')
 await canvas.evaluate(c=>{c.dataset.persistence='original-instance'})
 for(const name of ['Quêtes','Notes','Boutique','Profil','Accueil']){
  await page.getByRole('link',{name,exact:true}).click()
  await expect(canvas).toHaveAttribute('data-persistence','original-instance')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)
 }
 expect(await canvas.evaluate(c=>getComputedStyle(c).pointerEvents)).toBe('none')
 const metrics=await canvas.evaluate(element=>{const c=element as HTMLCanvasElement;return {ratio:c.width/c.getBoundingClientRect().width,smoothed:c.getContext('2d')?.imageSmoothingEnabled}})
 expect(metrics.ratio).toBeLessThanOrEqual(2.01);expect(metrics.smoothed).toBe(false)
 await page.screenshot({path:`test-results/companion-initial-${test.info().project.name}.png`,fullPage:true})
 await page.setViewportSize({width:1024,height:768});await expect(canvas).toHaveAttribute('data-persistence','original-instance')
 await expect.poll(()=>canvas.evaluate(element=>Math.abs((element as HTMLCanvasElement).width/Math.min(devicePixelRatio,2)-element.getBoundingClientRect().width))).toBeLessThanOrEqual(1)
 await page.screenshot({path:`test-results/companion-${test.info().project.name}.png`,fullPage:true})
 expect(mock.actions.filter(a=>!['grind_init','grind_snapshot'].includes(a.name))).toHaveLength(0)
 expect(mock.state.balance.available_balance).toBe(0);expect(errors).toEqual([])
})
test('companion mock — états focus/pause, indépendance du chronomètre et célébration unique',async({page})=>{
 const mock=await mockBackend(page);await page.goto('/focus');const canvas=page.getByTestId('living-companion');await expect(canvas).toHaveAttribute('data-ready','true')
 await page.getByRole('button',{name:'Démarrer la session'}).click();await canvas.scrollIntoViewIfNeeded();await expect(canvas).toHaveAttribute('data-mode','focus')
 // Reduced-motion freezes only the decorative runtime. Server time continues independently.
 await page.emulateMedia({reducedMotion:'reduce'});await expect(canvas).toHaveAttribute('data-animating','false')
 mock.advance(300);await page.getByRole('button',{name:'Pause',exact:true}).click();await canvas.scrollIntoViewIfNeeded();await expect(canvas).toHaveAttribute('data-mode','pause')
 await expect(page.getByTestId('timer')).toHaveText(/05:0/);expect(mock.state.sessions[0].worked_seconds).toBeGreaterThanOrEqual(300)
 await page.getByRole('button',{name:'Reprendre',exact:true}).click();await page.getByRole('button',{name:'Terminer',exact:true}).click()
 await page.getByLabel('Résultat du travail').fill('Exercices résolus personnellement');await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Valider la fin'}).click()
 await canvas.scrollIntoViewIfNeeded();await expect(canvas).toHaveAttribute('data-mode','idle');await expect(canvas).toHaveAttribute('data-target','celebrate');expect(mock.actions.filter(a=>a.name==='grind_focus_finish')).toHaveLength(1)
 expect(mock.state.balance.available_balance).toBe(10)
})
test('companion mock — réduction des mouvements, visibilité, hors écran et démontage',async({page})=>{
 await mockBackend(page);await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');const canvas=page.getByTestId('living-companion');await expect(canvas).toHaveAttribute('data-ready','true')
 await expect(canvas).toHaveAttribute('data-reduced','true');const initial=await countFrames(page);await page.waitForTimeout(180);expect(await countFrames(page)).toBe(initial)
 await page.emulateMedia({reducedMotion:'no-preference'});await expect(canvas).toHaveAttribute('data-animating','true');await expect.poll(()=>countFrames(page)).toBeGreaterThan(initial)
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'))})
 await expect(canvas).toHaveAttribute('data-animating','false');const hidden=await countFrames(page);await page.waitForTimeout(180);expect(await countFrames(page)).toBe(hidden)
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))})
 await expect(canvas).toHaveAttribute('data-animating','true')
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await expect(canvas).toHaveAttribute('data-animating','false')
 const cached=await countFrames(page);await page.waitForTimeout(180);expect(await countFrames(page)).toBe(cached)
 await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await expect(canvas).toHaveAttribute('data-animating','true')
 await page.getByRole('link',{name:'Profil',exact:true}).click()
 await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await expect(canvas).toHaveAttribute('data-animating','false')
 await page.getByRole('button',{name:'Se déconnecter'}).click();await expect(canvas).toHaveCount(0)
 const unmounted=await countFrames(page);await page.waitForTimeout(180);expect(await countFrames(page)).toBe(unmounted)
})
test('companion mock — chargement atlas en échec, quêtes toujours accessibles',async({page})=>{
 await mockBackend(page);await page.route('**/companion/write.png',r=>r.abort('failed'));await page.goto('/focus')
 await expect(page.getByText('Compagnon indisponible. Les quêtes restent utilisables.')).toBeVisible()
 await page.getByRole('button',{name:'Démarrer la session'}).click();await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible()
})
