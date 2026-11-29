import type {Focus,Grade,Transaction} from './types'
export const normalized=(score:number,outOf:number)=>score/outOf*20
export function gradeReward(value:number){return value>=20?100:value>=18?80:value>=16?60:value>=15?40:value>=14?25:value>=12?15:value>=10?5:0}
export function averages(grades:Grade[]){
 const groups=new Map<string,{total:number;coef:number}>()
 for(const g of grades.filter(g=>!g.deleted_at)){const a=groups.get(g.subject_id)??{total:0,coef:0};a.total+=normalized(g.score,g.out_of)*g.coefficient;a.coef+=Number(g.coefficient);groups.set(g.subject_id,a)}
 const subjects=new Map([...groups].map(([id,g])=>[id,g.total/g.coef]));return {subjects,general:subjects.size?[...subjects.values()].reduce((a,b)=>a+b,0)/subjects.size:null}
}
export function gradeTargets(grades:Grade[],launch:string){
 const prev=new Map<string,number>();const targets=new Map<string,number>()
 for(const g of [...grades].sort((a,b)=>a.assessment_date.localeCompare(b.assessment_date)||a.id.localeCompare(b.id))){
 if(g.deleted_at){targets.set(g.id,0);continue} const n=normalized(g.score,g.out_of),p=prev.get(g.subject_id)
 targets.set(g.id,g.assessment_date>=launch?gradeReward(n)+(p!==undefined&&n-p>=2?25:0):0);prev.set(g.subject_id,n)
 }return targets
}
export function rank(xp:number){return xp>=20000?'Légende':xp>=10000?'Master':xp>=5000?'Diamant':xp>=3000?'Platine':xp>=1500?'Or':xp>=500?'Argent':'Bronze'}
export const level=(xp:number)=>1+Math.floor(Math.max(0,xp)/100)
export function parisDay(date:Date){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(date)}
export function monday(day:string){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)}
export function elapsed(s:Focus,now:number){return Math.min(5400,s.worked_seconds+(s.running_since?Math.max(0,Math.floor((Math.min(now,Date.parse(s.started_at)+43200000)-Date.parse(s.running_since))/1000)):0))}
// UI estimate only. The server awards the same marginal tariff under a user lock.
export function schoolPayTotal(minutes:number){const n=Math.max(0,Math.floor(minutes));return Math.min(n,150)+Math.max(0,Math.min(n,240)-150)*0.5+Math.max(0,n-240)*0.25}
export function focusPay(seconds:number,admissibleToday:number){const mins=Math.floor(Math.max(0,Math.min(seconds,5400))/60);return seconds<300?0:schoolPayTotal(admissibleToday+mins)-schoolPayTotal(admissibleToday)}
export function admissibleMinutes(sessions:Focus[],day:string){return sessions.filter(s=>s.state==='completed'&&s.day===day&&s.worked_seconds>=300).reduce((n,s)=>n+Math.floor(s.worked_seconds/60),0)}
export function schoolPayTier(minutes:number){return minutes<150?{rate:1,next:150,nextRate:0.5}:minutes<240?{rate:0.5,next:240,nextRate:0.25}:{rate:0.25,next:null,nextRate:null}}
export function quests(sessions:Focus[],ledger:Transaction[],day:string){
 const start=monday(day),end=new Date(start+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+7);const until=end.toISOString().slice(0,10)
 const eligible=sessions.filter(s=>s.state==='completed'&&s.worked_seconds>=300&&s.day!>=start&&s.day!<until)
 const days=new Map<string,number>();eligible.forEach(s=>days.set(s.day!, (days.get(s.day!)??0)+Math.floor(s.worked_seconds/60)))
 const prep=new Set(ledger.filter(t=>t.kind==='task'&&t.event_key.split(':')[2]==='prepare'&&ledger.filter(c=>c.correction_of===t.id).reduce((n,c)=>n+c.amount,0)>-t.amount&&t.day>=start&&t.day<until).map(t=>t.day))
 return [{code:'days',label:'25 minutes sur 5 jours',value:[...days.values()].filter(n=>n>=25).length,target:5,reward:50},{code:'minutes',label:'300 minutes de travail',value:eligible.reduce((n,s)=>n+Math.floor(s.worked_seconds/60),0),target:300,reward:60},{code:'subjects',label:'Explorer 3 matières',value:new Set(eligible.map(s=>s.subject_id)).size,target:3,reward:30},{code:'prepare',label:'Préparer sur 2 jours',value:prep.size,target:2,reward:40}].map(q=>({...q,awarded:ledger.some(t=>t.event_key===`quest:${start}:${q.code}`)}))
}
export function streak(sessions:Focus[],day:string){const days=new Map<string,number>();sessions.filter(s=>s.state==='completed').forEach(s=>days.set(s.day!, (days.get(s.day!)??0)+Math.floor(s.worked_seconds/60)));let n=0;const d=new Date(day+'T12:00Z');if((days.get(day)??0)<25)d.setUTCDate(d.getUTCDate()-1);while((days.get(d.toISOString().slice(0,10))??0)>=25){n++;d.setUTCDate(d.getUTCDate()-1)}return n}
export const fmt=(n:number)=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n)
