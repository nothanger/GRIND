// This command only creates a PRIVATE provisioning script. It never connects to a service.
import {randomUUID} from 'node:crypto'
import {readFile,open,realpath} from 'node:fs/promises'
import {resolve,dirname,isAbsolute,relative,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {calibrateMilestones} from '../src/features/narrative/calibration.ts'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
function inside(path){const r=relative(root,path);return r===''||r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r)}
function validate(c){
 const assert=value=>{if(!value)throw Error('Invalid private content; inspect it privately')}
 assert(c.schema_version===2&&typeof c.campaign_id==='string'&&Array.isArray(c.chapters)&&c.chapters.length>1)
 const scenes=c.chapters.flatMap(ch=>ch.scenes),ids=new Set(scenes.map(s=>s.id))
 assert(ids.size===scenes.length&&c.chapters.every((ch,i)=>ch.order===i+1&&typeof ch.title==='string'&&ch.scenes.length>0))
 assert(scenes.every(s=>typeof s.text==='string'&&s.text.length>0&&Array.isArray(s.dialogue)&&s.dialogue.every(d=>typeof d.line==='string'&&c.characters[d.speaker])))
 assert(Object.values(c.characters).every(ch=>ids.has(ch.reveal_at)&&(!ch.later_name||ids.has(ch.later_name_reveal_at))))
 const choices=c.chapters.filter(ch=>ch.choice).map(ch=>ch.choice),choiceMap=new Map(choices.map(ch=>[ch.id,ch]))
 assert(choices.every(ch=>Array.isArray(ch.options)&&ch.options.length===2&&new Set(ch.options.map(o=>o.id)).size===2&&ch.options.every(o=>typeof o.label==='string'&&typeof o.reply==='string')))
 assert(c.choice_callbacks.every(cb=>ids.has(cb.at)&&choiceMap.has(cb.choice)&&choiceMap.get(cb.choice).options.every(o=>typeof cb.variants[o.id]==='string')&&scenes.findIndex(s=>s.id===cb.at)>scenes.findIndex(s=>s.id===c.chapters.find(ch=>ch.choice?.id===cb.choice).scenes.at(-1).id)))
 assert(c.event_archetypes.length===4&&['written','oral','practical','generic'].every(id=>c.event_archetypes.some(a=>a.id===id)))
 assert(c.event_archetypes.every(a=>a.fragment_policy==='one_equal_fragment_per_resolved_graded_event'&&a.prep_repeat_variants.length===2&&['announced','prep_first','prep_repeat','prep_ready','last_day','event_day','awaiting','no_prep','cancelled','rescheduled'].every(k=>typeof a.stages[k]==='string')&&c.outcome_bands.every(b=>typeof a.outcomes[b.id]?.text==='string'&&typeof a.outcomes[b.id]?.next==='string')))
 const schedule=calibrateMilestones(c.chapters.map(ch=>ch.xp_milestone_proposed));return schedule
}
try{
 const [source,output,requestedVersion='1']=process.argv.slice(2)
 const version=Number(requestedVersion)
 if(!Number.isSafeInteger(version)||version<1||version>2147483647)throw Error('Invalid content version')
 if(!source||!output)throw Error('Provide a private input JSON and an output SQL path outside this repository')
 const out=resolve(output),parent=await realpath(dirname(out)),input=await realpath(source)
 if(inside(resolve(parent,out.split('/').at(-1)))||inside(input))throw Error('Private files must remain outside the repository')
 const content=JSON.parse(await readFile(input,'utf8')),calibration=validate(content)
 const quote=value=>"E'"+String(value).replaceAll("\\","\\\\").replaceAll("'","''")+"'"
 let guard;do{guard='$import_'+randomUUID().replaceAll('-','')+'$'}while(JSON.stringify(content).includes(guard))
 const sql=`begin;\nDO ${guard}begin\n if has_table_privilege('anon','grind_private.narrative_campaigns','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','grind_private.narrative_campaigns','SELECT,INSERT,UPDATE,DELETE') then raise exception 'Private storage ACL verification failed'; end if;\n if not exists(select 1 from pg_class where oid='grind_private.narrative_campaigns'::regclass and relrowsecurity) then raise exception 'Private storage RLS verification failed'; end if;\n if exists(select 1 from grind_private.narrative_campaigns where source_key=${quote(content.campaign_id)} and version=${version} and (content is distinct from ${quote(JSON.stringify(content))}::jsonb or xp_thresholds is distinct from ${quote(JSON.stringify(calibration.thresholds))}::jsonb)) then raise exception 'Content version is immutable'; end if;\nend ${guard};\ninsert into grind_private.narrative_campaigns(source_key,version,content,xp_thresholds,calibration_verified,enabled) values(${quote(content.campaign_id)},${version},${quote(JSON.stringify(content))}::jsonb,${quote(JSON.stringify(calibration.thresholds))}::jsonb,true,false) on conflict(source_key,version) do nothing;\ncommit;\n`
 const f=await open(out,'wx',0o600);try{await f.writeFile(sql)}finally{await f.close()}
 console.log('Private import prepared; validation and calibration passed; activation remains disabled.')
}catch{console.error('Private preparation failed. Check input, schema and an unused output path outside the repository.');process.exitCode=1}
