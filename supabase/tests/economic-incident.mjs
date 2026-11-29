import {randomUUID as uuid} from 'node:crypto'
import {readFile} from 'node:fs/promises'
export async function verifyEconomicIncident({admin,connect,rpc,act,age,open,ok,fail}){
 const user=uuid();await admin.query('insert into auth.users(id) values($1)',[user]);const c=await connect('authenticated',user),c2=await connect('authenticated',user)
 try{
  let s=await rpc(c,'init');const subject=s.subjects[0].id
  s=await act(c,'focus_start',[subject,90,'Confirmation']);let id=open(s).id;await age(id,5400)
  const finish=(minutes,bonuses={},request=uuid())=>rpc(c,'focus_finish',[request,id,'Travail effectif confirmé',true,bonuses,minutes])
  for(const minutes of [-1,91,null])await fail(()=>finish(minutes),'invalid effective minutes')
  await fail(()=>c.query("select grind_private.act('focus_finish',$1,$2::jsonb)",[uuid(),JSON.stringify({session_id:id,evidence:'preuve valide',own_work:true,bonuses:{},effective_minutes:60.5})]))
  await fail(()=>c.query("select grind_private.act('focus_finish',$1,$2::jsonb)",[uuid(),JSON.stringify({session_id:id,evidence:'preuve valide',own_work:true,bonuses:{}})]))
  for(const bonus of ['Non',{selected:false,evidence:'Preuve'},{selected:true,evidence:' Non '},{selected:true,evidence:'ab'},{selected:true,evidence:null}])await fail(()=>finish(60,{prepare:bonus}),'invalid bonus')
  const req=uuid();s=await finish(60,{},req)
  ok(s.sessions.find(x=>x.id===id).worked_seconds===3600,'90 timed → 60 effective persisted')
  ok(s.balance.net_balance===65&&s.balance.xp===65,'60 minutes + 5 first effort, no bonus')
  ok((await finish(60,{},req)).balance.net_balance===65,'finish replay')
  await fail(()=>finish(59,{},req),'same request with changed duration')
  s=await act(c,'focus_start',[subject,5,'Après correction']);id=open(s).id;await age(id,300)
  await fail(()=>finish(6),'duration cannot exceed real timer')
  s=await finish(5,{prepare:{selected:true,evidence:'Préparation effective'}})
  const bonus=s.transactions.find(t=>t.kind==='task');ok(bonus.amount===15,'explicit yes earns bonus')
  await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label,day,correction_of) values($1,$2,'correction',-15,-15,'Correction synthétique',$3,$4)",[user,'test-correction:'+bonus.id,bonus.day,bonus.id])
  s=await act(c,'focus_start',[subject,5,'Bonus à nouveau']);id=open(s).id;await age(id,300)
  const args=[uuid(),id,'Préparation réelle',true,{prepare:{selected:true,evidence:'Nouvelle préparation'}},5]
  const results=await Promise.allSettled([rpc(c,'focus_finish',args),rpc(c2,'focus_finish',args)])
  ok(results.every(r=>r.status==='fulfilled'),'concurrent same request safely replayed')
  s=await rpc(c,'snapshot');ok(s.transactions.filter(t=>t.kind==='task').length===2,'revoked bonus available once again')
  s=await act(c,'focus_start',[subject,5,'Pas deux bonus']);id=open(s).id;await age(id,300);s=await finish(5,{prepare:{selected:true,evidence:'Autre préparation'}})
  ok(s.transactions.filter(t=>t.kind==='task').length===2,'daily uniqueness after re-award')
  // Exact incident fingerprint, isolated synthetic account; repair is admin-only.
  const victim=uuid(),session=uuid();await admin.query('insert into auth.users(id) values($1)',[victim]);await admin.query('insert into public.profiles(user_id) values($1)',[victim])
  const sub=(await admin.query("insert into public.subjects(user_id,name) values($1,'Incident synthétique') returning id",[victim])).rows[0].id
  await admin.query("insert into public.focus_sessions(id,user_id,subject_id,planned_minutes,state,started_at,finished_at,day,worked_seconds,paid_minutes,evidence) values($1,$2,$3,90,'completed','2026-11-29 15:00+00','2026-11-29 17:49:37.866419+00','2026-11-29',5400,90,'Fixture synthétique')",[session,victim,sub])
  for(const [key,kind,amount,label] of [['focus:'+session,'focus',90,'Travail'],['start:2026-11-29','start',5,'Premier effort du jour'],['task:2026-11-29:prepare','task',15,'Bonus prepare : Non'],['task:2026-11-29:difficult','task',10,'Bonus difficult : Non']])await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label,day) values($1,$2,$3,$4,$4,$5,'2026-11-29')",[victim,key,kind,amount,label])
  const original=(await admin.query('select * from public.transactions where user_id=$1 order by id',[victim])).rows
  const repair=await readFile(new URL('../repair-20261129-economic-incident.sql',import.meta.url),'utf8')
  await admin.query(repair);await admin.query(repair)
  let rows=(await admin.query('select * from public.transactions where user_id=$1 order by id',[victim])).rows
  ok(rows.length===7,'repair twice: only 3 corrections, original history preserved')
  ok(original.every(t=>JSON.stringify(t)===JSON.stringify(rows.find(r=>r.id===t.id))),'original entries unchanged')
  ok(rows.reduce((n,t)=>n+Number(t.amount),0)===65&&rows.reduce((n,t)=>n+Number(t.xp_delta),0)===65,'repair net and XP 65')
  const fixed=(await admin.query('select worked_seconds,paid_minutes from public.focus_sessions where id=$1',[session])).rows[0]
  ok(fixed.worked_seconds===3600&&fixed.paid_minutes===60,'repair statistics and daily accumulation use 60 min')
  // Partial earlier regularizations are retained; debit only the missing 40 G.
  await admin.query("delete from public.transactions where user_id=$1 and kind='correction'",[victim])
  for(const [key,value] of [['focus:'+session,10],['task:2026-11-29:prepare',5]])await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label,day,correction_of) select user_id,'prior:'||id,'correction',-($3::numeric),-($3::numeric),'Correction antérieure',day,id from public.transactions where user_id=$1 and event_key=$2",[victim,key,value])
  const admin2=await connect('postgres')
  try{await Promise.all([admin.query(repair),admin2.query(repair)])}finally{await admin2.end()}
  rows=(await admin.query('select * from public.transactions where user_id=$1 order by id',[victim])).rows
  ok(rows.length===9&&rows.reduce((n,t)=>n+Number(t.amount),0)===65,'partial corrections and concurrent repair: only remaining 40 G debited')
  await admin.query("update public.transactions set amount=-31,xp_delta=-31 where user_id=$1 and event_key=$2",[victim,'prior:'+original.find(t=>t.kind==='focus').id])
  await fail(()=>admin.query(repair),'overcorrected history rejected atomically');await admin.query('rollback')
  await fail(()=>c.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label,correction_of) values($1,'forged-correction','correction',-10,-10,'forged',$2)",[user,bonus.id]),'direct correction refused')
 }finally{await c.end();await c2.end()}
}
