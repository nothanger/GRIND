-- Isolated optional presentation layer. No changes to existing business tables/RPCs.
-- Author content is imported separately into this non-exposed schema, disabled by default.
begin;
create table grind_private.narrative_campaigns (
 id uuid primary key default gen_random_uuid(), source_key text not null, version integer not null,
 content jsonb not null check(jsonb_typeof(content)='object'), enabled boolean not null default false,
 xp_thresholds jsonb, calibration_verified boolean not null default false, check(not enabled or calibration_verified),
 check(xp_thresholds is null or jsonb_typeof(xp_thresholds)='array'),
 unique(source_key,version)
);
create unique index narrative_one_active on grind_private.narrative_campaigns(enabled) where enabled;
create table grind_private.narrative_progress (
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 campaign_id uuid not null references grind_private.narrative_campaigns(id),
 enabled boolean not null default true, access_revision integer not null default 0, opened integer not null default -1,
 unlocked integer not null default 0, choices jsonb not null default '{}',
 selected_event uuid, last_seen date, primary key(user_id,campaign_id)
);
create table grind_private.narrative_scenes (
 user_id uuid not null, campaign_id uuid not null, position integer not null,
 id uuid not null default gen_random_uuid(), payload jsonb not null, acknowledged boolean not null default false,
 primary key(user_id,campaign_id,position), unique(user_id,id),
 foreign key(user_id,campaign_id) references grind_private.narrative_progress(user_id,campaign_id) on delete cascade
);
create table grind_private.school_events (
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 id uuid not null default gen_random_uuid(), campaign_id uuid not null references grind_private.narrative_campaigns(id),
 title text not null check(char_length(title) between 1 and 120), subject_id uuid,
 kind text not null check(kind in ('written','oral','practical','generic')),
 event_day date not null check(isfinite(event_day)), event_time time check(event_time<'24:00'::time), graded boolean not null default true,
 goal_days integer default 2 check(goal_days between 1 and 30), goal_revision integer not null default 0,
 date_revision integer not null default 0, state text not null default 'scheduled'
 check(state in ('scheduled','preparing','ready','event_day','awaiting_result','resolved','cancelled','archived')),
 grade_id uuid, grade_hash text, fragment jsonb, revision integer not null default 0,
 repeat_count integer not null default 0, completed_ungraded boolean not null default false,
 created_at timestamptz not null default now(), primary key(user_id,id),
 foreign key(user_id,subject_id) references public.subjects(user_id,id),
 foreign key(grade_id) references public.grades(id)
);
create index school_events_by_day on grind_private.school_events(user_id,event_day,id);
create table grind_private.event_sessions (
 user_id uuid not null, event_id uuid not null, session_id uuid not null,
 primary key(user_id,event_id,session_id),
 foreign key(user_id,event_id) references grind_private.school_events(user_id,id) on delete cascade,
 foreign key(session_id) references public.focus_sessions(id)
);
create index event_sessions_lookup on grind_private.event_sessions(user_id,session_id);
create sequence grind_private.narrative_journal_order cache 32;
revoke all on sequence grind_private.narrative_journal_order from public,anon,authenticated;
create table grind_private.narrative_journal (
 user_id uuid not null, campaign_id uuid not null, event_id uuid, key text not null,
 id uuid not null default gen_random_uuid(), ordinal bigint not null default nextval('grind_private.narrative_journal_order'::regclass), body jsonb not null, revision integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(user_id,campaign_id,key), unique(user_id,id),
 foreign key(user_id,campaign_id) references grind_private.narrative_progress(user_id,campaign_id) on delete cascade,
 foreign key(user_id,event_id) references grind_private.school_events(user_id,id) on delete cascade
);
create index narrative_journal_event on grind_private.narrative_journal(user_id,event_id,updated_at);
create table grind_private.narrative_requests (
 user_id uuid not null references public.profiles(user_id) on delete cascade, request_id uuid not null,
 campaign_id uuid not null references grind_private.narrative_campaigns(id),
 action text not null, payload jsonb not null, result jsonb not null, access_revision integer not null,
 primary key(user_id,request_id),
 foreign key(user_id,campaign_id) references grind_private.narrative_progress(user_id,campaign_id) on delete cascade
);
-- Private data has no client policy or table grant, including future content and saves.
alter table grind_private.narrative_campaigns enable row level security;
alter table grind_private.narrative_progress enable row level security;
alter table grind_private.narrative_scenes enable row level security;
alter table grind_private.school_events enable row level security;
alter table grind_private.event_sessions enable row level security;
alter table grind_private.narrative_journal enable row level security;
alter table grind_private.narrative_requests enable row level security;
revoke all on grind_private.narrative_campaigns,grind_private.narrative_progress,grind_private.narrative_scenes,
 grind_private.school_events,grind_private.event_sessions,grind_private.narrative_journal,grind_private.narrative_requests from public,anon,authenticated;

-- Existing grade/session tables expose only an id key; keep their schema untouched.
-- Enforce the companion owner key on the new isolated referencing tables too.
create function grind_private.narrative_owner_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_table_name='school_events' then
  if new.grade_id is not null and not exists(select 1 from public.grades where id=new.grade_id and user_id=new.user_id) then raise exception 'Évaluation indisponible'; end if;
 else
  if not exists(select 1 from public.focus_sessions where id=new.session_id and user_id=new.user_id) then raise exception 'Séance indisponible'; end if;
 end if;
 return new;
end $$;
create trigger narrative_event_owner before insert or update on grind_private.school_events for each row execute function grind_private.narrative_owner_guard();
create trigger narrative_session_owner before insert or update on grind_private.event_sessions for each row execute function grind_private.narrative_owner_guard();
revoke all on function grind_private.narrative_owner_guard() from public,anon,authenticated;

-- One-pass interpolation; inserted user text is never interpreted as another token.
create function grind_private.narrative_interpolate(t text,subject text,d date) returns text
language plpgsql immutable security invoker set search_path='' as $$
declare rest text:=t; result text:=''; n integer;
begin
 while length(rest)>0 loop
  n:=strpos(rest,'{');
  if n=0 then return result||rest; end if;
  result:=result||left(rest,n-1);rest:=substr(rest,n);
  if left(rest,9)='{subject}' then result:=result||coalesce(subject,'Matière non précisée');rest:=substr(rest,10);
  elsif left(rest,6)='{date}' then result:=result||to_char(d,'DD/MM/YYYY');rest:=substr(rest,7);
  else result:=result||'{';rest:=substr(rest,2); end if;
 end loop;
 return result;
end $$;
create function grind_private.narrative_scene_list(c jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(s.value order by ch.ordinality,s.ordinality),'[]')
 from jsonb_array_elements(c->'chapters') with ordinality ch
 cross join lateral jsonb_array_elements(ch.value->'scenes') with ordinality s
$$;
create function grind_private.narrative_scene_index(c jsonb,ident text) returns integer
language sql immutable security invoker set search_path='' as $$
 select (ordinality-1)::integer from jsonb_array_elements(grind_private.narrative_scene_list(c)) with ordinality where value->>'id'=ident
$$;
-- Render using the disclosure state BEFORE the scene. Raw author identifiers never leave this schema.
create function grind_private.narrative_render(c jsonb,pos integer,known integer,choices jsonb,campaign uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare scene jsonb:=grind_private.narrative_scene_list(c)->pos; ch jsonb; line jsonb; person jsonb; speaker text;
 dialogue jsonb:='[]'; additions jsonb:='[]'; cb jsonb; option jsonb; opts jsonb:='[]'; pick jsonb; key text;
begin
 select x into ch from jsonb_array_elements(c->'chapters') x where exists(select 1 from jsonb_array_elements(x->'scenes') s where s->>'id'=scene->>'id');
 for line in select * from jsonb_array_elements(scene->'dialogue') loop
  person:=c->'characters'->(line->>'speaker');speaker:='…';
  if grind_private.narrative_scene_index(c,person->>'reveal_at')<=known then speaker:=person->>'name'; end if;
  if person ? 'later_name_reveal_at' and grind_private.narrative_scene_index(c,person->>'later_name_reveal_at')<=known then speaker:=person->>'later_name'; end if;
  dialogue:=dialogue||jsonb_build_array(jsonb_build_object('speaker',speaker,'line',line->>'line'));
 end loop;
 for cb in select * from jsonb_array_elements(c->'choice_callbacks') loop
  if cb->>'at'=scene->>'id' and choices ? (cb->>'choice') then additions:=additions||jsonb_build_array(cb->'variants'->(choices->>(cb->>'choice'))); end if;
 end loop;
 if jsonb_typeof(ch->'choice')='object' and (ch->'scenes'->-1->>'id')=scene->>'id' then
  for option in select * from jsonb_array_elements(ch->'choice'->'options') loop
   key:=md5(campaign::text||':'||(ch->'choice'->>'id')||':'||(option->>'id'));
   opts:=opts||jsonb_build_array(jsonb_build_object('id',key::uuid,'label',option->>'label'));
   if choices->>(ch->'choice'->>'id')=option->>'id' then pick:=jsonb_build_object('id',key::uuid,'reply',option->>'reply'); end if;
  end loop;
  pick:=jsonb_build_object('prompt',ch->'choice'->>'prompt','options',opts,'selected',pick);
 end if;
 return jsonb_build_object('title',ch->>'title','text',scene->>'text','dialogue',dialogue,'additions',additions,'choice',pick);
end $$;
create function grind_private.narrative_emit(u uuid,campaign uuid,ev uuid,k text,body jsonb,rev integer default 0) returns void
language sql security invoker set search_path='' as $$
 insert into grind_private.narrative_journal(user_id,campaign_id,event_id,key,body,revision) values(u,campaign,ev,k,body,rev)
 on conflict(user_id,campaign_id,key) do update set body=excluded.body,revision=excluded.revision,updated_at=now(),ordinal=nextval('grind_private.narrative_journal_order'::regclass)
 where narrative_journal.body is distinct from excluded.body or narrative_journal.revision<>excluded.revision
$$;
create function grind_private.narrative_event_text(c jsonb,e grind_private.school_events,stage text) returns text
language plpgsql stable security invoker set search_path='' as $$
declare a jsonb; t text; subject text;
begin
 select x into a from jsonb_array_elements(c->'event_archetypes') x where x->>'id'=e.kind;
 if stage='title' then t:=a->>'title';
 elsif stage like 'repeat:%' then
  t:=case when stage='repeat:0' then a->'stages'->>'prep_repeat' else a->'prep_repeat_variants'->>((split_part(stage,':',2))::integer-1) end;
 else t:=coalesce(a->'stages'->>stage,c->'shared_event_text'->>stage); end if;
 select name into subject from public.subjects where user_id=e.user_id and id=e.subject_id;
 return grind_private.narrative_interpolate(t,subject,e.event_day);
end $$;
create function grind_private.narrative_stage(c jsonb,e grind_private.school_events,stage text,suffix text default '') returns void
language sql security invoker set search_path='' as $$
 select grind_private.narrative_emit(e.user_id,e.campaign_id,e.id,e.id::text||':'||stage||':'||suffix,
 jsonb_build_object('text',grind_private.narrative_event_text(c,e,stage)))
$$;
-- Reconcile time and existing grade data on access. Never writes school/economy tables.
create function grind_private.narrative_sync(c jsonb,campaign uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Europe/Paris')::date; e grind_private.school_events%rowtype;
 g public.grades%rowtype; n integer; h text; normalized_score numeric; band jsonb; archetype jsonb; body jsonb; target_state text;
begin
 if u is null then raise exception 'Authentification requise'; end if;
 for e in select * from grind_private.school_events where user_id=u and campaign_id=campaign order by event_day,id for update loop
  if e.state in ('cancelled','archived') then continue; end if;
  select count(distinct s.day)::integer into n from grind_private.event_sessions l join public.focus_sessions s on s.user_id=l.user_id and s.id=l.session_id
   where l.user_id=u and l.event_id=e.id and s.state='completed' and s.worked_seconds>=300 and s.day<e.event_day;
  target_state:=case when e.completed_ungraded then 'resolved' when d>e.event_day then 'awaiting_result' when d=e.event_day then 'event_day'
   when e.goal_days is not null and n>=e.goal_days then 'ready' when n>0 then 'preparing' else 'scheduled' end;
  if e.grade_id is not null then
   select * into g from public.grades where user_id=u and id=e.grade_id;
   h:=md5(jsonb_build_array(g.id,g.score,g.out_of,g.assessment_date,g.deleted_at)::text);
   if g.deleted_at is null then
    target_state:='resolved';normalized_score:=g.score/g.out_of*20;
    select x into band from jsonb_array_elements(c->'outcome_bands') x where normalized_score>=(x->>'min')::numeric and
     (case when x ? 'max_exclusive' then normalized_score<(x->>'max_exclusive')::numeric else normalized_score<=(x->>'max_inclusive')::numeric end);
    select x into archetype from jsonb_array_elements(c->'event_archetypes') x where x->>'id'=e.kind;
    body:=archetype->'outcomes'->(band->>'id');
    body:=jsonb_build_object('text',body->>'text','next',body->>'next');
    if h is distinct from e.grade_hash then
     if e.grade_hash is not null then perform grind_private.narrative_stage(c,e,'grade_corrected'); end if;
     e.revision:=e.revision+1;e.grade_hash:=h;e.fragment:=body;
     perform grind_private.narrative_emit(u,campaign,e.id,e.id::text||':resolution',body,e.revision);
     if exists(select 1 from public.transactions t where t.user_id=u and t.kind='grade' and t.event_key like 'grade:'||g.id::text||':%') and
      g.awarded_amount>(case when normalized_score>=20 then 100 when normalized_score>=18 then 80 when normalized_score>=16 then 60 when normalized_score>=15 then 40 when normalized_score>=14 then 25 when normalized_score>=12 then 15 when normalized_score>=10 then 5 else 0 end)
     then perform grind_private.narrative_stage(c,e,'progression_bonus_narrative'); end if;
    end if;
   elsif h is distinct from e.grade_hash then
    e.grade_hash:=h;e.fragment:=null;e.revision:=e.revision+1;perform grind_private.narrative_stage(c,e,'grade_corrected');
    delete from grind_private.narrative_journal where user_id=u and campaign_id=campaign and key=e.id::text||':resolution';
   end if;
  end if;
  if target_state<>'resolved' and d=e.event_day-1 then perform grind_private.narrative_stage(c,e,'last_day',e.date_revision::text); end if;
  if target_state='ready' then perform grind_private.narrative_stage(c,e,'prep_ready',e.goal_revision::text); end if;
  if target_state='event_day' then
   perform grind_private.narrative_stage(c,e,'event_day',e.date_revision::text);
   if n=0 then perform grind_private.narrative_stage(c,e,'no_prep',e.date_revision::text);
   else delete from grind_private.narrative_journal where user_id=u and campaign_id=campaign and key=e.id::text||':no_prep:'||e.date_revision::text; end if;
  elsif target_state='awaiting_result' then perform grind_private.narrative_stage(c,e,'awaiting',e.date_revision::text); end if;
  update grind_private.school_events set state=target_state,grade_hash=e.grade_hash,fragment=e.fragment,revision=e.revision where user_id=u and id=e.id;
 end loop;
end $$;

create function grind_private.narrative_api(action text,request_id uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Europe/Paris')::date; camp grind_private.narrative_campaigns%rowtype;
 st grind_private.narrative_progress%rowtype; e grind_private.school_events%rowtype; fs public.focus_sessions%rowtype; g public.grades%rowtype;
 saved grind_private.narrative_requests%rowtype; c jsonb; scenes jsonb; scene jsonb; ch jsonb; cb jsonb; option jsonb; found_option jsonb;
 result jsonb; payload jsonb; n integer; before_days integer; after_days integer; next_pos integer; next_order integer; unlocked integer; xp numeric;
 ident uuid; source_choice text; first_callback integer; selected uuid; event_values jsonb; scene_values jsonb; journal_values jsonb;
begin
 if u is null then raise exception 'Authentification requise'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
 perform pg_catalog.set_config('response.headers','[{"Cache-Control":"no-store, private"},{"Vary":"Authorization"}]',true);
 if p is null or jsonb_typeof(p)<>'object' then raise exception 'Requête invalide'; end if;
 if action not in ('snapshot','advance','acknowledge','choose','preferences','reset','event_save','event_select','event_link_session','event_result','event_cancel','event_archive','event_complete','event_wait') then raise exception 'Action invalide'; end if;
 if octet_length(p::text)>4096 or p-(case action
  when 'snapshot' then array[]::text[]
  when 'advance' then array['scene_id'] when 'acknowledge' then array['scene_id']
  when 'choose' then array['scene_id','option_id'] when 'preferences' then array['enabled'] when 'reset' then array['confirm']
  when 'event_save' then array['event_id','title','subject_id','kind','day','time','graded','goal_days']
  when 'event_link_session' then array['event_id','session_id','confirm_multiple']
  when 'event_result' then array['event_id','grade_id','confirm_date']
  when 'event_complete' then array['event_id','confirm','confirm_date','actual_day']
  else array['event_id'] end)<>'{}'::jsonb then raise exception 'Paramètres invalides'; end if;
 select * into camp from grind_private.narrative_campaigns where enabled;
 if not found then return jsonb_build_object('enabled',false); end if;
 if action<>'snapshot' then
  if request_id is null then raise exception 'Identifiant requis'; end if;
  select * into saved from grind_private.narrative_requests where user_id=u and narrative_requests.request_id=narrative_api.request_id;
  if found then
   if saved.campaign_id<>camp.id or saved.action<>action or saved.payload<>p then raise exception 'Identifiant réutilisé'; end if;
   if saved.access_revision is distinct from (select np.access_revision from grind_private.narrative_progress np where np.user_id=u and np.campaign_id=camp.id) then return grind_private.narrative_api('snapshot',null,'{}'); end if;
   return saved.result;
  end if;
 end if;
 if not exists(select 1 from public.profiles where user_id=u) then raise exception 'Initialisation requise'; end if;
 c:=camp.content;scenes:=grind_private.narrative_scene_list(c);
 insert into grind_private.narrative_progress(user_id,campaign_id) values(u,camp.id) on conflict do nothing;
 select * into st from grind_private.narrative_progress where user_id=u and campaign_id=camp.id for update;
 select b.xp into xp from public.grind_balance b where b.user_id=u;
 select coalesce(max((value->>'order')::integer),0) into unlocked from jsonb_array_elements(c->'chapters') where coalesce((camp.xp_thresholds->>((value->>'order')::integer-1))::numeric,(value->>'xp_milestone_proposed')::numeric)<=xp;
 st.unlocked:=greatest(st.unlocked,unlocked);
 if action='reset' then
  if (p->>'confirm')::boolean is distinct from true then raise exception 'Confirmation requise'; end if;
  delete from grind_private.narrative_scenes where user_id=u and campaign_id=camp.id;
  delete from grind_private.narrative_journal where user_id=u and campaign_id=camp.id and event_id is null;
  st.access_revision:=st.access_revision+1;
  st.opened:=-1;st.choices:='{}';
 elsif action='preferences' then
  if jsonb_typeof(p->'enabled') is distinct from 'boolean' then raise exception 'Préférence invalide'; end if;
  if st.enabled is distinct from (p->>'enabled')::boolean then st.access_revision:=st.access_revision+1; end if;
  st.enabled:=(p->>'enabled')::boolean;
 elsif action in ('advance','acknowledge') then
  if not st.enabled then raise exception 'Lecture désactivée'; end if;
  if st.opened>=0 then
   select ns.payload||jsonb_build_object('id',ns.id) into scene from grind_private.narrative_scenes ns where ns.user_id=u and ns.campaign_id=camp.id and ns.position=st.opened;
   -- Compare an opaque disclosure handle, never a guessed author scene identifier.
   if (p->>'scene_id')::uuid is distinct from (scene->>'id')::uuid then raise exception 'Scène indisponible'; end if;
   update grind_private.narrative_scenes set acknowledged=true where user_id=u and campaign_id=camp.id and position=st.opened;
  elsif p ? 'scene_id' then raise exception 'Scène indisponible'; end if;
  if action='advance' then
   next_pos:=st.opened+1;
   if next_pos>=jsonb_array_length(scenes) then raise exception 'Lecture terminée'; end if;
   select (x->>'order')::integer into next_order from jsonb_array_elements(c->'chapters') x where exists(select 1 from jsonb_array_elements(x->'scenes') s where s->>'id'=scenes->next_pos->>'id');
   if next_order>st.unlocked then raise exception 'Contenu indisponible'; end if;
   payload:=grind_private.narrative_render(c,next_pos,st.opened,st.choices,camp.id);
   insert into grind_private.narrative_scenes(user_id,campaign_id,position,payload) values(u,camp.id,next_pos,payload);
   st.opened:=next_pos;
  end if;
 elsif action='choose' then
  if not st.enabled then raise exception 'Lecture désactivée'; end if;
  select position into n from grind_private.narrative_scenes where user_id=u and campaign_id=camp.id and id=(p->>'scene_id')::uuid;
  if not found then raise exception 'Choix indisponible'; end if;
  select x into ch from jsonb_array_elements(c->'chapters') x where x->'scenes'->-1->>'id'=scenes->n->>'id' and jsonb_typeof(x->'choice')='object';
  if ch is null then raise exception 'Choix indisponible'; end if;
  source_choice:=ch->'choice'->>'id';
  select min(grind_private.narrative_scene_index(c,x->>'at')) into first_callback from jsonb_array_elements(c->'choice_callbacks') x where x->>'choice'=source_choice;
  if first_callback<=st.opened and not st.choices ? source_choice then raise exception 'Choix clos'; end if;
  for option in select * from jsonb_array_elements(ch->'choice'->'options') loop
   if md5(camp.id::text||':'||source_choice||':'||(option->>'id'))::uuid=(p->>'option_id')::uuid then found_option:=option; end if;
  end loop;
  if found_option is null then raise exception 'Option invalide'; end if;
  if st.choices ? source_choice and st.choices->>source_choice<>found_option->>'id' then raise exception 'Choix déjà confirmé'; end if;
  st.choices:=jsonb_set(st.choices,array[source_choice],found_option->'id');
  -- Only the selected reply becomes visible; frozen callback renders are not rewritten.
  update grind_private.narrative_scenes ns set payload=jsonb_set(ns.payload,'{choice,selected}',jsonb_build_object('id',(p->>'option_id')::uuid,'reply',found_option->>'reply')) where user_id=u and campaign_id=camp.id and position=n;
 elsif action='event_save' then
  ident:=coalesce((p->>'event_id')::uuid,gen_random_uuid());
  if p ? 'event_id' then
   select * into e from grind_private.school_events where user_id=u and id=ident and campaign_id=camp.id for update;
   if not found or e.state in ('resolved','cancelled','archived') then raise exception 'Événement indisponible'; end if;
  end if;
  if jsonb_typeof(p->'title') is distinct from 'string' or p->>'title' is null or char_length(btrim(p->>'title')) not between 1 and 120 or p->>'kind' not in ('written','oral','practical','generic') or p->>'day' is null then raise exception 'Événement invalide'; end if;
  if jsonb_typeof(p->'graded') is distinct from 'boolean' then raise exception 'Événement invalide'; end if;
  if p->>'subject_id' is not null and not exists(select 1 from public.subjects where user_id=u and id=(p->>'subject_id')::uuid) then raise exception 'Matière indisponible'; end if;
  insert into grind_private.school_events(user_id,id,campaign_id,title,subject_id,kind,event_day,event_time,graded,goal_days)
   values(u,ident,camp.id,btrim(p->>'title'),(p->>'subject_id')::uuid,p->>'kind',(p->>'day')::date,(p->>'time')::time,(p->>'graded')::boolean,(p->>'goal_days')::integer)
  on conflict(user_id,id) do update set title=excluded.title,subject_id=excluded.subject_id,kind=excluded.kind,event_day=excluded.event_day,event_time=excluded.event_time,graded=excluded.graded,goal_days=excluded.goal_days,
   date_revision=school_events.date_revision+case when school_events.event_day<>excluded.event_day then 1 else 0 end,
   goal_revision=school_events.goal_revision+case when school_events.goal_days is distinct from excluded.goal_days then 1 else 0 end;
  select * into e from grind_private.school_events where user_id=u and id=ident;
  if p ? 'event_id' then
   if e.date_revision>0 then perform grind_private.narrative_stage(c,e,'rescheduled',e.date_revision::text); end if;
  else perform grind_private.narrative_stage(c,e,'announced'); end if;
  st.selected_event:=ident;
 elsif action='event_select' then
  selected:=(p->>'event_id')::uuid;
  if selected is not null and not exists(select 1 from grind_private.school_events where user_id=u and id=selected and campaign_id=camp.id) then raise exception 'Événement indisponible'; end if;
  st.selected_event:=selected;
 elsif action like 'event_%' then
  select * into e from grind_private.school_events where user_id=u and id=(p->>'event_id')::uuid and campaign_id=camp.id for update;
  if not found or e.state='cancelled' then raise exception 'Événement indisponible'; end if;
  if action='event_link_session' then
   if e.state in ('resolved','archived') then raise exception 'Événement terminé'; end if;
   select * into fs from public.focus_sessions where user_id=u and id=(p->>'session_id')::uuid and state='completed' and worked_seconds>=300 and finished_at>=e.created_at and day<e.event_day;
   if not found then raise exception 'Séance admissible indisponible'; end if;
   if exists(select 1 from grind_private.event_sessions where user_id=u and session_id=fs.id and event_id<>e.id) and (p->>'confirm_multiple')::boolean is distinct from true then raise exception 'Confirmer le rattachement multiple sans gain supplémentaire'; end if;
   select count(distinct s.day)::integer into before_days from grind_private.event_sessions l join public.focus_sessions s on s.user_id=l.user_id and s.id=l.session_id where l.user_id=u and l.event_id=e.id and s.day<e.event_day;
   insert into grind_private.event_sessions(user_id,event_id,session_id) values(u,e.id,fs.id) on conflict do nothing;
   select count(distinct s.day)::integer into after_days from grind_private.event_sessions l join public.focus_sessions s on s.user_id=l.user_id and s.id=l.session_id where l.user_id=u and l.event_id=e.id and s.day<e.event_day;
   if after_days>before_days then
    if before_days=0 then perform grind_private.narrative_stage(c,e,'prep_first');
    elsif e.repeat_count<3 then perform grind_private.narrative_stage(c,e,'repeat:'||e.repeat_count::text);update grind_private.school_events set repeat_count=repeat_count+1 where user_id=u and id=e.id; end if;
   end if;
  elsif action='event_result' then
   if not e.graded then raise exception 'Événement non noté'; end if;
   select * into g from public.grades where user_id=u and id=(p->>'grade_id')::uuid and deleted_at is null;
   if not found then raise exception 'Évaluation indisponible'; end if;
   if g.assessment_date<>e.event_day and (p->>'confirm_date')::boolean is distinct from true then raise exception 'Confirmer l’association et la date réelle'; end if;
   update grind_private.school_events set grade_id=g.id,event_day=case when (p->>'confirm_date')::boolean then g.assessment_date else event_day end,state='awaiting_result',completed_ungraded=false where user_id=u and id=e.id;
  elsif action='event_cancel' then
   update grind_private.school_events set state='cancelled',fragment=null where user_id=u and id=e.id;
   delete from grind_private.narrative_journal where user_id=u and campaign_id=camp.id and key=e.id::text||':resolution';
   perform grind_private.narrative_stage(c,e,'cancelled');
  elsif action='event_archive' then
   if e.fragment is not null then raise exception 'Un résultat connu doit être conservé'; end if;
   update grind_private.school_events set state='archived',fragment=null where user_id=u and id=e.id;
   delete from grind_private.narrative_journal where user_id=u and campaign_id=camp.id and key=e.id::text||':resolution';
   perform grind_private.narrative_stage(c,e,'grade_not_available');
  elsif action='event_complete' then
   if e.graded or (p->>'confirm')::boolean is distinct from true then raise exception 'Confirmation de fin non notée requise'; end if;
   if e.event_day>d and ((p->>'confirm_date')::boolean is distinct from true or p->>'actual_day' is null) then raise exception 'Confirmer la date réelle de fin'; end if;
   if p->>'actual_day' is not null and ((p->>'actual_day')::date>d or not isfinite((p->>'actual_day')::date)) then raise exception 'Date réelle invalide'; end if;
   update grind_private.school_events set event_day=coalesce((p->>'actual_day')::date,event_day),completed_ungraded=true,state='resolved' where user_id=u and id=e.id;
   perform grind_private.narrative_stage(c,e,'completed_ungraded');
  elsif action='event_wait' then
   if e.state<>'awaiting_result' then raise exception 'Aucun résultat en attente'; end if;
   perform grind_private.narrative_stage(c,e,'grade_delayed');
  end if;
  st.selected_event:=e.id;
 end if;
 perform grind_private.narrative_sync(c,camp.id);
 if st.enabled then
  if st.last_seen is not null and d-st.last_seen>=7 then perform grind_private.narrative_emit(u,camp.id,null,'return:'||d::text,jsonb_build_object('text',c->'shared_event_text'->>'return_after_absence')); end if;
  if st.opened=jsonb_array_length(scenes)-1 then perform grind_private.narrative_emit(u,camp.id,null,'complete',jsonb_build_object('text',c->'shared_event_text'->>'campaign_complete')); end if;
 end if;
 st.last_seen:=d;
 update grind_private.narrative_progress set access_revision=st.access_revision,opened=st.opened,choices=st.choices,unlocked=st.unlocked,enabled=st.enabled,selected_event=st.selected_event,last_seen=st.last_seen where user_id=u and campaign_id=camp.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',ns.id,'content',ns.payload,'acknowledged',ns.acknowledged,'choice_closed',(select coalesce(min(grind_private.narrative_scene_index(c,cb->>'at'))<=st.opened,false) from jsonb_array_elements(c->'choice_callbacks') cb where cb->>'choice'=(select ch->'choice'->>'id' from jsonb_array_elements(c->'chapters') ch where ch->'scenes'->-1->>'id'=scenes->ns.position->>'id'))) order by ns.position),'[]') into scene_values from grind_private.narrative_scenes ns where ns.user_id=u and ns.campaign_id=camp.id and st.enabled;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'subject_id',x.subject_id,'kind',x.kind,'day',x.event_day,'time',x.event_time,'graded',x.graded,'goal_days',x.goal_days,'state',x.state,'grade_id',x.grade_id,'revision',x.revision,
  'narrative_title',case when st.enabled then grind_private.narrative_event_text(c,x,'title') else null end,
  'fragment',case when st.enabled then x.fragment else null end,
  'preparation_days',(select count(distinct s.day) from grind_private.event_sessions l join public.focus_sessions s on s.user_id=l.user_id and s.id=l.session_id where l.user_id=u and l.event_id=x.id and s.day<x.event_day),
  'session_ids',(select coalesce(jsonb_agg(session_id),'[]') from grind_private.event_sessions where user_id=u and event_id=x.id)) order by x.event_day,x.id),'[]') into event_values from grind_private.school_events x where user_id=u and campaign_id=camp.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'event_id',event_id,'body',body,'revision',revision) order by updated_at,ordinal),'[]') into journal_values from grind_private.narrative_journal where user_id=u and campaign_id=camp.id and st.enabled and (event_id=st.selected_event or event_id is null);
 next_pos:=st.opened+1;
 select (x->>'order')::integer into next_order from jsonb_array_elements(c->'chapters') x where exists(select 1 from jsonb_array_elements(x->'scenes') s where s->>'id'=scenes->next_pos->>'id');
 result:=jsonb_build_object('enabled',true,'reading_enabled',st.enabled,'can_advance',st.enabled and coalesce(next_order<=st.unlocked,false),'complete',next_pos>=jsonb_array_length(scenes),
  'scenes',scene_values,'events',event_values,'selected_event',st.selected_event,'journal',journal_values,'server_day',d,
  'empty_text',case when st.enabled and jsonb_array_length(event_values)=0 then c->'shared_event_text'->>'no_event' else null end,
  'overlap_text',case when st.enabled and (select count(*) from grind_private.school_events where user_id=u and campaign_id=camp.id and event_day=d and state not in ('cancelled','archived','resolved'))>1 then c->'shared_event_text'->>'event_overlap' else null end);
 if action<>'snapshot' then insert into grind_private.narrative_requests(user_id,request_id,campaign_id,action,payload,result,access_revision) values(u,request_id,camp.id,action,p,result,st.access_revision); end if;
 return result;
end $$;
create function public.grind_story_snapshot() returns jsonb language sql security invoker set search_path='' as $$select grind_private.narrative_api('snapshot',null,'{}')$$;
create function public.grind_story_action(request_id uuid,action text,payload jsonb) returns jsonb language sql security invoker set search_path='' as $$select grind_private.narrative_api(action,request_id,payload)$$;
revoke all on function grind_private.narrative_interpolate(text,text,date),grind_private.narrative_scene_list(jsonb),grind_private.narrative_scene_index(jsonb,text),grind_private.narrative_render(jsonb,integer,integer,jsonb,uuid),grind_private.narrative_emit(uuid,uuid,uuid,text,jsonb,integer),grind_private.narrative_event_text(jsonb,grind_private.school_events,text),grind_private.narrative_stage(jsonb,grind_private.school_events,text,text),grind_private.narrative_sync(jsonb,uuid) from public,anon,authenticated;
revoke all on function grind_private.narrative_api(text,uuid,jsonb),public.grind_story_snapshot(),public.grind_story_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function grind_private.narrative_api(text,uuid,jsonb),public.grind_story_snapshot(),public.grind_story_action(uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
