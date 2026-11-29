import {randomUUID as uuid} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import {isDeepStrictEqual} from 'node:util'
import {performance} from 'node:perf_hooks'
import {syntheticCampaign} from './narrative-fixture.mjs'
export async function verifyNarrative(ctx){
 const {admin,connect,rpc,ok,fail}=ctx,clients=[]
 try{
  const content=process.env.GRIND_NARRATIVE_FIXTURE?JSON.parse(await readFile(process.env.GRIND_NARRATIVE_FIXTURE,'utf8')):syntheticCampaign()
  const all=content.chapters.flatMap(ch=>ch.scenes),choices=content.chapters.filter(ch=>ch.choice).map(ch=>ch.choice)
  const index=id=>all.findIndex(s=>s.id===id)
  const identityGates=Object.values(content.characters).flatMap(c=>[{name:c.name,at:index(c.reveal_at)},...(c.later_name?[{name:c.later_name,at:index(c.later_name_reveal_at)}]:[])])
  const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const client=async id=>{const c=await connect('authenticated',id);clients.push(c);return c}
  const fresh=async(xp=0)=>{const id=uuid();await admin.query('insert into auth.users values($1)',[id]);const c=await client(id),native=await rpc(c,'init');if(xp)await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values($1,'fixture-xp','focus',$2,$2,'Synthetic fixture')",[id,xp]);return {id,c,native}}
  const read=c=>timed(()=>rpc(c,'story_snapshot'))
  const action=(c,name,p={})=>timed(()=>rpc(c,'story_action',[uuid(),name,p]))
  const testsStart=performance.now(),timings=[]
  const timed=async fn=>{const t=performance.now();try{return await fn()}finally{timings.push(performance.now()-t)}}
  const a=await fresh(),b=await fresh(),anon=await connect('anon');clients.push(anon)
  ok((await read(a.c)).enabled===false,'disabled without a server-enabled source')
  const campaign=(await admin.query('insert into grind_private.narrative_campaigns(source_key,version,content,enabled,calibration_verified) values($1,1,$2,false,true) returning id',[uuid(),content])).rows[0].id
  for(const role of ['anon','authenticated','grind_acl_inheritor']){
   for(const table of ['narrative_campaigns','narrative_progress','narrative_scenes','school_events','event_sessions','narrative_journal','narrative_requests']){
    const r=(await admin.query('select has_table_privilege($1,$2,\'SELECT,INSERT,UPDATE,DELETE,TRUNCATE\') as allowed',[role,'grind_private.'+table])).rows[0]
    ok(!r.allowed,'no effective client access to private tables')
   }
  }
  await fail(()=>rpc(anon,'story_snapshot'));await fail(()=>a.c.query('select * from grind_private.narrative_campaigns'))
  await fail(()=>admin.query("select grind_private.narrative_api('snapshot',null,'{}')"))
  await admin.query('update grind_private.narrative_campaigns set enabled=true where id=$1',[campaign])
  let state=await read(a.c);ok(state.scenes.length===0&&state.can_advance,'no unsolicited reading simulation')
  await fail(()=>action(a.c,'advance',{user_id:b.id}));await fail(()=>action(a.c,'advance',{scene_id:'x'.repeat(5000)}))
  state=await action(a.c,'advance');ok(state.scenes.length===1,'only first disclosure returned')
  const first=state.scenes[0].id
  for(const ch of content.chapters.slice(1))ok(!JSON.stringify(state).includes(ch.title),'no future chapter title')
  await fail(()=>action(b.c,'advance',{scene_id:first}));await fail(()=>action(a.c,'choose',{scene_id:first,option_id:uuid()}))
  for(let i=1;i<content.chapters[0].scenes.length;i++)state=await action(a.c,'advance',{scene_id:state.scenes.at(-1).id})
  await fail(()=>action(a.c,'advance',{scene_id:state.scenes.at(-1).id}))
  // Snapshot unlocks are monotone after official XP corrections.
  const threshold=content.chapters[1].xp_milestone_proposed
  await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values($1,'fixture-gate','focus',$2,$2,'Synthetic fixture')",[a.id,threshold]);await read(a.c)
  await admin.query("insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values($1,'fixture-correction','grade',$2,$2,'Synthetic fixture')",[a.id,-threshold]);state=await action(a.c,'advance',{scene_id:state.scenes.at(-1).id});ok(state.scenes.length>content.chapters[0].scenes.length,'disclosures do not relock after XP correction')
  // Full, partial and omitted choices; compare actual production SQL rendering.
  let paths=[[]];for(const choice of choices)paths=paths.flatMap(path=>[null,...choice.options.map(o=>o.id)].map(v=>[...path,v]))
  if(process.env.GRIND_NARRATIVE_FAST)paths=paths.slice(0,1)
  for(const path of paths){
   const user=await fresh(content.chapters.at(-1).xp_milestone_proposed),known={};let current=await read(user.c)
   for(let i=0;i<all.length;i++){
    const before=current.scenes.at(-1)?.id
    current=await action(user.c,'advance',before?{scene_id:before}:{})
    const dto=current.scenes.at(-1)
    ok(dto.content.text===all[i].text,'authored scene delivered verbatim')
    for(const gate of identityGates)if(gate.at>i)ok(!new RegExp('(?<![\\p{L}\\p{N}_])'+escape(gate.name)+'(?![\\p{L}\\p{N}_])','iu').test(JSON.stringify(dto)),'no future identity in any disclosure field')
    ok(!['editor_only_title','synopsis_editor_only','characters','choice_callbacks','xp_thresholds'].some(key=>JSON.stringify(current).includes('\"'+key+'\":')),'no editorial metadata in API response')
    const expected=content.choice_callbacks.filter(cb=>cb.at===all[i].id&&known[cb.choice]).map(cb=>cb.variants[known[cb.choice]])
    ok(JSON.stringify(dto.content.additions)===JSON.stringify(expected),'only confirmed callbacks in authored order')
    for(let j=0;j<all[i].dialogue.length;j++){
     const actor=content.characters[all[i].dialogue[j].speaker]
     const name=actor.later_name_reveal_at&&index(actor.later_name_reveal_at)<i?actor.later_name:index(actor.reveal_at)<i?actor.name:'…'
     ok(dto.content.dialogue[j].speaker===name,'speaker identity uses pre-scene disclosure state')
    }
    const choice=choices.find(ch=>content.chapters.find(c=>c.choice===ch)?.scenes.at(-1).id===all[i].id)
    if(choice){
     const select=path[choices.indexOf(choice)]
     ok(!JSON.stringify(dto).includes(choice.options[0].reply)&&!JSON.stringify(dto).includes(choice.options[1].reply),'unselected replies withheld')
     if(select){const opt=choice.options.findIndex(o=>o.id===select);current=await action(user.c,'choose',{scene_id:dto.id,option_id:dto.content.choice.options[opt].id});known[choice.id]=select;ok(current.scenes.at(-1).content.choice.selected.reply===choice.options[opt].reply,'selected reply only')}
    }
    for(const future of all.slice(i+1))ok(!JSON.stringify(current).includes(future.text),'future scene body withheld')
   }
   ok(current.complete,'all paths reach completion')
   ok(current.scenes.every((s,i)=>s.content.text===all[i].text),'saved disclosures remain distinct and ordered')
   const oldChoice=current.scenes.find(s=>s.content.choice)
   if(oldChoice){const options=oldChoice.content.choice.options,selected=oldChoice.content.choice.selected;await fail(()=>action(user.c,'choose',{scene_id:oldChoice.id,option_id:options.find(o=>o.id!==selected?.id).id}))}
   const net=(await rpc(user.c,'snapshot')).balance
   ok(net.net_balance===content.chapters.at(-1).xp_milestone_proposed&&net.xp===net.net_balance,'narrative never pays XP or G')
   await fail(()=>action(user.c,'choose',{scene_id:current.scenes.find(x=>x.content.choice)?.id,option_id:uuid()}))
  }
  // Concurrent advancement with one request returns one disclosure and one immutable reply.
  const concurrent=await fresh(),other=await client(concurrent.id),request=uuid()
  const pair=await Promise.all([rpc(concurrent.c,'story_action',[request,'advance',{}]),rpc(other,'story_action',[request,'advance',{}])]);ok(JSON.stringify(pair[0])===JSON.stringify(pair[1]),'concurrent idempotence')
  await fail(()=>rpc(concurrent.c,'story_action',[request,'preferences',{enabled:false}]))
  state=await action(concurrent.c,'preferences',{enabled:false});ok(state.scenes.length===0&&!state.reading_enabled,'disabled reading sends no text')
  state=await action(concurrent.c,'preferences',{enabled:true});ok(state.scenes.length===1,'preference persists disclosure')
  await action(concurrent.c,'reset',{confirm:true});ok((await read(concurrent.c)).scenes.length===0,'explicit reset is isolated')
  ok((await rpc(concurrent.c,'story_action',[request,'advance',{}])).scenes.length===0,'reset cannot replay an old disclosure response')
  // Calendar and outcomes exercise real SQL, existing grades and school sessions.
  const user=await fresh(),subject=user.native.subjects[0].id,day=(await read(user.c)).server_day
  const shift=n=>{const d=new Date(day+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
  const make=async(kind='written',when=day,graded=true)=>{const s=await action(user.c,'event_save',{title:'Synthetic event',subject_id:subject,kind,day:when,time:null,graded,goal_days:2});return s.events.find(e=>e.id===s.selected_event)}
  const baseline=(await rpc(user.c,'snapshot')).balance
  const boundaryValues=[...new Set([0,20,...content.outcome_bands.map(b=>b.min),...content.outcome_bands.map(b=>b.max_exclusive).filter(v=>v!==undefined).map(v=>v-0.01),8.5/14*20])]
  for(const kind of content.event_archetypes.map(a=>a.id)){
   for(const value of boundaryValues){
    const event=await make(kind),grade=uuid(),maximum=value===8.5/14*20?14:20,score=maximum===14?8.5:value
    await admin.query('insert into public.grades(id,user_id,subject_id,title,assessment_date,score,out_of,coefficient) values($1,$2,$3,$4,$5,$6,$7,1)',[grade,user.id,subject,uuid(),day,score,maximum])
    state=await action(user.c,'event_result',{event_id:event.id,grade_id:grade,confirm_date:false})
    let resolved=state.events.find(e=>e.id===event.id)
    const band=content.outcome_bands.find(b=>value>=b.min&&(b.max_exclusive!==undefined?value<b.max_exclusive:value<=b.max_inclusive))
    const expected=content.event_archetypes.find(a=>a.id===kind).outcomes[band.id]
    ok(resolved.fragment.text===expected.text&&resolved.state==='resolved','correct outcome for each type and boundary')
    const revision=resolved.revision;await read(user.c);ok((await read(user.c)).events.find(e=>e.id===event.id).revision===revision,'repeated reconciliation is idempotent')
    await admin.query('update public.grades set score=1,out_of=20 where id=$1',[grade]);state=await read(user.c);resolved=state.events.find(e=>e.id===event.id)
    ok(resolved.revision===revision+1&&state.journal.filter(j=>j.body.next).length===1,'correction replaces exactly one fragment')
   }
  }
  let event=await make('written',shift(3)),second=await make('oral',shift(3))
  const session=uuid();await admin.query("insert into public.focus_sessions(id,user_id,subject_id,planned_minutes,state,started_at,finished_at,day,worked_seconds,paid_minutes,evidence) values($1,$2,$3,25,'completed',now()-interval '1 hour',now()+interval '1 second',$4,1500,25,'Synthetic fixture')",[session,user.id,subject,day])
  state=await action(user.c,'event_link_session',{event_id:event.id,session_id:session});ok(state.events.find(e=>e.id===event.id).preparation_days===1,'one real preparation day')
  await action(user.c,'event_link_session',{event_id:event.id,session_id:session});await fail(()=>action(user.c,'event_link_session',{event_id:second.id,session_id:session}))
  state=await action(user.c,'event_link_session',{event_id:second.id,session_id:session,confirm_multiple:true});ok(state.events.find(e=>e.id===second.id).preparation_days===1,'explicit multiple association without inflated days')
  await fail(()=>action(b.c,'event_select',{event_id:event.id}));await fail(()=>action(user.c,'event_select',{event_id:uuid()}))
  state=await action(user.c,'event_save',{event_id:event.id,title:'Synthetic reschedule',subject_id:subject,kind:'written',day:shift(7),time:'13:30',graded:true,goal_days:1});event=state.events.find(e=>e.id===event.id)
  ok(event.preparation_days===1&&event.state==='ready','reschedule retains valid preparation and goal edit')
  const cancelled=await action(user.c,'event_cancel',{event_id:event.id});ok(cancelled.events.find(e=>e.id===event.id).fragment===null,'cancellation has no fragment')
  await fail(()=>action(user.c,'event_result',{event_id:event.id,grade_id:uuid()}))
  event=await make('generic',shift(-1),false);state=await action(user.c,'event_complete',{event_id:event.id,confirm:true});ok(state.events.find(e=>e.id===event.id).state==='resolved'&&state.events.find(e=>e.id===event.id).fragment===null,'ungraded resolution')
  event=await make('oral',shift(-2));state=await read(user.c);ok(state.events.find(e=>e.id===event.id).state==='awaiting_result','past event without fabricated result')
  await action(user.c,'event_wait',{event_id:event.id});state=await action(user.c,'event_archive',{event_id:event.id});ok(state.events.find(e=>e.id===event.id).fragment===null,'archive without grade')
  const after=(await rpc(user.c,'snapshot')).balance;ok(JSON.stringify(after)===JSON.stringify(baseline),'calendar and corrections do not mutate accounting')
  // Distinct preparation days, bounded variants and schedule revisions.
  let series=await make('written',shift(10));await admin.query("update grind_private.school_events set created_at=now()-interval '20 days' where user_id=$1 and id=$2",[user.id,series.id])
  const template=content.event_archetypes.find(a=>a.id==='written'),subjectName=user.native.subjects[0].name
  const format=(text,eventDay=series.day)=>text.replace(/\{(subject|date)\}/g,(_,key)=>key==='subject'?subjectName:eventDay.split('-').reverse().join('/'))
  const repeated=[template.stages.prep_repeat,...template.prep_repeat_variants].map(t=>format(t))
  for(let i=0;i<6;i++){
   const id=uuid(),when=shift(-7+i)
   await admin.query("insert into public.focus_sessions(id,user_id,subject_id,planned_minutes,state,started_at,finished_at,day,worked_seconds,paid_minutes,evidence) values($1,$2,$3,25,'completed',($4::date+time '10:00') at time zone 'Europe/Paris',($4::date+time '10:25') at time zone 'Europe/Paris',$4,1500,25,'Synthetic fixture')",[id,user.id,subject,when])
   state=await action(user.c,'event_link_session',{event_id:series.id,session_id:id})
   ok(state.events.find(e=>e.id===series.id).preparation_days===i+1,'preparation counts distinct real days')
   ok(state.journal.filter(j=>repeated.includes(j.body.text)).length===Math.min(i,3),'bounded preparation variants and once-per-day behavior')
   await action(user.c,'event_link_session',{event_id:series.id,session_id:id})
  }
  ok(state.journal.filter(j=>j.body.text===format(template.stages.prep_ready)).length===1,'one readiness entry per personal goal')
  const edit=when=>action(user.c,'event_save',{event_id:series.id,title:series.title,subject_id:subject,kind:series.kind,day:when,time:null,graded:true,goal_days:2})
  state=await edit(shift(-6));ok(state.events.find(e=>e.id===series.id).preparation_days===1,'earlier date excludes ineligible later preparation without deleting links')
  state=await edit(shift(12));ok(state.events.find(e=>e.id===series.id).preparation_days===6,'rescheduling restores the valid preparation set')
  ok(state.journal.filter(j=>[format(template.stages.prep_ready),format(template.stages.prep_ready,shift(12))].includes(j.body.text)).length===1,'reschedule alone does not duplicate readiness')
  for(const role of ['anon','authenticated','grind_acl_inheritor'])ok(!(await admin.query("select has_sequence_privilege($1,'grind_private.narrative_journal_order','USAGE,SELECT,UPDATE') allowed",[role])).rows[0].allowed,'journal order sequence is private')
  // Real owner guards, civil dates and confirmation gates are independent of fiction.
  event=await make('written',shift(3))
  const foreignGrade=uuid();await admin.query('insert into public.grades(id,user_id,subject_id,title,assessment_date,score,out_of,coefficient) values($1,$2,$3,$4,$5,10,20,1)',[foreignGrade,b.id,b.native.subjects[0].id,uuid(),day])
  await fail(()=>action(user.c,'event_result',{event_id:event.id,grade_id:foreignGrade,confirm_date:true}))
  await fail(()=>admin.query('update grind_private.school_events set grade_id=$1 where user_id=$2 and id=$3',[foreignGrade,user.id,event.id]))
  const earlyGrade=uuid();await admin.query('insert into public.grades(id,user_id,subject_id,title,assessment_date,score,out_of,coefficient) values($1,$2,$3,$4,$5,10,20,1)',[earlyGrade,user.id,subject,uuid(),day])
  await fail(()=>action(user.c,'event_result',{event_id:event.id,grade_id:earlyGrade,confirm_date:false}))
  state=await action(user.c,'event_result',{event_id:event.id,grade_id:earlyGrade,confirm_date:true});ok(state.events.find(e=>e.id===event.id).day===day,'early result needs explicit real-date confirmation')
  event=await make('generic',shift(3),false)
  await fail(()=>action(user.c,'event_complete',{event_id:event.id,confirm:true}))
  state=await action(user.c,'event_complete',{event_id:event.id,confirm:true,confirm_date:true,actual_day:day});ok(state.events.find(e=>e.id===event.id).day===day,'ungraded completion confirms real day')
  const civil=await make('practical','2027-03-28');ok(civil.day==='2027-03-28','date-only DST boundary remains a civil date')
  for(const [score,maximum] of [['NaN',20],['Infinity',20],[1,0],[-1,20],[21,20]])await fail(()=>admin.query('insert into public.grades(user_id,subject_id,title,assessment_date,score,out_of,coefficient) values($1,$2,$3,$4,$5,$6,1)',[user.id,subject,uuid(),day,score,maximum]))
  const racing=await fresh(),racingOther=await client(racing.id),opened=await action(racing.c,'advance'),sid=opened.scenes[0].id
  const competition=await Promise.allSettled([action(racing.c,'advance',{scene_id:sid}),action(racingOther,'advance',{scene_id:sid})]);ok(competition.filter(r=>r.status==='fulfilled').length===1,'different concurrent requests cannot skip a disclosure')
  await racing.c.query('begin');await read(racing.c);ok((await racing.c.query("select current_setting('response.headers') h")).rows[0].h.includes('no-store'),'RPC responses prohibit browser caching');await racing.c.query('rollback')
  if(process.env.GRIND_NARRATIVE_PROVISION){
   await admin.query(await readFile(process.env.GRIND_NARRATIVE_PROVISION,'utf8'))
   const loaded=(await admin.query('select * from grind_private.narrative_campaigns where source_key=$1 and version=1',[content.campaign_id])).rows[0]
   ok(loaded&&!loaded.enabled&&loaded.calibration_verified,'private import remains disabled and calibrated')
   ok(isDeepStrictEqual(loaded.content,content),'private import preserves complete authored content')
   ok(loaded.xp_thresholds.length===content.chapters.length&&loaded.xp_thresholds.at(-1)<=1500,'native XP calibration is provisioned')
   await admin.query('update grind_private.narrative_campaigns set enabled=false where enabled');await admin.query('update grind_private.narrative_campaigns set enabled=true where id=$1',[loaded.id])
   const calibrated=await fresh(loaded.xp_thresholds[1]);let s=await read(calibrated.c)
   for(let i=0;i<=content.chapters[0].scenes.length;i++)s=await action(calibrated.c,'advance',s.scenes.length?{scene_id:s.scenes.at(-1).id}:{})
   ok(s.scenes.length===content.chapters[0].scenes.length+1,'server uses the calibrated schedule')
  }
  const persistent=await fresh(),creationRequest=uuid(),creationPayload={title:'Synthetic idempotence fixture',subject_id:null,kind:'generic',day,graded:false,goal_days:null}
  const created=await rpc(persistent.c,'story_action',[creationRequest,'event_save',creationPayload])
  await action(persistent.c,'reset',{confirm:true})
  const replayed=await rpc(persistent.c,'story_action',[creationRequest,'event_save',creationPayload])
  ok(replayed.events.length===1&&replayed.events[0].id===created.events[0].id,'reset preserves calendar idempotency without replaying narrative content')
  const cachedUser=await fresh(),cachedRequest=uuid();await rpc(cachedUser.c,'story_action',[cachedRequest,'advance',{}]);await admin.query('update grind_private.narrative_campaigns set enabled=false where enabled')
  ok((await rpc(cachedUser.c,'story_action',[cachedRequest,'advance',{}])).enabled===false,'global disable also guards cached requests')
  const interpolation=(await admin.query("select grind_private.narrative_interpolate('{subject} {date}',$1,$2::date) t",['<script>{date}</script>',day])).rows[0].t
  ok(interpolation.startsWith('<script>{date}</script> '),'interpolation is not recursive')
  const unauthorized=await connect('authenticated');clients.push(unauthorized);await fail(()=>rpc(unauthorized,'story_snapshot'))
  const functions=(await admin.query("select p.oid::regprocedure::text as signature,p.prosecdef,p.proconfig,has_function_privilege('anon',p.oid,'EXECUTE') as anon_exec,has_function_privilege('authenticated',p.oid,'EXECUTE') as auth_exec from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='grind_private' and p.proname in ('narrative_owner_guard','narrative_interpolate','narrative_scene_list','narrative_scene_index','narrative_render','narrative_emit','narrative_event_text','narrative_stage','narrative_sync','narrative_api')")).rows
  for(const f of functions){ok(!f.anon_exec&&f.auth_exec===f.signature.startsWith('grind_private.narrative_api('),'explicit function ACL');ok(f.proconfig?.includes('search_path=""'),'empty search path')}
  timings.sort((a,b)=>a-b)
  console.log(`Narrative SQL: PASS; ${paths.length} synthetic/private paths; ${Math.round(performance.now()-testsStart)} ms total; p95 ${timings[Math.floor(timings.length*.95)].toFixed(2)} ms. No content logged.`)
 }catch(error){await writeFile('/tmp/grind-v12-private-test-failure.txt',String(error.stack)+'\n'+String(error.detail??'')+'\n'+String(error.where??''),{mode:0o600});throw Error('Narrative SQL failed; confidential details stored outside the repository.')}
 finally{for(const c of clients)await c.end()}
}
