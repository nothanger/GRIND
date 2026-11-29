// Local synthetic fixtures only. No remote connections or client time parameters.
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
const historicalUser='33333333-3333-4333-8333-333333333333'
export async function prepareLegacyPay(admin){
 await admin.query('insert into auth.users(id) values($1)',[historicalUser])
 await admin.query("insert into public.profiles(user_id) values($1)",[historicalUser])
 const subject=(await admin.query("insert into public.subjects(user_id,name) values($1,'Historique') returning id",[historicalUser])).rows[0].id
 for(const [seconds,paid] of [[5400,90],[5400,60],[3600,0]]){
  const id=uuid()
  await admin.query("insert into public.focus_sessions(id,user_id,subject_id,planned_minutes,state,started_at,finished_at,day,worked_seconds,paid_minutes,evidence) values($1,$2,$3,90,'completed',now()-interval '3 hours',now(),(now() at time zone 'Europe/Paris')::date,$4,$5,'Historique local')",[id,historicalUser,subject,seconds,paid])
  if(paid)await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values($1,$2,'focus',$3,$3,'Historique local')",[historicalUser,'focus:'+id,paid])
 }
 return {subject,rows:await historicalRows(admin)}
}
async function historicalRows(admin){return (await admin.query("select jsonb_build_object('sessions',(select jsonb_agg(to_jsonb(s) order by id) from public.focus_sessions s where user_id=$1),'transactions',(select jsonb_agg(to_jsonb(t)-'correction_of' order by id) from public.transactions t where user_id=$1)) as value",[historicalUser])).rows[0].value}
export async function verifyProgressivePay({admin,connect,rpc,act,age,open,ok,fail,legacy}){
 assert.deepEqual(await historicalRows(admin),legacy.rows);ok(true,'upgrade preserves historical rows byte-for-value')
 const clients=[]
 const client=async(user)=>{const c=await connect('authenticated',user);clients.push(c);return c}
 const fresh=async()=>{const user=uuid();await admin.query('insert into auth.users(id) values($1)',[user]);const c=await client(user);const s=await rpc(c,'init');return {c,user,subject:s.subjects[0].id}}
 const finish=async(c,subject,minutes)=>{const s=await act(c,'focus_start',[subject,90,'Test progressif']);const id=open(s).id;await age(id,minutes*60);return act(c,'focus_finish',[id,'Travail synthétique local',true,{}])}
 const focusSum=s=>s.transactions.filter(t=>t.kind==='focus').reduce((n,t)=>n+t.amount,0)
 try{
  const old=await client(historicalUser)
  const upgraded=await finish(old,legacy.subject,5)
  ok(focusSum(upgraded)===151.25,'historical unpaid minutes count, no catch-up payment')
  ok(upgraded.deltas.amount===6.25&&upgraded.deltas.xp===6.25,'numeric RPC deltas preserve quarters')
  const main=await fresh()
  for(const [minutes,total] of [[90,90],[30,120],[30,150],[30,165],[60,195],[60,210],[60,225]]){
   const s=await finish(main.c,main.subject,minutes)
   ok(focusSum(s)===total,`server marginal total ${total} after next ${minutes} minutes`)
   ok(s.sessions.filter(x=>x.state==='completed').every(x=>x.paid_minutes===x.worked_seconds/60),'paid_minutes stores full new admissible duration')
  }
  const snap=await rpc(main.c,'snapshot')
  ok(snap.transactions.filter(t=>t.kind==='start').length===1,'daily start bonus unchanged')
  ok(snap.transactions.find(t=>t.event_key.endsWith(':minutes'))?.amount===60,'weekly 300-minute quest unchanged')
  const capped=await finish(main.c,main.subject,150)
  ok(capped.sessions.find(x=>!snap.sessions.some(previous=>previous.id===x.id)).worked_seconds===5400&&focusSum(capped)===247.5,'90-minute session cap still applies at last tier')
  const split=await fresh()
  for(let n=0;n<72;n++)await finish(split.c,split.subject,5)
  ok(focusSum(await rpc(split.c,'snapshot'))===225,'72 five-minute sessions equal 360-minute tariff')
  // Cross both boundaries within a session; repeat concurrently on two connections.
  const cross=await fresh();await finish(cross.c,cross.subject,90);await finish(cross.c,cross.subject,55)
  for(const [expected,delta] of [[152.5,7.5],[196.25,3.75]]){
   if(expected===196.25){await finish(cross.c,cross.subject,80)} // 155 -> 235
   const state=await act(cross.c,'focus_start',[cross.subject,25,'Seuil concurrent']);const id=open(state).id
   await age(id,600);const other=await client(cross.user),request=uuid()
   const args=[request,id,'Seuil vérifié',true,{}]
   const results=await Promise.all([rpc(cross.c,'focus_finish',args),rpc(other,'focus_finish',args)])
   assert.deepEqual(results[0],results[1]);ok(true,'concurrent same-request replay is exact')
   const after=results[0];ok(focusSum(after)===expected,'cross-boundary amount is marginal, not full-session rate')
   ok(after.transactions.find(t=>t.event_key==='focus:'+id).amount===delta,'exact boundary amount')
   ok(after.deltas.amount===delta,'RPC delta has no integer cast')
   ok(after.transactions.filter(t=>t.event_key==='focus:'+id).length===1,'one concurrent credit')
  }
  // Spend an exact fractional balance, then refund original integer catalogue price.
  const fractional=await fresh();let s
  for(const minutes of [90,90,65])s=await finish(fractional.c,fractional.subject,minutes)
  ok(focusSum(s)===196.25&&s.balance.net_balance===201.25&&s.balance.xp===201.25,'fractional ledger and XP aggregate exact')
  s=await act(fractional.c,'purchase',['movie']);ok(s.balance.available_balance===101.25&&s.balance.xp===201.25,'purchase preserves fractional balance and XP')
  await fail(()=>act(fractional.c,'purchase',['gaming180']))
  const ticket=s.purchases[0];s=await act(fractional.c,'purchase_refund',[ticket.id]);ok(s.balance.available_balance===201.25&&s.balance.xp===201.25,'refund keeps exact fraction')
  ok((await main.c.query('select * from public.transactions where user_id=$1',[fractional.user])).rowCount===0,'fractional transactions remain isolated by RLS')
  await act(fractional.c,'purchase',['movie']);await act(fractional.c,'purchase',['project60']);await act(fractional.c,'purchase',['gaming30'])
  const buyer=await client(fractional.user)
  const races=await Promise.allSettled([act(fractional.c,'purchase',['gaming30']),act(buyer,'purchase',['gaming30'])])
  ok(races.filter(r=>r.status==='fulfilled').length===1,'fractional balance cannot fund two concurrent purchases')
  s=await rpc(fractional.c,'snapshot');ok(s.balance.available_balance===1.25&&s.balance.xp===201.25,'quarter remainder and XP survive concurrent purchases')
  s=await act(fractional.c,'grade_upsert',[null,fractional.subject,'Note après fraction',s.profile.season_start,20,20,1])
  ok(s.balance.net_balance===101.25&&s.deltas.amount===100,'grade reward preserves existing quarter')
  s=await act(fractional.c,'grade_delete',[s.grades.find(g=>g.title==='Note après fraction').id])
  ok(s.balance.net_balance===1.25&&s.balance.xp===201.25&&s.deltas.amount===-100,'grade correction preserves exact balance and XP')
  ok((await main.c.query('select * from public.grind_balance where user_id=$1',[fractional.user])).rowCount===0,'numeric aggregate view respects RLS')
  await fail(()=>admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values($1,'invalid-fraction','focus',0.1,0.1,'Fixture')",[fractional.user]))
  // Historical day attribution is the end day, not the start day.
  const paris=await fresh();s=await act(paris.c,'focus_start',[paris.subject,5,'Paris']);const id=open(s).id
  await admin.query("update public.focus_sessions set state='paused',running_since=null,worked_seconds=300,started_at=now()-interval '13 hours' where id=$1",[id])
  s=await act(paris.c,'focus_finish',[id,'Passage de jour local',true,{}]);const day=(await admin.query("select (now() at time zone 'Europe/Paris')::date::text as d")).rows[0].d
  ok(s.sessions.find(x=>x.id===id).day===day&&focusSum(s)===5,'Paris end day for sessions crossing dates')
  const dates=(await admin.query("select (t at time zone 'Europe/Paris')::date::text as d from unnest(array['2026-03-28 23:30Z'::timestamptz,'2026-10-25 23:30Z'::timestamptz,'2026-11-29 23:01Z'::timestamptz]) t")).rows.map(x=>x.d)
  assert.deepEqual(dates,['2026-03-29','2026-10-26','2026-11-30']);ok(true,'Paris midnight and DST conversion')
 }finally{for(const c of clients)await c.end()}
}
