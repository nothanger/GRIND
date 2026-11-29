-- Append-only corrections; revoked task awards remain visible and can be earned again.
begin;
alter table public.transactions drop constraint transactions_kind_check;
alter table public.transactions add constraint transactions_kind_check
 check(kind in ('focus','start','task','grade','quest','purchase','refund','correction'));
alter table public.transactions add constraint transactions_user_id_id_key unique(user_id,id);
alter table public.transactions add column correction_of uuid;
alter table public.transactions add constraint transactions_correction_owner
 foreign key(user_id,correction_of) references public.transactions(user_id,id);
create index transactions_corrections on public.transactions(user_id,correction_of) where correction_of is not null;
alter table public.transactions add constraint transactions_correction_shape
 check ((kind='correction' and amount<0 and correction_of is not null) or (kind<>'correction' and correction_of is null));
create or replace function grind_private.evaluate_quests() returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); monday date:=date_trunc('week',now() at time zone 'Europe/Paris')::date; days integer; minutes integer; subjects integer; prepares integer; q record;
begin
 if u is null then raise exception 'Authentification requise'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
 select coalesce(sum(worked_seconds/60),0),count(distinct subject_id) into minutes,subjects from public.focus_sessions where user_id=u and state='completed' and worked_seconds>=300 and day>=monday and day<monday+7;
 select count(*) into days from (select day from public.focus_sessions where user_id=u and state='completed' and worked_seconds>=300 and day>=monday and day<monday+7 group by day having sum(worked_seconds/60)>=25) d;
 select count(distinct day) into prepares from public.transactions t where user_id=u and kind='task' and split_part(event_key,':',3)='prepare' and day>=monday and day<monday+7 and coalesce((select sum(c.amount) from public.transactions c where c.user_id=u and c.correction_of=t.id),0)>-t.amount;
 for q in select * from (values ('days',50,days>=5),('minutes',60,minutes>=300),('subjects',30,subjects>=3),('prepare',40,prepares>=2)) as x(code,amount,eligible) loop
  if q.eligible then
   insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'quest:'||monday||':'||q.code,'quest',q.amount,q.amount,'Mission hebdomadaire : '||q.code) on conflict(user_id,event_key) do nothing;
  end if;
 end loop;
end $$;

create or replace function grind_private.act(k text,r uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Europe/Paris')::date; saved grind_private.action_requests%rowtype; s public.focus_sessions%rowtype; g public.grades%rowtype; ticket public.purchases%rowtype; reward public.rewards%rowtype; ident uuid; subject uuid; sec integer; mins integer; paid integer; already integer; amount numeric; net numeric; before_net numeric; before_xp numeric; result jsonb; b record; nm text;
begin
 if u is null then raise exception 'Authentification requise'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
 if k='init' then
  insert into public.profiles(user_id) values(u) on conflict do nothing;
  if not exists(select 1 from public.subjects where user_id=u) then
   insert into public.subjects(user_id,name) select u,x from unnest(array['Management','SGN','Droit-économie','Mathématiques','Français','Anglais','Allemand','Histoire-géographie','EPS','EMC']) x;
  end if;
  return public.grind_snapshot();
 end if;
 if r is null or p is null or jsonb_typeof(p)<>'object' then raise exception 'Requête invalide'; end if;
 -- Normalize all user text before recording the idempotency payload.
 for b in select key,value from jsonb_each(p) loop
  if jsonb_typeof(b.value)='string' then p:=jsonb_set(p,array[b.key],to_jsonb(btrim(b.value#>>'{}'))); end if;
 end loop;
 if p ? 'bonuses' and jsonb_typeof(p->'bonuses')='object' then
  for b in select key,value from jsonb_each(p->'bonuses') loop
   if jsonb_typeof(b.value)='object' and jsonb_typeof(b.value->'evidence')='string' then p:=jsonb_set(p,array['bonuses',b.key,'evidence'],to_jsonb(btrim(b.value->>'evidence'))); end if;
  end loop;
 end if;
 select * into saved from grind_private.action_requests where user_id=u and request_id=r;
 if found then
  if saved.kind<>k or saved.payload<>p then raise exception 'Identifiant réutilisé avec un contenu différent'; end if;
  return saved.result;
 end if;
 if not exists(select 1 from public.profiles where user_id=u) then raise exception 'Initialisation requise'; end if;
 select coalesce(sum(t.amount),0),coalesce(sum(t.xp_delta),0) into before_net,before_xp from public.transactions t where user_id=u;
 if k='subject_create' then
  nm:=p->>'name'; if nm is null or char_length(nm) not between 1 and 60 then raise exception 'Matière invalide'; end if;
  insert into public.subjects(user_id,name) values(u,nm);
 elsif k='profile_update' then
  nm:=p->>'display_name'; if nm is null or char_length(nm) not between 1 and 60 then raise exception 'Nom invalide'; end if;
  update public.profiles set display_name=nm where user_id=u;
 elsif k='focus_start' then
  subject:=(p->>'subject_id')::uuid;
  if not exists(select 1 from public.subjects where id=subject and user_id=u) then raise exception 'Matière introuvable'; end if;
  if coalesce((p->>'planned_minutes')::integer,0) not in (5,25,50,90) or char_length(coalesce(p->>'label',''))>120 then raise exception 'Objectif invalide'; end if;
  insert into public.focus_sessions(user_id,subject_id,planned_minutes,label,state,running_since) values(u,subject,(p->>'planned_minutes')::integer,coalesce(p->>'label',''),'active',now());
 elsif k in ('focus_pause','focus_resume','focus_cancel','focus_finish') then
  select * into s from public.focus_sessions where id=(p->>'session_id')::uuid and user_id=u for update;
  if not found or s.state not in ('active','paused') then raise exception 'Quête introuvable ou déjà terminée'; end if;
  sec:=least(5400,s.worked_seconds+case when s.state='active' then greatest(0,floor(extract(epoch from (least(now(),s.started_at+interval '12 hours')-s.running_since)))::integer) else 0 end);
  if k='focus_cancel' then
   update public.focus_sessions set state='canceled',worked_seconds=sec,running_since=null,finished_at=now() where id=s.id;
  elsif k='focus_pause' then
   if s.state<>'active' or now()>s.started_at+interval '12 hours' then raise exception 'État invalide ou limite de 12 h : terminer ou annuler'; end if;
   update public.focus_sessions set state='paused',worked_seconds=sec,running_since=null where id=s.id;
  elsif k='focus_resume' then
   if s.state<>'paused' or now()>s.started_at+interval '12 hours' then raise exception 'État invalide ou limite de 12 h : terminer ou annuler'; end if;
   update public.focus_sessions set state='active',running_since=now() where id=s.id;
  else
   if (p->>'own_work')::boolean is distinct from true or p->>'evidence' is null or char_length(p->>'evidence') not between 3 and 300 then raise exception 'Travail personnel et résultat de 3 à 300 caractères requis'; end if;
   if jsonb_typeof(p->'bonuses') is distinct from 'object' then raise exception 'Bonus invalides'; end if;
   for b in select key,value from jsonb_each(p->'bonuses') loop
    if b.key not in ('difficult','prepare','correct','organize') or jsonb_typeof(b.value) is distinct from 'object' or b.value->'selected' is distinct from 'true'::jsonb or jsonb_typeof(b.value->'evidence') is distinct from 'string' or char_length(b.value->>'evidence') not between 3 and 300 or lower(btrim(b.value->>'evidence')) in ('non','no') then raise exception 'Justificatif de bonus invalide'; end if;
   end loop;
   if jsonb_typeof(p->'effective_minutes') is distinct from 'number'
    or (p->>'effective_minutes')::numeric <> trunc((p->>'effective_minutes')::numeric)
    or (p->>'effective_minutes')::numeric not between 0 and sec/60 then
    raise exception 'Confirme des minutes effectives entières entre 0 et le temps chronométré';
   end if;
   sec:=(p->>'effective_minutes')::integer*60;
   mins:=sec/60;
   -- Include historical admissible minutes even if the former daily cap paid fewer.
   -- Never rewrite their paid_minutes or ledger entries.
   select coalesce(sum(worked_seconds/60),0) into already from public.focus_sessions
    where user_id=u and state='completed' and worked_seconds>=300 and day=d;
   paid:=case when sec>=300 then mins else 0 end;
   -- F(after) - F(before), exact numeric arithmetic: splitting cannot improve pay.
   amount:=least(already+paid,150)-least(already,150)
    +0.5*(greatest(0,least(already+paid,240)-150)-greatest(0,least(already,240)-150))
    +0.25*(greatest(0,already+paid-240)-greatest(0,already-240));
   update public.focus_sessions set state='completed',worked_seconds=sec,paid_minutes=paid,running_since=null,finished_at=now(),day=d,evidence=p->>'evidence' where id=s.id;
   if paid>0 then insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'focus:'||s.id,'focus',amount,amount,'Quête : '||coalesce(nullif(s.label,''),'Travail personnel')); end if;
   if sec>=300 then
    insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'start:'||d,'start',5,5,'Premier effort du jour') on conflict(user_id,event_key) do nothing;
    for b in select key,value from jsonb_each(p->'bonuses') loop
     amount:=case when b.key='prepare' then 15 else 10 end;
     if not exists(select 1 from public.transactions t where t.user_id=u and t.kind='task'
      and split_part(t.event_key,':',2)=d::text and split_part(t.event_key,':',3)=b.key
      and coalesce((select sum(c.amount) from public.transactions c where c.user_id=u and c.correction_of=t.id),0)>-t.amount) then
      insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label)
       values(u,'task:'||d||':'||b.key||':'||s.id,'task',amount,amount,'Bonus '||b.key||' : '||left(b.value->>'evidence',100));
     end if;
    end loop;
    perform grind_private.evaluate_quests();
   end if;
  end if;
 elsif k in ('grade_upsert','grade_delete') then
  ident:=(p->>'grade_id')::uuid;
  if ident is not null then
   select * into g from public.grades where id=ident and user_id=u and deleted_at is null for update;
   if not found then raise exception 'Note introuvable'; end if;
  elsif k='grade_delete' then raise exception 'Note requise';
  end if;
  if k='grade_delete' then update public.grades set deleted_at=now(),updated_at=now() where id=ident and user_id=u;
  else
   subject:=(p->>'subject_id')::uuid;
   if not exists(select 1 from public.subjects where id=subject and user_id=u) then raise exception 'Matière introuvable'; end if;
   if p->>'title' is null or char_length(p->>'title') not between 1 and 120 or (p->>'assessment_date')::date>d or p->>'assessment_date' is null then raise exception 'Évaluation invalide'; end if;
   for b in select key,value from jsonb_each(p) where key in ('score','out_of','coefficient') loop
    if jsonb_typeof(b.value)<>'number' or (b.value::text)::numeric<0 or (b.value::text)::numeric>10000 or round((b.value::text)::numeric,2)<>(b.value::text)::numeric then raise exception 'Valeur numérique invalide'; end if;
   end loop;
   if ident is null then
    insert into public.grades(user_id,subject_id,title,assessment_date,score,out_of,coefficient) values(u,subject,p->>'title',(p->>'assessment_date')::date,(p->>'score')::numeric,(p->>'out_of')::numeric,(p->>'coefficient')::numeric);
   else
    update public.grades set subject_id=subject,title=p->>'title',assessment_date=(p->>'assessment_date')::date,score=(p->>'score')::numeric,out_of=(p->>'out_of')::numeric,coefficient=(p->>'coefficient')::numeric,updated_at=now() where id=ident and user_id=u;
   end if;
  end if;
  perform grind_private.recalculate_grades();
 elsif k='purchase' then
  select * into reward from public.rewards where code=p->>'reward_code' and active;
  if not found then raise exception 'Récompense indisponible'; end if;
  select coalesce(sum(t.amount),0) into net from public.transactions t where user_id=u;
  if greatest(0,net)<reward.price then raise exception 'Solde insuffisant'; end if;
  insert into public.purchases(user_id,reward_code,price_paid) values(u,reward.code,reward.price) returning id into ident;
  insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'purchase:'||ident,'purchase',-reward.price,0,reward.label);
 elsif k in ('purchase_redeem','purchase_refund') then
  select * into ticket from public.purchases where id=(p->>'purchase_id')::uuid and user_id=u for update;
  if not found or ticket.status<>'available' then raise exception 'Ticket indisponible'; end if;
  if k='purchase_redeem' then
   if exists(select 1 from public.rewards where code=ticket.reward_code and weekend_only) and extract(isodow from d)<6 then raise exception 'Utilisable uniquement le week-end'; end if;
   update public.purchases set status='used',resolved_at=now() where id=ticket.id;
  else
   update public.purchases set status='refunded',resolved_at=now() where id=ticket.id;
   insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'refund:'||ticket.id,'refund',ticket.price_paid,0,'Remboursement du ticket');
  end if;
 else raise exception 'Action inconnue';
 end if;
 result:=public.grind_snapshot();
 result:=result||jsonb_build_object('deltas',jsonb_build_object('amount',(result->'balance'->>'net_balance')::numeric-before_net,'xp',(select coalesce(sum(t.xp_delta),0)-before_xp from public.transactions t where user_id=u)),'session',case when k like 'focus_%' then (select to_jsonb(fs) from public.focus_sessions fs where fs.user_id=u order by fs.started_at desc limit 1) else null end);
 insert into grind_private.action_requests(user_id,request_id,kind,payload,result) values(u,r,k,p,result);
 return result;
end $$;

-- Require the new confirmation contract; obsolete clients cannot silently award time.
drop function public.grind_focus_finish(uuid,uuid,text,boolean,jsonb);
create function public.grind_focus_finish(request_id uuid,session_id uuid,evidence text,own_work boolean,bonuses jsonb,effective_minutes integer)
 returns jsonb language sql security invoker set search_path='' as $$
 select grind_private.act('focus_finish',request_id,jsonb_build_object('session_id',session_id,'evidence',evidence,'own_work',own_work,'bonuses',bonuses,'effective_minutes',effective_minutes)) $$;
revoke all on function public.grind_focus_finish(uuid,uuid,text,boolean,jsonb,integer) from public,anon,authenticated;
grant execute on function public.grind_focus_finish(uuid,uuid,text,boolean,jsonb,integer) to authenticated;
revoke all on function grind_private.act(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function grind_private.act(text,uuid,jsonb) to authenticated;
revoke all on function grind_private.evaluate_quests() from public,anon,authenticated;
notify pgrst, 'reload schema';
commit;
