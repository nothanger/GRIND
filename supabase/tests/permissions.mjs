import assert from 'node:assert/strict'

// Expected API contract, independent of migration catalogue/name matching.
const wrappers = [
 'public.grind_snapshot()',
 'public.grind_init()',
 'public.grind_subject_create(uuid,text)',
 'public.grind_profile_update(uuid,text)',
 'public.grind_focus_start(uuid,uuid,integer,text)',
 'public.grind_focus_pause(uuid,uuid)',
 'public.grind_focus_resume(uuid,uuid)',
 'public.grind_focus_cancel(uuid,uuid)',
 'public.grind_focus_finish(uuid,uuid,text,boolean,jsonb,integer)',
 'public.grind_grade_upsert(uuid,uuid,uuid,text,date,numeric,numeric,numeric)',
 'public.grind_grade_delete(uuid,uuid)',
 'public.grind_purchase(uuid,text)',
 'public.grind_purchase_redeem(uuid,uuid)',
 'public.grind_purchase_refund(uuid,uuid)',
]
const dispatcher = 'grind_private.act(text,uuid,jsonb)'
const internal = ['grind_private.recalculate_grades()', 'grind_private.evaluate_quests()']
const witnesses = ['grind_private.audit_unrelated()', 'public.grindxaudit_unrelated()']
const inheritedWitness = 'grind_private.audit_default_execute()'
const allWitnesses = [...witnesses,inheritedWitness]

export async function installPermissionWitnesses(admin) {
 await admin.query(`
  create schema grind_private;
  create function grind_private.audit_unrelated() returns text
   language sql security definer set search_path='' as $$select 'private sentinel'::text$$;
  revoke all on function grind_private.audit_unrelated() from public, anon, authenticated;
  create function public.grindXaudit_unrelated() returns text
   language sql security definer set search_path='' as $$select 'public sentinel'::text$$;
  revoke all on function public.grindXaudit_unrelated() from public, anon, authenticated;
  create function grind_private.audit_default_execute() returns text
   language sql security definer set search_path='' as $$select 'default PUBLIC sentinel'::text$$;
  -- Exercise explicit revocations despite permissive creator defaults.
  alter default privileges in schema public, grind_private grant execute on functions to anon, authenticated;
 `)
 const initial=(await admin.query("select has_function_privilege('authenticated',$1,'EXECUTE') as executable, has_schema_privilege('authenticated','grind_private','USAGE') as schema_usage",[inheritedWitness])).rows[0]
 assert.ok(initial.executable&&!initial.schema_usage,'fixture: default PUBLIC EXECUTE hidden by schema ACL')
 return (await admin.query('select oid::regprocedure::text as signature, proacl::text as acl from pg_proc where oid=any($1::regprocedure[]) order by 1', [witnesses])).rows
}

export async function verifyPermissions({admin,authenticated,anon,witnessesBefore,ok}) {
 const denied = async (client,sql,code='42501') => {
  await assert.rejects(() => client.query(sql), error => error.code===code)
  ok(true, `rejected ${sql}`)
 }
 const witnessesAfter = (await admin.query('select oid::regprocedure::text as signature, proacl::text as acl from pg_proc where oid=any($1::regprocedure[]) order by 1', [witnesses])).rows
 assert.deepEqual(witnessesAfter,witnessesBefore)
 ok(true,'witness ACLs unchanged')
 for (const signature of [...wrappers, dispatcher, ...internal, ...allWitnesses]) {
  const meta = (await admin.query(`
   select p.prosecdef, p.proconfig,
    has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
    has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
    exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
     where a.grantee=0 and a.privilege_type='EXECUTE') as public_execute
   from pg_proc p where p.oid=$1::regprocedure`, [signature])).rows[0]
  ok(meta!==undefined,`function exists ${signature}`)
  ok(!meta.public_execute&&!meta.anon_execute,`no inherited PUBLIC/anon execution ${signature}`)
  const allowed = wrappers.includes(signature)||signature===dispatcher
  ok(meta.authenticated_execute===allowed,`exact authenticated allowlist ${signature}`)
  if (!allWitnesses.includes(signature)) {
   ok(meta.proconfig?.includes('search_path=""'),`empty search_path ${signature}`)
   ok(meta.prosecdef===!wrappers.includes(signature),`expected security mode ${signature}`)
  }
 }
 for (const signature of [...internal,...allWitnesses]) {
  await denied(authenticated,`select ${signature}`)
  await denied(anon,`select ${signature}`)
 }
 await denied(anon,"select grind_private.act('init',null,'{}'::jsonb)")
 await denied(anon,'select public.grind_snapshot()')
 await denied(authenticated,'select * from grind_private.action_requests')
 // Call as owner without a JWT: exercise every SECURITY DEFINER authorization guard,
 // separately from the client permission denial above.
 for (const sql of ["select grind_private.act('init',null,'{}'::jsonb)",
  'select grind_private.recalculate_grades()', 'select grind_private.evaluate_quests()']) {
  await denied(admin,sql,'P0001')
 }
 for (const table of ['profiles','subjects','grades','focus_sessions','purchases','transactions','rewards']) {
  const meta=(await admin.query(`select
   has_table_privilege('anon',$1,'SELECT') as anon_read,
   has_table_privilege('authenticated',$1,'SELECT') as authenticated_read,
   has_table_privilege('authenticated',$1,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as authenticated_write,
   has_table_privilege('anon',$1,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') as anon_write`,['public.'+table])).rows[0]
  ok(!meta.anon_read&&meta.authenticated_read&&!meta.authenticated_write&&!meta.anon_write,`read-only table ACL ${table}`)
 }
 // Effective inherited permissions, not just direct ACL entries.
 await admin.query('create role grind_acl_inheritor nologin inherit; grant anon, authenticated to grind_acl_inheritor')
 for (const signature of [...wrappers,dispatcher,...internal,...allWitnesses]) {
  const allowed=wrappers.includes(signature)||signature===dispatcher
  const meta=(await admin.query("select has_function_privilege('grind_acl_inheritor',$1,'EXECUTE') as allowed",[signature])).rows[0]
  ok(meta.allowed===allowed,`inherited role privileges ${signature}`)
 }
}
