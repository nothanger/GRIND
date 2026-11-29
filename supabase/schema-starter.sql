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
