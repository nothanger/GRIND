-- GRIND V1.0: DDL starter only. DO NOT apply to production yet.
-- Codex: generate a migration using Supabase CLI, include this DDL,
-- implement private RPCs and public wrappers described in docs/DATABASE.md,
-- test RLS, concurrency and idempotency locally before deployment.
begin;
create schema if not exists grind_private;
revoke all on schema grind_private from public, anon, authenticated;
-- Client USAGE is granted atomically with the final restricted RPC permissions.

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Aventurier' check (char_length(btrim(display_name)) between 1 and 60),
  season_start date not null default ((now() at time zone 'Europe/Paris')::date),
  created_at timestamptz not null default now()
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  unique(user_id,id)
);
create unique index subjects_name_unique on public.subjects(user_id, lower(btrim(name)));
create table public.grades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  subject_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  assessment_date date not null,
  score numeric(7,2) not null,
  out_of numeric(7,2) not null check (out_of > 0 and out_of <= 10000),
  coefficient numeric(7,2) not null check (coefficient > 0 and coefficient <= 10000),
  awarded_amount integer not null default 0 check (awarded_amount between 0 and 125),
  award_revision integer not null default 0 check (award_revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (score >= 0 and score <= out_of),
  foreign key(user_id,subject_id) references public.subjects(user_id,id) on delete cascade
);
create unique index grades_unique_assessment on public.grades(user_id,subject_id,assessment_date,lower(btrim(title))) where deleted_at is null;
create index grades_chronology on public.grades(user_id,subject_id,assessment_date,id);

create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  subject_id uuid not null,
  label text not null default '' check (char_length(label)<=120),
  planned_minutes integer not null check (planned_minutes in (5,25,50,90)),
  state text not null check (state in ('active','paused','completed','canceled')),
  started_at timestamptz not null default now(),
  running_since timestamptz,
  finished_at timestamptz,
  day date,
  worked_seconds integer not null default 0 check(worked_seconds between 0 and 5400),
  paid_minutes integer not null default 0 check(paid_minutes between 0 and 90),
  evidence text check(evidence is null or char_length(btrim(evidence)) between 3 and 300),
  foreign key(user_id,subject_id) references public.subjects(user_id,id) on delete cascade,
  check ((state='active') = (running_since is not null)),
  check ((state in ('completed','canceled')) = (finished_at is not null)),
  check ((state='completed') = (day is not null)),
  check (paid_minutes <= worked_seconds/60),
  check (state='completed' or paid_minutes=0),
  check (state!='completed' or evidence is not null)
);
create unique index one_open_focus on public.focus_sessions(user_id) where state in ('active','paused');
create index focus_by_day on public.focus_sessions(user_id,day) where state='completed';

create table public.rewards (
  code text primary key,
  label text not null,
  description text not null,
  price integer not null check(price>0),
  minutes integer check(minutes is null or minutes>0),
  weekend_only boolean not null default false,
  active boolean not null default true
);
insert into public.rewards(code,label,description,price,minutes,weekend_only) values
 ('gaming30','30 min gaming','Temps de jeu supplémentaire',30,30,false),
 ('project60','1 h de projet informatique','Projet personnel libre',40,60,false),
 ('episode','Un épisode','Série ou anime',25,null,false),
 ('social15','15 min de réseaux sociaux','Navigation récréative supplémentaire',20,15,false),
 ('movie','Soirée cinéma','Film, environ deux heures',100,120,false),
 ('gaming180','Après-midi gaming','Trois heures de loisir supplémentaire',150,180,true);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  reward_code text not null references public.rewards(code),
  price_paid integer not null check(price_paid>0),
  status text not null default 'available' check(status in ('available','used','refunded')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((status='available') = (resolved_at is null))
);
create index purchases_user_time on public.purchases(user_id,created_at desc);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  event_key text not null check (char_length(event_key) between 1 and 180),
  kind text not null check(kind in ('focus','start','task','grade','quest','purchase','refund')),
  amount integer not null check(amount<>0),
  xp_delta integer not null default 0,
  label text not null check(char_length(label) between 1 and 160),
  day date not null default ((now() at time zone 'Europe/Paris')::date),
  created_at timestamptz not null default now(),
  unique(user_id,event_key),
  check ((kind in ('purchase','refund') and xp_delta=0) or (kind not in ('purchase','refund') and xp_delta=amount)),
  check (kind!='purchase' or amount<0),
  check (kind not in ('focus','start','task','quest','refund') or amount>0)
);
create index transactions_user_day on public.transactions(user_id,day,created_at desc);

-- Internal idempotency register; never exposed through Data API.
create table grind_private.action_requests (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  request_id uuid not null,
  kind text not null,
  payload jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);
alter table grind_private.action_requests enable row level security;
revoke all on grind_private.action_requests from public, anon, authenticated;

-- Read-only client access, owner isolation. No direct mutations.
do $$
declare tbl text;
begin
  foreach tbl in array array['profiles','subjects','grades','focus_sessions','purchases','transactions'] loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('revoke all on table public.%I from public, anon, authenticated',tbl);
    execute format('grant select on table public.%I to authenticated',tbl);
    execute format('create policy own_read on public.%I for select to authenticated using ((select auth.uid()) = user_id)',tbl);
  end loop;
end $$;
alter table public.rewards enable row level security;
revoke all on public.rewards from public, anon, authenticated;
grant select on public.rewards to authenticated;
create policy authenticated_catalogue on public.rewards for select to authenticated using (true);

-- A read-only authoritative aggregate; no client pagination undercount.
create view public.grind_balance with (security_invoker=true) as
select p.user_id, coalesce(sum(t.amount),0)::bigint as net_balance,
       greatest(0,coalesce(sum(t.amount),0))::bigint as available_balance,
       greatest(0,coalesce(sum(t.xp_delta),0))::bigint as xp
from public.profiles p left join public.transactions t on t.user_id=p.user_id
group by p.user_id;
revoke all on public.grind_balance from public, anon, authenticated;
grant select on public.grind_balance to authenticated;

-- Complete RPC implementations before deploying. Revoke PUBLIC execute explicitly
-- on EVERY new function; grant authenticated only to intended wrappers/helpers.
commit;

-- Included after schema-starter.sql in the versioned migration.
begin;
create function public.grind_snapshot() returns jsonb language sql security invoker set search_path='' as $$
select jsonb_build_object(
 'server_now',now(),
 'profile',(select to_jsonb(p) from public.profiles p where user_id=auth.uid()),
 'subjects',coalesce((select jsonb_agg(s order by name) from public.subjects s where user_id=auth.uid()),'[]'),
 'grades',coalesce((select jsonb_agg(g order by assessment_date desc,id) from public.grades g where user_id=auth.uid()),'[]'),
 'sessions',coalesce((select jsonb_agg(s order by started_at desc) from public.focus_sessions s where user_id=auth.uid()),'[]'),
 'transactions',coalesce((select jsonb_agg(t order by created_at desc,id) from public.transactions t where user_id=auth.uid()),'[]'),
 'purchases',coalesce((select jsonb_agg(p order by created_at desc) from public.purchases p where user_id=auth.uid()),'[]'),
 'rewards',coalesce((select jsonb_agg(r order by price,code) from public.rewards r),'[]'),
 'balance',coalesce((select to_jsonb(b) from public.grind_balance b where user_id=auth.uid()),'{"net_balance":0,"available_balance":0,"xp":0}'))
$$;

create function grind_private.recalculate_grades() returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); g record; prev_subject uuid; prev_score numeric; target integer; delta integer; normalized numeric; launch date;
begin
 if u is null then raise exception 'Authentification requise'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
 select season_start into strict launch from public.profiles where user_id=u;
 for g in select * from public.grades where user_id=u order by subject_id,assessment_date,id loop
  target:=0; normalized:=g.score/g.out_of*20;
  if g.deleted_at is null then
   if g.assessment_date>=launch then
    target:=case when normalized>=20 then 100 when normalized>=18 then 80 when normalized>=16 then 60 when normalized>=15 then 40 when normalized>=14 then 25 when normalized>=12 then 15 when normalized>=10 then 5 else 0 end;
    if prev_subject=g.subject_id and normalized-prev_score>=2 then target:=target+25; end if;
   end if;
   prev_subject:=g.subject_id; prev_score:=normalized;
  end if;
  delta:=target-g.awarded_amount;
  if delta<>0 then
   update public.grades set awarded_amount=target,award_revision=award_revision+1 where id=g.id and user_id=u;
   insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'grade:'||g.id||':'||(g.award_revision+1),'grade',delta,delta,'Note : '||g.title);
  end if;
 end loop;
end $$;

create function grind_private.evaluate_quests() returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); monday date:=date_trunc('week',now() at time zone 'Europe/Paris')::date; days integer; minutes integer; subjects integer; prepares integer; q record;
begin
 if u is null then raise exception 'Authentification requise'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
 select coalesce(sum(worked_seconds/60),0),count(distinct subject_id) into minutes,subjects from public.focus_sessions where user_id=u and state='completed' and worked_seconds>=300 and day>=monday and day<monday+7;
 select count(*) into days from (select day from public.focus_sessions where user_id=u and state='completed' and worked_seconds>=300 and day>=monday and day<monday+7 group by day having sum(worked_seconds/60)>=25) d;
 select count(distinct day) into prepares from public.transactions where user_id=u and kind='task' and event_key='task:'||day||':prepare' and day>=monday and day<monday+7;
 for q in select * from (values ('days',50,days>=5),('minutes',60,minutes>=300),('subjects',30,subjects>=3),('prepare',40,prepares>=2)) as x(code,amount,eligible) loop
  if q.eligible then
   insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'quest:'||monday||':'||q.code,'quest',q.amount,q.amount,'Mission hebdomadaire : '||q.code) on conflict(user_id,event_key) do nothing;
  end if;
 end loop;
end $$;

create function grind_private.act(k text,r uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Europe/Paris')::date; saved grind_private.action_requests%rowtype; s public.focus_sessions%rowtype; g public.grades%rowtype; ticket public.purchases%rowtype; reward public.rewards%rowtype; ident uuid; subject uuid; sec integer; mins integer; paid integer; already integer; amount integer; net bigint; before_net bigint; before_xp bigint; result jsonb; b record; nm text;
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
   if jsonb_typeof(b.value)='string' then p:=jsonb_set(p,array['bonuses',b.key],to_jsonb(btrim(b.value#>>'{}'))); end if;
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
    if b.key not in ('difficult','prepare','correct','organize') or jsonb_typeof(b.value)<>'string' or char_length(b.value#>>'{}') not between 3 and 300 then raise exception 'Justificatif de bonus invalide'; end if;
   end loop;
   mins:=sec/60;
   select coalesce(sum(paid_minutes),0) into already from public.focus_sessions where user_id=u and state='completed' and day=d;
   paid:=case when sec>=300 then greatest(0,least(mins,150-already)) else 0 end;
   update public.focus_sessions set state='completed',worked_seconds=sec,paid_minutes=paid,running_since=null,finished_at=now(),day=d,evidence=p->>'evidence' where id=s.id;
   if paid>0 then insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'focus:'||s.id,'focus',paid,paid,'Quête : '||coalesce(nullif(s.label,''),'Travail personnel')); end if;
   if sec>=300 then
    insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'start:'||d,'start',5,5,'Premier effort du jour') on conflict(user_id,event_key) do nothing;
    for b in select key,value from jsonb_each(p->'bonuses') loop
     amount:=case when b.key='prepare' then 15 else 10 end;
     insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label) values(u,'task:'||d||':'||b.key,'task',amount,amount,'Bonus '||b.key||' : '||left(b.value#>>'{}',100)) on conflict(user_id,event_key) do nothing;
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
 result:=result||jsonb_build_object('deltas',jsonb_build_object('amount',(result->'balance'->>'net_balance')::bigint-before_net,'xp',(select coalesce(sum(t.xp_delta),0)-before_xp from public.transactions t where user_id=u)),'session',case when k like 'focus_%' then (select to_jsonb(fs) from public.focus_sessions fs where fs.user_id=u order by fs.started_at desc limit 1) else null end);
 insert into grind_private.action_requests(user_id,request_id,kind,payload,result) values(u,r,k,p,result);
 return result;
end $$;
create function public.grind_init() returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('init',null,'{}'::jsonb) $$;
create function public.grind_subject_create(request_id uuid, name text) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('subject_create',request_id,jsonb_build_object('name',name)) $$;
create function public.grind_profile_update(request_id uuid, display_name text) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('profile_update',request_id,jsonb_build_object('display_name',display_name)) $$;
create function public.grind_focus_start(request_id uuid, subject_id uuid, planned_minutes integer, label text) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('focus_start',request_id,jsonb_build_object('subject_id',subject_id, 'planned_minutes',planned_minutes, 'label',label)) $$;
create function public.grind_focus_pause(request_id uuid, session_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('focus_pause',request_id,jsonb_build_object('session_id',session_id)) $$;
create function public.grind_focus_resume(request_id uuid, session_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('focus_resume',request_id,jsonb_build_object('session_id',session_id)) $$;
create function public.grind_focus_cancel(request_id uuid, session_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('focus_cancel',request_id,jsonb_build_object('session_id',session_id)) $$;
create function public.grind_focus_finish(request_id uuid, session_id uuid, evidence text, own_work boolean, bonuses jsonb) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('focus_finish',request_id,jsonb_build_object('session_id',session_id, 'evidence',evidence, 'own_work',own_work, 'bonuses',bonuses)) $$;
create function public.grind_grade_upsert(request_id uuid, grade_id uuid, subject_id uuid, title text, assessment_date date, score numeric, out_of numeric, coefficient numeric) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('grade_upsert',request_id,jsonb_build_object('grade_id',grade_id, 'subject_id',subject_id, 'title',title, 'assessment_date',assessment_date, 'score',score, 'out_of',out_of, 'coefficient',coefficient)) $$;
create function public.grind_grade_delete(request_id uuid, grade_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('grade_delete',request_id,jsonb_build_object('grade_id',grade_id)) $$;
create function public.grind_purchase(request_id uuid, reward_code text) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('purchase',request_id,jsonb_build_object('reward_code',reward_code)) $$;
create function public.grind_purchase_redeem(request_id uuid, purchase_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('purchase_redeem',request_id,jsonb_build_object('purchase_id',purchase_id)) $$;
create function public.grind_purchase_refund(request_id uuid, purchase_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select grind_private.act('purchase_refund',request_id,jsonb_build_object('purchase_id',purchase_id)) $$;

-- Close inherited/default execution before granting schema usage to client wrappers.
-- This is a restrictive REVOKE, never a schema-wide GRANT. Unknown private helpers
-- must not become callable through PUBLIC when authenticated receives schema USAGE.
revoke execute on all functions in schema grind_private from public, anon, authenticated;
grant usage on schema grind_private to authenticated;

-- Explicit signatures only for all GRANTs; unrelated public functions are untouched.
revoke all on function public.grind_snapshot() from public, anon, authenticated;
revoke all on function public.grind_init() from public, anon, authenticated;
revoke all on function public.grind_subject_create(uuid, text) from public, anon, authenticated;
revoke all on function public.grind_profile_update(uuid, text) from public, anon, authenticated;
revoke all on function public.grind_focus_start(uuid, uuid, integer, text) from public, anon, authenticated;
revoke all on function public.grind_focus_pause(uuid, uuid) from public, anon, authenticated;
revoke all on function public.grind_focus_resume(uuid, uuid) from public, anon, authenticated;
revoke all on function public.grind_focus_cancel(uuid, uuid) from public, anon, authenticated;
revoke all on function public.grind_focus_finish(uuid, uuid, text, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.grind_grade_upsert(uuid, uuid, uuid, text, date, numeric, numeric, numeric) from public, anon, authenticated;
revoke all on function public.grind_grade_delete(uuid, uuid) from public, anon, authenticated;
revoke all on function public.grind_purchase(uuid, text) from public, anon, authenticated;
revoke all on function public.grind_purchase_redeem(uuid, uuid) from public, anon, authenticated;
revoke all on function public.grind_purchase_refund(uuid, uuid) from public, anon, authenticated;
revoke all on function grind_private.act(text, uuid, jsonb) from public, anon, authenticated;
revoke all on function grind_private.recalculate_grades() from public, anon, authenticated;
revoke all on function grind_private.evaluate_quests() from public, anon, authenticated;

-- SECURITY INVOKER wrappers need this dispatcher; the private schema is not exposed.
grant execute on function public.grind_snapshot() to authenticated;
grant execute on function public.grind_init() to authenticated;
grant execute on function public.grind_subject_create(uuid, text) to authenticated;
grant execute on function public.grind_profile_update(uuid, text) to authenticated;
grant execute on function public.grind_focus_start(uuid, uuid, integer, text) to authenticated;
grant execute on function public.grind_focus_pause(uuid, uuid) to authenticated;
grant execute on function public.grind_focus_resume(uuid, uuid) to authenticated;
grant execute on function public.grind_focus_cancel(uuid, uuid) to authenticated;
grant execute on function public.grind_focus_finish(uuid, uuid, text, boolean, jsonb) to authenticated;
grant execute on function public.grind_grade_upsert(uuid, uuid, uuid, text, date, numeric, numeric, numeric) to authenticated;
grant execute on function public.grind_grade_delete(uuid, uuid) to authenticated;
grant execute on function public.grind_purchase(uuid, text) to authenticated;
grant execute on function public.grind_purchase_redeem(uuid, uuid) to authenticated;
grant execute on function public.grind_purchase_refund(uuid, uuid) to authenticated;
grant execute on function grind_private.act(text, uuid, jsonb) to authenticated;

-- recalculate_grades/evaluate_quests are called only by the definer owner of act.
-- No client role receives EXECUTE on these internal helpers.
commit;
