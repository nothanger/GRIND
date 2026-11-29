import {readFile,readdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {extname,join} from 'node:path'
const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean)
async function dist(dir){try{for(const f of await readdir(dir,{withFileTypes:true})){const path=join(dir,f.name);if(f.isDirectory())await dist(path);else files.push(path)}}catch{/* A source-only check is allowed before build. */}}
await dist('dist');await dist('public')
const confidential=process.env.GRIND_NARRATIVE_FIXTURE?JSON.parse(await readFile(process.env.GRIND_NARRATIVE_FIXTURE,'utf8')):null
const strings=[],names=[]
function collect(v){if(typeof v==='string'&&v.length>=40)strings.push(v);else if(Array.isArray(v))v.forEach(collect);else if(v&&typeof v==='object')Object.entries(v).filter(([key])=>key!=='fragment_policy').forEach(([,value])=>collect(value))}
if(confidential){collect(confidential);for(const c of Object.values(confidential.characters))for(const key of ['name','later_name'])if(c[key])names.push(c[key])}
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const namePatterns=names.map(n=>new RegExp('(?<![\\p{L}\\p{N}_])'+escape(n)+'(?![\\p{L}\\p{N}_])','iu'))
let checked=0
for(const f of [...new Set(files)]){
 if(f!=='docs/living-companion/INTEGRATION.md'&&(/(?:^|\/)(?:campaign\.json|EDITORIAL_REPORT_PRIVATE\.md|INTEGRATION\.md|REVIEW\.md|verify_editorial\.py|validate\.py)$/.test(f)||/CONFIDENTIELLE|\.private\.sql$|\.confidential\.json$/i.test(f)))throw Error('Confidential file rejected: '+f)
 if(!['.ts','.tsx','.mjs','.json','.html','.css','.md','.sql','.js','.webmanifest','.svg','.txt','.py'].includes(extname(f)))continue
 let s;try{s=await readFile(f,'utf8')}catch{continue}
 if(strings.some(t=>s.includes(t))||namePatterns.some(r=>r.test(s)))throw Error('Confidential content boundary failed: '+f)
 checked++
}
console.log(`Boundary PASS: ${checked} text assets; ${confidential?'private reference checked':'structural check only'}; no content logged.`)
