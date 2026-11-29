// Test infrastructure only. Never connects to the configured Supabase project.
import {readFile,readdir,mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {verifyEconomicIncident} from './economic-incident.mjs'
import {verifyNarrative} from './narrative.mjs'
import {prepareLegacyPay,verifyProgressivePay} from './progressive-pay.mjs'
import {installPermissionWitnesses,verifyPermissions} from './permissions.mjs'
import {randomUUID as uuid} from 'node:crypto'
const tools=process.env.GRIND_SQL_TOOLS
if(!tools) throw Error('Définir GRIND_SQL_TOOLS vers une installation temporaire embedded-postgres (voir README).')
const {default:EmbeddedPostgres}=await import(pathToFileURL(resolve(tools,'node_modules/embedded-postgres/dist/index.js')).href)
const dir=await mkdtemp(join(tmpdir(),'grind-pg-'))
const db=new EmbeddedPostgres({databaseDir:join(dir,'data'),port:55439,user:'postgres',password:'local-synthetic-only',persistent:false,initdbFlags:['--locale=C','--lc-messages=C'],onLog:()=>{},onError:message=>console.error(String(message))})
let admin,a,b,anon;let checks=0
const ok=(v,msg)=>{assert.ok(v,msg);checks++}
const fail=async(fn,msg)=>{await assert.rejects(fn);checks++;if(msg) void msg}
const rpc=async(c,name,args=[])=>{
 // Legacy regression scenarios explicitly confirm their full synthetic stopwatch.
 if(name==='focus_finish'&&args.length===5){
  const row=(await c.query("select least(5400,worked_seconds+case when running_since is null then 0 else greatest(0,floor(extract(epoch from (least(now(),started_at+interval '12 hours')-running_since)))::int) end)/60 as minutes from public.focus_sessions where id=$1",[args[1]])).rows[0]
  args=[...args,row?.minutes??0];args[4]=Object.fromEntries(Object.entries(args[4]).map(([k,v])=>[k,typeof v==='string'?{selected:true,evidence:v}:v]))
 }
const params=args.map((_,i)=>'$'+(i+1)).join(',');return (await c.query(`select public.grind_${name}(${params}) as result`,args)).rows[0].result}
const act=(c,name,args=[])=>rpc(c,name,[uuid(),...args])
const age=async(id,seconds)=>admin.query("update public.focus_sessions set started_at=now()-($2||' seconds')::interval,running_since=now()-($2||' seconds')::interval where id=$1",[id,seconds])
const open=s=>s.sessions.find(s=>s.state==='active'||s.state==='paused')
try{
 await db.initialise();await db.start();admin=db.getPgClient();await admin.connect()
 await admin.query(await readFile(new URL('./bootstrap.sql',import.meta.url),'utf8'))
 const witnessesBefore=await installPermissionWitnesses(admin)
 let legacy
 for(const f of (await readdir(new URL('../migrations/',import.meta.url))).sort()){
  const sql=await readFile(new URL('../migrations/'+f,import.meta.url),'utf8')
  if(f==='20261129112031_grind_v1.sql'){
   const split=sql.indexOf('\ncommit;');assert.ok(split>=0)
   const boundary=split+'\ncommit;'.length
   await admin.query(sql.slice(0,boundary))
   const schema=(await admin.query("select has_schema_privilege('authenticated','grind_private','USAGE') or has_schema_privilege('anon','grind_private','USAGE') as client_usage")).rows[0]
   ok(!schema.client_usage,'no private-schema exposure between migration transactions')
   await admin.query(sql.slice(boundary))
   legacy=await prepareLegacyPay(admin)
  }else await admin.query(sql)
 }
 const connect=async(role,user)=>{const c=db.getPgClient();await c.connect();await c.query(`set role ${role}`);if(user)await c.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);return c}
 a=await connect('authenticated','11111111-1111-4111-8111-111111111111');b=await connect('authenticated','22222222-2222-4222-8222-222222222222');anon=await connect('anon')
 await verifyPermissions({admin,authenticated:a,anon,witnessesBefore,ok})
 await fail(()=>rpc(anon,'init'));await fail(()=>anon.query('select * from public.rewards'))
 let s=await rpc(a,'init');await rpc(b,'init');const subject=s.subjects[0].id,other=s.subjects[1].id
 ok(s.balance.available_balance===0&&s.balance.xp===0,'initial zéro')
 ok((await a.query('select * from public.profiles')).rowCount===1,'RLS')
 await fail(()=>a.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(auth.uid(),'forged','focus',999,999,'forged')"))
 await fail(()=>a.query("update public.profiles set display_name='forged'"))
 s=await act(a,'focus_start',[subject,25,'premier']);let id=open(s).id
 await fail(()=>act(a,'focus_start',[subject,25,'autre']))
 await fail(()=>act(b,'focus_pause',[id]))
 await age(id,1500);const req=uuid();s=await rpc(a,'focus_finish',[req,id,'Exercices résolus',true,{}]);ok(s.balance.available_balance===30,'25m + démarrage')
 ok((await rpc(a,'focus_finish',[req,id,'Exercices résolus',true,{}])).balance.available_balance===30,'replay')
 await fail(()=>rpc(a,'focus_finish',[req,id,'Autre preuve',true,{}]));await fail(()=>act(a,'focus_finish',[id,'Exercices résolus',true,{}]))
 s=await act(a,'focus_start',[subject,25,'second']);id=open(s).id;await age(id,1500);s=await act(a,'focus_finish',[id,'Suite des exercices',true,{}]);ok(s.balance.available_balance===55,'second 25')
 s=await act(a,'focus_start',[subject,5,'court']);id=open(s).id;await age(id,299);s=await act(a,'focus_finish',[id,'Courte recherche',true,{}]);ok(s.balance.available_balance===55,'4m59 zéro')
 s=await act(a,'focus_start',[subject,5,'pause']);id=open(s).id;await age(id,300);s=await act(a,'focus_pause',[id]);ok(s.sessions.find(x=>x.id===id).worked_seconds===300,'pause accumule');s=await act(a,'focus_resume',[id]);s=await act(a,'focus_cancel',[id]);ok(s.balance.available_balance===55,'cancel zéro')
 s=await act(a,'focus_start',[subject,90,'long']);id=open(s).id;await age(id,6000);s=await act(a,'focus_finish',[id,'Travail long terminé',true,{}]);ok(s.sessions.find(x=>x.id===id).worked_seconds===5400,'cap 90')
 s=await act(a,'focus_start',[subject,90,'plafond']);id=open(s).id;await age(id,5400);s=await act(a,'focus_finish',[id,'Travail du soir',true,{}]);ok(s.sessions.find(x=>x.id===id).paid_minutes===90,'90 min admissibles sans plafond journalier')
 // Grade deltas, duplicates, references, accounting debt and chronological recalculation.
 const day=s.profile.season_start
 s=await act(a,'grade_upsert',[null,subject,'Contrôle',day,16,20,1]);let grade=s.grades.find(g=>g.title==='Contrôle');ok(grade.awarded_amount===60,'grade 16')
 await fail(()=>act(b,'grade_delete',[grade.id]));await fail(()=>act(b,'grade_upsert',[null,subject,'Intrusion',day,20,20,1]))
 await fail(()=>act(a,'grade_upsert',[null,subject,' contrôle ',day,16,20,1]))
 await fail(()=>act(a,'grade_upsert',[null,subject,'Précision',day,1.111,20,1]))
 await fail(()=>act(a,'grade_upsert',[null,subject,'Futur','2099-01-01',16,20,1]))
 let before=s.balance.net_balance;s=await act(a,'grade_upsert',[grade.id,subject,'Contrôle',day,14,20,2]);ok(s.balance.net_balance===before-35,'correction -35')
 before=s.balance.net_balance;s=await act(a,'grade_upsert',[grade.id,subject,'Contrôle',day,14,20,2]);ok(s.balance.net_balance===before,'même note zéro delta')
 s=await act(a,'grade_delete',[grade.id]);ok(s.balance.net_balance===before-25,'suppression -25');await fail(()=>act(a,'grade_upsert',[grade.id,subject,'Contrôle',day,20,20,1]))
 const yesterday=new Date(day+'T12:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-1);const old=yesterday.toISOString().slice(0,10)
 s=await act(a,'grade_upsert',[null,other,'Référence',old,10,20,1]);const reference=s.grades.find(g=>g.title==='Référence');ok(reference.awarded_amount===0,'ancienne zéro')
 s=await act(a,'grade_upsert',[null,other,'Progression',day,12,20,1]);let next=s.grades.find(g=>g.title==='Progression');ok(next.awarded_amount===40,'progression exacte +25')
 s=await act(a,'grade_upsert',[reference.id,other,'Référence',old,11,20,1]);ok(s.grades.find(g=>g.id===next.id).awarded_amount===15,'recalcul note suivante')
 s=await act(a,'grade_upsert',[reference.id,subject,'Référence déplacée',old,11,20,1]);ok(s.grades.find(g=>g.id===next.id).awarded_amount===15,'changement matière')
 // User B exactly 30 G; two independent connections compete for one ticket.
 let bs=await rpc(b,'grind_snapshot'.replace('grind_',''));const subjB=bs.subjects[0].id
 bs=await act(b,'focus_start',[subjB,25,'concurrence']);id=open(bs).id;await age(id,1500);bs=await act(b,'focus_finish',[id,'Travail personnel',true,{}]);ok(bs.balance.available_balance===30,'B 30 G')
 const b2=await connect('authenticated','22222222-2222-4222-8222-222222222222')
 const buys=await Promise.allSettled([act(b,'purchase',['gaming30']),act(b2,'purchase',['gaming30'])]);await b2.end();ok(buys.filter(x=>x.status==='fulfilled').length===1,'achat concurrent un succès')
 bs=await rpc(b,'snapshot');let ticket=bs.purchases[0];ok(bs.balance.available_balance===0&&bs.purchases.length===1,'un ticket')
 await fail(()=>act(a,'purchase_refund',[ticket.id]));const xp=bs.balance.xp;const refundReq=uuid();bs=await rpc(b,'purchase_refund',[refundReq,ticket.id]);ok(bs.balance.available_balance===30&&bs.balance.xp===xp,'refund XP stable');await rpc(b,'purchase_refund',[refundReq,ticket.id]);await fail(()=>act(b,'purchase_refund',[ticket.id]))
 bs=await act(b,'purchase',['gaming30']);ticket=bs.purchases.find(p=>p.status==='available');bs=await act(b,'purchase_redeem',[ticket.id]);await fail(()=>act(b,'purchase_refund',[ticket.id]))
 bs=await act(b,'grade_upsert',[null,subjB,'Dette',day,20,20,1]);const debt=bs.grades.find(g=>g.title==='Dette');await act(b,'purchase',['movie']);bs=await act(b,'grade_delete',[debt.id]);ok(bs.balance.net_balance===-100&&bs.balance.available_balance===0,'net négatif');await fail(()=>act(b,'purchase',['social15']))
 // Mission thresholds fixture admin only, isolated user A ledger.
 const mon=(await admin.query("select date_trunc('week',now() at time zone 'Europe/Paris')::date::text as day")).rows[0].day
 await admin.query("delete from public.transactions where user_id=$1 and kind='quest'",['11111111-1111-4111-8111-111111111111'])
 for(let i=0;i<5;i++)await admin.query("insert into public.focus_sessions(user_id,subject_id,planned_minutes,state,started_at,finished_at,day,worked_seconds,evidence) values($1,$2,90,'completed',now()-interval '2 hours',now(),$3::date+$4::integer,3600,'fixture locale')",['11111111-1111-4111-8111-111111111111',s.subjects[i%3].id,mon,i])
 for(let i=0;i<2;i++)await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label,day) values($1,'task:'||($2::date+$3::integer)||':prepare','task',15,15,'fixture locale',$2::date+$3::integer) on conflict do nothing",['11111111-1111-4111-8111-111111111111',mon,i])
 s=await act(a,'focus_start',[subject,5,'seuil missions']);id=open(s).id;await age(id,300);s=await act(a,'focus_finish',[id,'Mission validée par focus',true,{}]);const awards=s.transactions.filter(t=>t.kind==='quest');ok(awards.length===4&&awards.reduce((n,t)=>n+t.amount,0)===180,'4 missions exactes')
 s=await act(a,'focus_start',[subject,5,'rejeu missions']);id=open(s).id;await age(id,300);s=await act(a,'focus_finish',[id,'Nouvelle quête validée',true,{}]);ok(s.transactions.filter(t=>t.kind==='quest').length===4,'missions uniques')
 // Concurrency on finishing the same session and one daily task bonus.
 let c=await connect('authenticated','11111111-1111-4111-8111-111111111111')
 s=await act(a,'focus_start',[subject,5,'double fin']);id=open(s).id;await age(id,300)
 await fail(()=>act(b,'focus_cancel',[id]));await fail(()=>act(a,'focus_finish',[id,'Preuve',false,{}]));await fail(()=>act(a,'focus_finish',[id,'x',true,{}]));await fail(()=>act(a,'focus_finish',[id,'Preuve',true,{unknown:'Preuve'}]))
 const beforeTask=(await rpc(a,'snapshot')).balance.net_balance
 const finishes=await Promise.allSettled([act(a,'focus_finish',[id,'Exercice difficile résolu',true,{difficult:'Méthode détaillée'}]),act(c,'focus_finish',[id,'Exercice difficile résolu',true,{difficult:'Méthode détaillée'}])]);await c.end()
 ok(finishes.filter(x=>x.status==='fulfilled').length===1,'fin concurrente unique')
 s=await rpc(a,'snapshot');ok(s.balance.net_balance===beforeTask+10+s.transactions.find(t=>t.event_key==='focus:'+id).amount,'un bonus et minutes au taux progressif')
 const afterTask=s.balance.net_balance
 s=await act(a,'focus_start',[subject,5,'deuxième bonus']);id=open(s).id;await age(id,300);s=await act(a,'focus_finish',[id,'Nouvel exercice difficile',true,{difficult:'Autre méthode détaillée'}]);ok(s.balance.net_balance===afterTask+s.transactions.find(t=>t.event_key==='focus:'+id).amount,'bonus journalier unique')
 // Old wall-clock session: resume is rejected, finish is safe and capped.
 s=await act(a,'focus_start',[subject,90,'expiration']);id=open(s).id;await age(id,45000)
 await fail(()=>act(a,'focus_pause',[id]));s=await act(a,'focus_finish',[id,'Travail arrêté à la limite',true,{}]);ok(s.sessions.find(x=>x.id===id).worked_seconds===5400,'12 h clôture propre')
 // Gains after a correction compensate the negative net without opening purchases.
 bs=await act(b,'focus_start',[subjB,5,'compensation']);id=open(bs).id;await age(id,300);bs=await act(b,'focus_finish',[id,'Exercice personnel',true,{}]);ok(bs.balance.net_balance===-95&&bs.balance.available_balance===0,'gain compense dette')
 // Ticket weekend rule tested on the actual server day, no client timestamps.
 s=await act(a,'purchase',['gaming180']);const weekendTicket=s.purchases.find(p=>p.reward_code==='gaming180'&&p.status==='available')
 const weekend=(await admin.query("select extract(isodow from now() at time zone 'Europe/Paris')>=6 as value")).rows[0].value
 if(weekend){await act(a,'purchase_redeem',[weekendTicket.id]);await fail(()=>act(a,'purchase_refund',[weekendTicket.id]))}else{await fail(()=>act(a,'purchase_redeem',[weekendTicket.id]));await act(a,'purchase_refund',[weekendTicket.id])}
 const unauth=await connect('authenticated');await fail(()=>rpc(unauth,'init'));await fail(()=>unauth.query('select grind_private.recalculate_grades()'));await fail(()=>unauth.query('select grind_private.evaluate_quests()'));await unauth.end()
 const sameReq=uuid();await rpc(a,'profile_update',[sameReq,'  Nouveau nom  ']);s=await rpc(a,'profile_update',[sameReq,'Nouveau nom']);ok(s.profile.display_name==='Nouveau nom','payload normalisé')
 await fail(()=>rpc(a,'subject_create',[sameReq,'Nouveau nom']));await fail(()=>act(a,'subject_create',[' mathématiques ']));await fail(()=>act(a,'purchase',['reward-forged']))
 s=await act(a,'subject_create',['Matière ajoutée légitimement']);ok(s.subjects.some(x=>x.name==='Matière ajoutée légitimement'),'création de matière autorisée')
 ok(!(await rpc(b,'snapshot')).subjects.some(x=>x.name==='Matière ajoutée légitimement'),'isolation de la matière créée')
 ok((await admin.query("select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity")).rows[0].n===0,'RLS partout')
 await verifyProgressivePay({admin,connect,rpc,act,age,open,ok,fail,legacy})
 await verifyEconomicIncident({admin,connect,rpc,act,age,open,ok,fail})
 await verifyNarrative({admin,connect,rpc,ok,fail})
 console.log(`SQL PostgreSQL réel : ${checks} contrôles réussis, dont concurrence achats, RLS A/B/anon, idempotence et économie.`)
}finally{for(const c of [a,b,anon,admin])if(c)await c.end();await db.stop();await rm(dir,{recursive:true,force:true})}
