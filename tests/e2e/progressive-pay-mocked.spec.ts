import {test,expect} from '@playwright/test'
import {mockBackend} from './mock-backend'
import {parisDay} from '../../src/lib/economy'
import type {Focus} from '../../src/lib/types'
// Keep HTTP fixtures authoritative on reload; SW requests bypass Playwright routing in WebKit.
// The separate PWA test exercises the real service worker and its cache exclusions.
test.use({serviceWorkers:'block'})
for(const [before,next,first,after,rate] of [[145,150,'5','7,5','0,5'],[235,240,'2,5','3,75','0,25']] as const){
 test(`mock HTTP — palier ${next} en cours de session, pause et reload`,async({page})=>{
  await page.clock.install({time:new Date('2026-11-29T12:00:00Z')})
  const mock=await mockBackend(page);const day=parisDay(new Date(mock.state.server_now))
  // Deliberately old paid_minutes=0: estimate must use admissible durations.
  let remain=before
  while(remain){const mins=Math.min(remain,90);remain-=mins;mock.state.sessions.push({id:`history-${remain}`,subject_id:'subject-math',label:'Ancienne session',planned_minutes:90,state:'completed',started_at:mock.state.server_now,running_since:null,worked_seconds:mins*60,paid_minutes:0,day,evidence:'Historique'} as Focus)}
  mock.state.sessions.push({id:'active-boundary',subject_id:'subject-math',label:'Test de seuil',planned_minutes:25,state:'active',started_at:mock.state.server_now,running_since:mock.state.server_now,worked_seconds:300,paid_minutes:0,day:null,evidence:null})
  await page.goto('/focus')
  await expect(page.getByText(`Butin estimé : ${first} G de minutes.`,{exact:false})).toBeVisible()
  await expect(page.getByTestId('school-pay-tier')).toContainText(`Taux actuel : ${rate} G/min.`)
  await page.clock.fastForward(300_000)
  await expect(page.getByText(`Butin estimé : ${after} G de minutes.`,{exact:false})).toBeVisible()
  mock.advance(300)
  await page.getByRole('button',{name:'Pause',exact:true}).click()
  await expect(page.getByRole('button',{name:'Reprendre',exact:true})).toBeVisible()
  const paused=mock.state.sessions.find(s=>s.id==='active-boundary')!.worked_seconds
  const timer=`${String(Math.floor(paused/60)).padStart(2,'0')}:${String(paused%60).padStart(2,'0')}`
  await expect(page.getByTestId('timer')).toHaveText(timer)
  await page.clock.fastForward(120_000)
  await expect(page.getByTestId('timer')).toHaveText(timer)
  await page.reload()
  await expect(page.getByText(`Butin estimé : ${after} G de minutes.`,{exact:false})).toBeVisible()
  await expect(page.getByTestId('school-pay-tier')).toContainText(next===150?'Prochain palier à 240':'sans plafond quotidien')
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.screenshot({path:`test-results/pay-${next}-${test.info().project.name}.png`,fullPage:true})
 })
}
test('mock HTTP — règlement et affichage des quarts de G',async({page})=>{
 const mock=await mockBackend(page);mock.state.balance={net_balance:1.25,available_balance:1.25,xp:1.25}
 await page.goto('/profile')
 await expect(page.getByRole('heading',{name:'Règlement économique · v1.1'})).toBeVisible()
 await expect(page.getByText('1,25 G',{exact:true})).toBeVisible()
 await expect(page.getByText(/puis 0,25 G\/min au-delà/)).toBeVisible()
})

test('mock HTTP — changement de jour Paris pendant la session',async({page})=>{
 await page.clock.install({time:new Date('2026-11-29T22:59:30Z')})
 const mock=await mockBackend(page),start='2026-11-29T22:59:30Z'
 mock.advance((Date.parse(start)-Date.now())/1000)
 const base:Focus={id:'old',subject_id:'subject-math',label:'Paris',planned_minutes:90,state:'completed',started_at:start,running_since:null,worked_seconds:5400,paid_minutes:90,day:'2026-11-29',evidence:'Preuve'}
 mock.state.sessions=[{...base,id:'old-1'},{...base,id:'old-2'},{...base,id:'old-3',worked_seconds:3600,paid_minutes:60},{...base,id:'current',state:'active',worked_seconds:600,paid_minutes:0,day:null,running_since:start}]
 await page.goto('/focus')
 await expect(page.getByText('Butin estimé : 2,5 G de minutes.',{exact:false})).toBeVisible()
 await page.clock.fastForward(60_000)
 await expect(page.getByText('Butin estimé : 11 G de minutes.',{exact:false})).toBeVisible()
 await expect(page.getByTestId('school-pay-tier')).toContainText('Taux actuel : 1 G/min.')
})
