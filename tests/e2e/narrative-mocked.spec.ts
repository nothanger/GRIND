import {test,expect} from '@playwright/test'
import {mockBackend} from './mock-backend'
import type {StoryScene,StorySnapshot,SchoolEvent} from '../../src/features/narrative/types'
test.use({serviceWorkers:'block'})
async function fixture(page:import('@playwright/test').Page){
 const native=await mockBackend(page),state:StorySnapshot={enabled:true,reading_enabled:true,can_advance:true,complete:false,scenes:[],events:[],selected_event:null,journal:[],server_day:'2026-11-29'},actions:Record<string,unknown>[]=[],read:StoryScene[]=[]
 await page.route('**/rest/v1/rpc/grind_story_snapshot',route=>route.fulfill({json:state}))
 await page.route('**/rest/v1/rpc/grind_story_action',async route=>{
  const args=route.request().postDataJSON();actions.push(args);const p=args.payload
  if(args.action==='advance'){const s:StoryScene={id:'00000000-0000-4000-8000-000000000001',acknowledged:false,content:{title:'Contenu synthétique autorisé',text:'Texte synthétique disponible.',dialogue:[],additions:[],choice:{prompt:'Choix synthétique facultatif',options:[{id:'a',label:'Option synthétique A'},{id:'b',label:'Option synthétique B'}],selected:null}}};read.push(s);state.scenes=[...read];state.can_advance=false}
  if(args.action==='choose'){read[0].content.choice!.selected={id:p.option_id,reply:'Réponse synthétique choisie.'};state.scenes=[...read]}
  if(args.action==='preferences'){state.reading_enabled=p.enabled;state.scenes=p.enabled?[...read]:[]}
  if(args.action==='event_save'){const e:SchoolEvent={id:p.event_id??'event-'+state.events!.length,title:p.title,subject_id:p.subject_id,kind:p.kind,day:p.day,time:p.time,graded:p.graded,goal_days:p.goal_days,state:'scheduled',grade_id:null,revision:0,fragment:null,preparation_days:0,session_ids:[]};state.events=[...state.events!.filter(x=>x.id!==e.id),e];state.selected_event=e.id}
  if(args.action==='event_select')state.selected_event=p.event_id
  if(args.action==='event_cancel')state.events!.find(e=>e.id===p.event_id)!.state='cancelled'
  return route.fulfill({json:state})
 })
 return {native,state,actions}
}
test('synthetic HTTP — optional read, choice, persistence and no future network data',async({page})=>{
 const mock=await fixture(page),bodies:string[]=[];mock.state.journal=[{id:'synthetic-global',event_id:null,body:{text:'Information synthétique de lecture.'},revision:0}];page.on('response',r=>{if(r.url().includes('/rpc/grind_story'))void r.text().then(t=>bodies.push(t)).catch(()=>{})})
 await page.goto('/story');await expect(page.getByRole('heading',{name:'Histoire',exact:true})).toBeVisible();await expect(page.getByText('Information synthétique de lecture.')).toBeVisible();await page.getByRole('button',{name:'Ouvrir la lecture'}).click();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Option synthétique A'}).click();await expect(page.getByText('Réponse synthétique choisie.')).toBeVisible();await expect(page.getByRole('button',{name:'Option synthétique B'})).toBeDisabled()
 await page.getByRole('link',{name:'Quêtes',exact:true}).click();await page.getByRole('link',{name:'Histoire',exact:true}).click();await expect(page.getByText('Réponse synthétique choisie.')).toBeVisible();await page.reload();await expect(page.getByText('Réponse synthétique choisie.')).toBeVisible()
 expect(mock.native.actions.filter(a=>!['grind_init','grind_story_snapshot'].includes(a.name))).toHaveLength(0);expect(bodies.every(t=>!t.includes('SYNTHETIC LOCKED SENTINEL'))).toBe(true)
 const stored=await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}));expect(stored).not.toContain('Texte synthétique disponible.');expect(stored).not.toContain('Réponse synthétique choisie.');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})
test('synthetic HTTP — disable, offline, and auth purge',async({page,context})=>{
 await fixture(page);await page.goto('/story');await page.getByRole('button',{name:'Ouvrir la lecture'}).click();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible();await page.getByLabel('Activer le récit',{exact:false}).uncheck();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toHaveCount(0);await page.getByLabel('Activer le récit',{exact:false}).check();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible()
 await context.setOffline(true);await expect(page.getByRole('button',{name:'Option synthétique A'})).toBeDisabled();await context.setOffline(false);await page.getByRole('link',{name:'Profil',exact:true}).click();await page.getByRole('button',{name:'Se déconnecter'}).click();await expect(page).toHaveURL(/\/login$/);await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toHaveCount(0);expect(await page.evaluate(()=>JSON.stringify(sessionStorage))).not.toContain('Texte synthétique')
})
test('synthetic HTTP — school calendar, explicit association fields and safe user strings',async({page})=>{
 const mock=await fixture(page);await page.goto('/story');await page.getByRole('button',{name:'Calendrier scolaire',exact:true}).click();await page.getByRole('button',{name:'Ajouter un événement',exact:true}).click();const title='<img src=x onerror=alert(1)>';await page.getByLabel('Intitulé',{exact:true}).fill(title);await page.getByLabel('Date locale · Europe/Paris').fill('2026-12-05');await page.getByRole('button',{name:'Enregistrer l’événement'}).click();await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();expect(await page.locator('img[src="x"]').count()).toBe(0)
 await expect(page.getByLabel('Séance validée à associer')).toBeVisible();await expect(page.getByLabel('Évaluation réelle à associer')).toBeVisible();expect(mock.actions[0].action).toBe('event_save');expect(mock.actions[0]).not.toHaveProperty('amount');expect(mock.native.state.balance.net_balance).toBe(0)
 await page.getByRole('button',{name:'Modifier ou reporter'}).click();await page.getByLabel('Date locale · Europe/Paris').fill('2026-12-10');await page.getByRole('button',{name:'Enregistrer l’événement'}).click();await expect.poll(()=>(mock.actions.at(-1)?.payload as Record<string,unknown>).day).toBe('2026-12-10')
 mock.state.events!.push({...mock.state.events![0],id:'wide-event',title:'W'.repeat(120)});await page.reload();await page.getByRole('button',{name:'Calendrier scolaire',exact:true}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.screenshot({path:`test-results/narrative-synthetic-${test.info().project.name}.png`,fullPage:true})
})
test('synthetic HTTP — feature unavailable fails safely without affecting real timer',async({page})=>{
 const mock=await fixture(page);mock.state.enabled=false;await page.goto('/story');await expect(page.getByText('Cette fonctionnalité facultative n’est pas activée.')).toBeVisible();await page.getByRole('link',{name:'Quêtes',exact:true}).click();await page.getByRole('button',{name:'Démarrer la session'}).click();await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();expect(mock.actions).toHaveLength(0)
})
test('synthetic HTTP — lost response keeps request identity after reload',async({page})=>{
 await fixture(page);const ids:string[]=[];let fail=true;await page.route('**/rest/v1/rpc/grind_story_action',async route=>{ids.push(route.request().postDataJSON().request_id);if(fail){fail=false;await route.abort('failed')}else await route.fallback()});await page.goto('/story');await page.getByRole('button',{name:'Ouvrir la lecture'}).click();await expect(page.getByRole('alert')).toBeVisible();await page.reload();await page.getByRole('button',{name:'Ouvrir la lecture'}).click();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible();expect(ids).toHaveLength(2);expect(ids[0]).toBe(ids[1])
})
test('synthetic HTTP — bounded route render and memory observations',async({page,context,browserName})=>{
 test.setTimeout(60000);await fixture(page);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/story');await page.getByRole('button',{name:'Ouvrir la lecture'}).click();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible()
 const cdp=browserName==='chromium'?await context.newCDPSession(page):null
 const heap=async()=>{if(!cdp)return null;await cdp.send('HeapProfiler.collectGarbage');return Number((await cdp.send('Runtime.getHeapUsage')).usedSize)}
 await page.evaluate(()=>{const stats={start:0,pending:false,paintMs:[] as number[]};Reflect.set(window,'storyRenderStats',stats);document.addEventListener('click',e=>{const a=(e.target as Element).closest('a');if(a?.getAttribute('href')==='/story'){stats.start=performance.now();stats.pending=true}},true);new MutationObserver(()=>{if(stats.pending&&location.pathname==='/story'&&document.querySelector('.narrative-page')){stats.pending=false;requestAnimationFrame(()=>requestAnimationFrame(()=>stats.paintMs.push(performance.now()-stats.start)))}}).observe(document.body,{childList:true,subtree:true})})
 const before=await heap(),durations:number[]=[]
 for(let i=0;i<8;i++){await page.getByRole('link',{name:'Quêtes',exact:true}).click();const t=Date.now();const response=page.waitForResponse(r=>r.url().includes('/rpc/grind_story_snapshot'));await page.getByRole('link',{name:'Histoire',exact:true}).click();await response;await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible();durations.push(Date.now()-t)}
 const after=await heap();if(cdp){expect(after!-before!).toBeLessThan(8*1024*1024);await cdp.detach()}durations.sort((a,b)=>a-b);expect(errors).toEqual([])
 const paints=await page.evaluate(()=>(Reflect.get(window,'storyRenderStats').paintMs as number[]).sort((a,b)=>a-b));expect(paints.length).toBeGreaterThan(0)
 const metrics={project:test.info().project.name,paintP95Ms:paints[Math.floor(paints.length*.95)],browserName,routeP95Ms:durations[Math.floor(durations.length*.95)],heapDeltaBytes:before!==null&&after!==null?after-before:null,physicalDevice:false}
 test.info().annotations.push({type:'narrative-performance',description:JSON.stringify(metrics)})
 const {writeFile}=await import('node:fs/promises');await writeFile(test.info().outputPath('metrics.json'),JSON.stringify(metrics))
})

test('synthetic HTTP — reading never pauses or duplicates an active school session',async({page})=>{
 const mock=await fixture(page);await page.goto('/focus');await page.getByRole('button',{name:'Démarrer la session'}).click();await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();const id=mock.native.state.sessions[0].id;mock.native.advance(300)
 await page.getByRole('link',{name:'Histoire',exact:true}).click();await page.getByRole('button',{name:'Ouvrir la lecture'}).click();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible();await page.reload();await expect(page.getByText('Texte synthétique disponible.',{exact:true})).toBeVisible();await page.getByRole('link',{name:'Quêtes',exact:true}).click();await expect(page.getByTestId('timer')).toHaveText(/05:0/);expect(mock.native.state.sessions).toHaveLength(1);expect(mock.native.state.sessions[0].id).toBe(id);expect(mock.native.state.sessions[0].state).toBe('active');expect(mock.native.actions.filter(a=>a.name.startsWith('grind_focus_')).map(a=>a.name)).toEqual(['grind_focus_start'])
})
