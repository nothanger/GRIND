import {test,expect} from '@playwright/test'
import type {Page} from '@playwright/test'
import {mockBackend} from './mock-backend'
const canvas=(page:Page)=>page.getByTestId('living-companion')
const frames=(page:Page)=>page.evaluate(()=>Number(Reflect.get(window,'companionTestFrames')))
async function closeSettings(page:Page){if(await page.locator('.companion-controls').getAttribute('open')!==null)await page.locator('.companion-controls>summary').click()}
test.beforeEach(async({page})=>{await page.addInitScript(()=>{const raf=requestAnimationFrame.bind(window);let n=0;window.requestAnimationFrame=cb=>raf(t=>{n++;cb(t)});Object.defineProperty(window,'companionTestFrames',{get:()=>n})})})
test('companion — persistance globale, navigation et collision des contrôles',async({page})=>{
 const mock=await mockBackend(page),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await expect(canvas(page)).toHaveAttribute('data-ready','true');await canvas(page).evaluate(c=>{c.dataset.persistence='same-engine'})
 for(const name of ['Quêtes','Notes','Boutique','Profil','Accueil']){await page.getByRole('link',{name,exact:true}).click();await expect(canvas(page)).toHaveAttribute('data-persistence','same-engine');await expect(canvas(page)).toHaveAttribute('data-safe','true');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}
 expect(await canvas(page).evaluate(c=>getComputedStyle(c).pointerEvents)).toBe('none')
 const safe=await canvas(page).evaluate(c=>{const x=Number(c.dataset.x),y=Number(c.dataset.y),s=Number(c.dataset.size),body={left:x-s/2,right:x+s/2,top:y-s,bottom:y+s*.33};return [...document.querySelectorAll('button,input,textarea,select,nav,.timer')].every(e=>{if(e.closest('details:not([open])')&&!e.closest('summary'))return true;const r=e.getBoundingClientRect();return !r.width||!r.height||!(body.left<r.right&&body.right>r.left&&body.top<r.bottom&&body.bottom>r.top)})})
 expect(safe).toBe(true);expect(mock.actions.filter(a=>!['grind_init','grind_snapshot'].includes(a.name))).toHaveLength(0);expect(mock.state.balance.available_balance).toBe(0);expect(errors).toEqual([])
})
test('companion — réglages persistants, statique, calme, désactivation et DPR',async({page})=>{
 await mockBackend(page);await page.goto('/');await expect(canvas(page)).toHaveAttribute('data-ready','true');await page.locator('.companion-controls>summary').click();await page.getByLabel('Taille du compagnon').selectOption('88');await page.getByLabel('Mode calme').check();await page.getByLabel('Image fixe',{exact:true}).check();await closeSettings(page);await expect(canvas(page)).toHaveAttribute('data-animating','false')
 const n=await frames(page);await page.waitForTimeout(250);expect(await frames(page)).toBe(n)
 await page.reload();await expect(canvas(page)).toHaveAttribute('data-ready','true');await page.locator('.companion-controls>summary').click();await expect(page.getByLabel('Taille du compagnon')).toHaveValue('88');await expect(page.getByLabel('Mode calme')).toBeChecked();await page.getByLabel('Afficher le compagnon').uncheck();await expect(canvas(page)).toHaveCount(0);await page.getByLabel('Afficher le compagnon').check();await closeSettings(page);await expect(canvas(page)).toHaveAttribute('data-ready','true')
 const ratio=await canvas(page).evaluate(c=>(c as HTMLCanvasElement).width/c.getBoundingClientRect().width);expect(ratio).toBeLessThanOrEqual(2.01)
})
test('companion — immersion avec un seul chrono réel et session inchangée',async({page})=>{
 const mock=await mockBackend(page);await page.goto('/focus');await expect(canvas(page)).toHaveAttribute('data-ready','true');await page.getByRole('button',{name:'Mode immersif',exact:true}).click();await expect(page.locator('[data-companion-room]')).toBeVisible();await expect(canvas(page)).toHaveAttribute('data-safe','true');expect(await page.getByTestId('timer').count()).toBe(1)
 await page.getByRole('button',{name:'Démarrer la session'}).click();await expect(canvas(page)).toHaveAttribute('data-mode','focus');await page.emulateMedia({reducedMotion:'reduce'});await expect(canvas(page)).toHaveAttribute('data-animating','false');mock.advance(300)
 await page.getByRole('button',{name:'Pause',exact:true}).click();await expect(page.getByTestId('timer')).toHaveText(/05:0/);await expect(canvas(page)).toHaveAttribute('data-mode','pause');expect(mock.state.sessions[0].worked_seconds).toBeGreaterThanOrEqual(300)
 await page.getByRole('button',{name:'Reprendre',exact:true}).click();await page.getByRole('button',{name:'Terminer',exact:true}).click();await page.getByLabel('Temps de travail effectif (minutes)').fill('5');await page.getByLabel('Résultat du travail').fill('Exercices accomplis personnellement');await page.getByRole('checkbox',{name:/J’ai réalisé/}).check();await page.getByRole('button',{name:'Valider la fin'}).click();await expect(canvas(page)).toHaveAttribute('data-target','celebrate');expect(mock.actions.filter(a=>a.name==='grind_focus_finish')).toHaveLength(1);expect(mock.state.balance.available_balance).toBe(10)
 await page.getByRole('button',{name:'Quitter le mode immersif'}).click();expect(await page.getByTestId('timer').count()).toBe(1)
})
test('companion — réduction des mouvements, visibilité et retour de page Safari',async({page})=>{
 await mockBackend(page);await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');await expect(canvas(page)).toHaveAttribute('data-ready','true');const n=await frames(page);await page.waitForTimeout(200);expect(await frames(page)).toBe(n)
 await page.emulateMedia({reducedMotion:'no-preference'});await expect(canvas(page)).toHaveAttribute('data-animating','true');await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'))});await expect(canvas(page)).toHaveAttribute('data-animating','false');const h=await frames(page);await page.waitForTimeout(200);expect(await frames(page)).toBe(h)
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))});await expect(canvas(page)).toHaveAttribute('data-animating','true');await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));await expect(canvas(page)).toHaveAttribute('data-animating','false');await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await expect(canvas(page)).toHaveAttribute('data-animating','true')
 await page.getByRole('link',{name:'Profil',exact:true}).click();await page.getByRole('button',{name:'Se déconnecter'}).click();await expect(canvas(page)).toHaveCount(0);const ended=await frames(page);await page.waitForTimeout(200);expect(await frames(page)).toBe(ended)
})
test('companion — fallback statique sans blocage des quêtes',async({page})=>{
 await mockBackend(page);await page.route('**/companion/activities-a.png',r=>r.abort('failed'));await page.goto('/focus');await expect(page.locator('.companion-fallback')).toBeVisible();await page.getByRole('button',{name:'Démarrer la session'}).click();await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible()
})
test('companion — stabilité après 25 routes, rotation et textures publiques',async({page,context,browserName})=>{
 test.setTimeout(60000)
 await mockBackend(page);await page.goto('/');await expect(canvas(page)).toHaveAttribute('data-ready','true');await canvas(page).evaluate(c=>{c.dataset.persistence='stress'})
 const cdp=browserName==='chromium'?await context.newCDPSession(page):null
 async function heap(){if(!cdp)return 0;await cdp.send('HeapProfiler.collectGarbage');return (await cdp.send('Runtime.getHeapUsage')).usedSize}
 const before=await heap();const names=['Quêtes','Notes','Boutique','Profil','Accueil'];for(let i=0;i<25;i++)await page.getByRole('link',{name:names[i%5],exact:true}).click()
 await expect(canvas(page)).toHaveAttribute('data-persistence','stress');await page.setViewportSize({width:1024,height:768});await expect(canvas(page)).toHaveAttribute('data-safe','true');const after=await heap();if(cdp){expect(after-before).toBeLessThan(8*1024*1024);await cdp.detach()}
 const metrics=await canvas(page).evaluate(c=>Reflect.get(c,'companionMetrics'))
 test.info().annotations.push({type:'browser-observation',description:JSON.stringify({browserName,heapUsedDelta:cdp?after-before:null,metrics})})
 for(const path of ['write.png','activities-a.png','activities-b.png','static.png','animations.json'])expect((await page.request.get('/companion/'+path)).ok()).toBe(true)
 expect((await page.request.get('/companion/mobile-prototype.png')).headers()['content-type']).not.toContain('image/png')
})
