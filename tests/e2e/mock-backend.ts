// Explicit HTTP mock. SQL security/economy is tested independently against PostgreSQL.
import type {Page} from '@playwright/test'
import type {Snapshot,ActionArgs} from '../../src/lib/types'
const uid='11111111-1111-4111-8111-111111111111'
export async function mockBackend(page:Page,{authenticated=true}={}){
 const now=Date.now();let offset=0
 const state:Snapshot={server_now:new Date(now).toISOString(),profile:{display_name:'Aventurier test',season_start:new Date(now).toISOString().slice(0,10)},subjects:[{id:'subject-math',name:'Mathématiques'},{id:'subject-fr',name:'Français'}],grades:[],sessions:[],transactions:[],purchases:[],rewards:[{code:'gaming30',label:'30 min gaming',description:'Temps de jeu supplémentaire',price:30,weekend_only:false,active:true}],balance:{available_balance:0,net_balance:0,xp:0}}
 const actions:{name:string;args:Record<string,unknown>}[]=[]
 if(authenticated)await page.addInitScript(({uid})=>{localStorage.setItem('sb-grind-auth-token',JSON.stringify({access_token:'synthetic-test-token',refresh_token:'synthetic-refresh-token',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:{id:uid,aud:'authenticated',role:'authenticated',email:'synthetic@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}}))},{uid})
 await page.route('https://grind.test/**',async route=>{
  const url=route.request().url(),rpc=url.split('/rpc/')[1],args=route.request().postDataJSON() as Record<string,unknown>|null
  if(url.includes('/auth/v1/token'))return route.fulfill({status:400,json:{error:'invalid_grant',error_description:'Invalid login credentials'}})
  if(url.includes('/auth/v1/logout'))return route.fulfill({status:204,body:''})
  if(!rpc)return route.fulfill({status:404,json:{message:'mock only'}})
  const p=args??{};actions.push({name:rpc,args:p});state.server_now=new Date(Date.now()+offset).toISOString()
  const open=state.sessions.find(s=>s.state==='active'||s.state==='paused')
  if(rpc==='grind_focus_start')state.sessions.unshift({id:'session-mock',subject_id:String(p.subject_id),label:String(p.label),planned_minutes:Number(p.planned_minutes),state:'active',started_at:state.server_now,running_since:state.server_now,worked_seconds:0,paid_minutes:0,day:null,evidence:null})
  if(rpc==='grind_focus_pause'&&open){open.worked_seconds+=Math.floor((Date.parse(state.server_now)-Date.parse(open.running_since!))/1000);open.running_since=null;open.state='paused'}
  if(rpc==='grind_focus_resume'&&open){open.state='active';open.running_since=state.server_now}
  if(rpc==='grind_focus_finish'&&open){open.state='completed';open.worked_seconds=300;open.paid_minutes=5;open.day=state.server_now.slice(0,10);open.running_since=null;state.balance.available_balance+=10;state.balance.net_balance+=10;state.balance.xp+=10}
  if(rpc==='grind_grade_upsert'){
   const g=p as unknown as ActionArgs['grade_upsert'];let old=state.grades.find(x=>x.id===g.grade_id);if(!old){old={...g,id:'grade-mock',awarded_amount:0,deleted_at:null};state.grades.unshift(old)}Object.assign(old,g,{id:old.id});old.awarded_amount=g.score>=16?60:25;state.balance={available_balance:60,net_balance:60,xp:60}
  }
  if(rpc==='grind_grade_delete'){const g=state.grades.find(x=>x.id===p.grade_id);if(g)g.deleted_at=state.server_now}
  if(rpc==='grind_purchase'){state.purchases.unshift({id:'ticket-mock',reward_code:String(p.reward_code),price_paid:30,status:'available'});state.balance.available_balance-=30;state.balance.net_balance-=30}
  if(rpc==='grind_purchase_refund'){state.purchases[0].status='refunded';state.balance.available_balance+=30;state.balance.net_balance+=30}
  if(rpc==='grind_purchase_redeem')state.purchases[0].status='used'
  return route.fulfill({json:state})
 })
 return {state,actions,advance:(seconds:number)=>{offset+=seconds*1000}}
}
