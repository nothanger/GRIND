-- Admin-only repair, AFTER economic_incident migration. No secret or user UUID.
-- Exact incident fingerprint; unexpected/ambiguous history causes a full rollback.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
declare s public.focus_sessions%rowtype; t public.transactions%rowtype;
 n integer; credited numeric; corrected_xp numeric; remaining numeric; expected numeric; correction_key text;
begin
 select count(*) into n from public.focus_sessions where finished_at >= '2026-11-29 17:49:37+00' and finished_at < '2026-11-29 17:49:38+00' and state='completed';
 if n<>1 then raise exception 'Incident absent ou ambigu : arrêt sans modification'; end if;
 select * into strict s from public.focus_sessions where finished_at >= '2026-11-29 17:49:37+00' and finished_at < '2026-11-29 17:49:38+00' and state='completed';
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(s.user_id::text,0));
 select * into strict s from public.focus_sessions where id=s.id for update;
 if s.day<>'2026-11-29'::date or s.worked_seconds not in (3600,5400) or s.paid_minutes not in (60,90) then raise exception 'Durée inattendue'; end if;
 -- A later session/quest may require an additional tariff/quest review; do not guess.
 if exists(select 1 from public.focus_sessions where user_id=s.user_id and state='completed' and id<>s.id and day=s.day)
 or exists(select 1 from public.transactions where user_id=s.user_id and kind='quest' and day between '2026-11-23' and '2026-11-29') then raise exception 'Autres sessions ou missions : revue requise'; end if;
 if not exists(select 1 from public.transactions where user_id=s.user_id and event_key='start:2026-11-29' and kind='start' and amount=5 and xp_delta=5) then raise exception 'Premier effort inattendu'; end if;
 -- Refuse an unlinked prior debit rather than risk a second regularization.
 if exists(select 1 from public.transactions where user_id=s.user_id and amount<0 and kind not in ('purchase','grade','correction'))
 or exists(select 1 from public.transactions where user_id=s.user_id and kind='grade' and amount<0 and event_key not like 'grade:%') then raise exception 'Débit non identifié : revue requise'; end if;
 for t in select * from public.transactions where user_id=s.user_id and event_key in ('focus:'||s.id,'task:2026-11-29:prepare','task:2026-11-29:difficult') loop
  expected:=case when t.kind='focus' and t.amount=90 then 30
   when t.event_key='task:2026-11-29:prepare' and t.kind='task' and t.amount=15 and t.label='Bonus prepare : Non' then 15
   when t.event_key='task:2026-11-29:difficult' and t.kind='task' and t.amount=10 and t.label='Bonus difficult : Non' then 10 else null end;
  if expected is null or t.xp_delta<>t.amount then raise exception 'Écriture originale inattendue'; end if;
  correction_key:='correction:incident-20261129:'||t.id;
  select coalesce(sum(amount),0),coalesce(sum(xp_delta),0) into credited,corrected_xp from public.transactions where user_id=s.user_id and correction_of=t.id;
  if credited<>corrected_xp or credited < -expected or credited>0 then raise exception 'Corrections existantes incohérentes : revue requise'; end if;
  remaining:=expected+credited;
  if remaining>0 then
   insert into public.transactions(user_id,event_key,kind,amount,xp_delta,label,day,correction_of)
   values(s.user_id,correction_key,'correction',-remaining,-remaining,
    case when t.kind='focus' then 'Correction incident 29/11 : 90 → 60 minutes effectives' else 'Correction incident 29/11 : bonus refusé ('||split_part(t.event_key,':',3)||')' end,s.day,t.id);
  end if;
 end loop;
 select count(*) into n from public.transactions where user_id=s.user_id and event_key in ('focus:'||s.id,'task:2026-11-29:prepare','task:2026-11-29:difficult');
 if n<>3 then raise exception 'Écritures originales incomplètes'; end if;
 update public.focus_sessions set worked_seconds=3600,paid_minutes=60 where id=s.id and user_id=s.user_id;
 if (select sum(c.amount) from public.transactions c join public.transactions original on original.id=c.correction_of where original.user_id=s.user_id and original.event_key in ('focus:'||s.id,'task:2026-11-29:prepare','task:2026-11-29:difficult'))<>-55 then raise exception 'Total de régularisation incorrect'; end if;
end $$;
commit;
