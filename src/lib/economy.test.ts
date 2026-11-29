import {describe,test,expect} from 'vitest'
import {averages,gradeReward,normalized,gradeTargets,rank,level,elapsed,focusPay,schoolPayTotal,schoolPayTier,admissibleMinutes,parisDay,monday,quests,streak} from './economy'
import type {Grade,Focus,Transaction} from './types'
const grade=(id:string,score:number,rest:Partial<Grade>={}):Grade=>({id,subject_id:'math',title:id,assessment_date:'2026-11-29',score,out_of:20,coefficient:1,awarded_amount:0,deleted_at:null,...rest})
const session=(rest:Partial<Focus>={}):Focus=>({id:'s',subject_id:'math',label:'',planned_minutes:25,state:'completed',started_at:'2026-11-29T10:00:00Z',running_since:null,worked_seconds:1500,paid_minutes:25,day:'2026-11-29',evidence:'Preuve',...rest})
describe('contrat économique',()=>{
 test.each([[9.99,0],[10,5],[12,15],[14,25],[15,40],[16,60],[18,80],[20,100]])('borne %s', (n,g)=>expect(gradeReward(n)).toBe(g))
 test('normalisation sans arrondi',()=>expect(gradeReward(normalized(8.5,14))).toBe(15))
 test('moyennes pondérées puis moyenne des matières',()=>{expect(averages([]).general).toBeNull();const a=averages([grade('a',15,{coefficient:2}),grade('b',10),grade('c',20,{subject_id:'fr'})]);expect(a.subjects.get('math')).toBeCloseTo(13.333333);expect(a.general).toBeCloseTo(16.666667)})
 test('chronologie, anciennes notes et corrections',()=>{const gs=[grade('a',10,{assessment_date:'2026-11-28'}),grade('b',12),grade('c',14,{assessment_date:'2026-11-30'})];expect([...gradeTargets(gs,'2026-11-29').values()]).toEqual([0,40,50]);expect(gradeTargets(gs.map(g=>g.id==='b'?{...g,deleted_at:'now'}:g),'2026-11-29').get('c')).toBe(50);expect(gradeTargets(gs.map(g=>g.id==='a'?{...g,score:11}:g),'2026-11-29').get('b')).toBe(15);expect(gradeTargets([grade('first',12)],'2026-11-29').get('first')).toBe(15)})
 test.each([[0,'Bronze'],[500,'Argent'],[1500,'Or'],[3000,'Platine'],[5000,'Diamant'],[10000,'Master'],[20000,'Légende']])('rang %s',(xp,name)=>{expect(rank(Number(xp))).toBe(name);expect(level(Number(xp))).toBe(1+Math.floor(Number(xp)/100))})
 test('durées, pause, reload et limites',()=>{const s=session({state:'active',running_since:'2026-11-29T10:05Z',worked_seconds:300});expect(elapsed(s,Date.parse('2026-11-29T10:10Z'))).toBe(600);expect(elapsed({...s,state:'paused',running_since:null},Date.parse('2026-11-29T11:00Z'))).toBe(300);expect(focusPay(299,0)).toBe(0);expect(focusPay(300,0)).toBe(5);expect(focusPay(1559,0)).toBe(25);expect(focusPay(9000,0)).toBe(90);expect(focusPay(5400,140)).toBe(50);expect(focusPay(5400,150)).toBe(45)})
 test.each([[120,120],[150,150],[180,165],[240,195],[300,210],[360,225]])('travail total %s min = %s G',(minutes,g)=>expect(schoolPayTotal(minutes)).toBe(g))
 test.each([[145,10,7.5],[235,10,3.75],[240,5,1.25],[149,5,3],[239,5,1.5]])('palier en cours de session à %s min',(before,duration,g)=>expect(focusPay(duration*60,before)).toBe(g))
 test('fractions conservées et fractionnement sans avantage',()=>{for(const total of [150,180,240,300,360]){let g=0;for(let before=0;before<total;before+=5)g+=focusPay(300,before);expect(g).toBe(schoolPayTotal(total))}expect(focusPay(299,240)).toBe(0);expect(focusPay(301,240)).toBe(1.25);expect(focusPay(99999,300)).toBe(22.5)})
 test('taux marginal et prochain palier',()=>{expect(schoolPayTier(149)).toEqual({rate:1,next:150,nextRate:0.5});expect(schoolPayTier(150)).toEqual({rate:0.5,next:240,nextRate:0.25});expect(schoolPayTier(240)).toEqual({rate:0.25,next:null,nextRate:null})})
 test('historique plafonné, jours, états et minimum admissible',()=>{const ss=[session({worked_seconds:5400,paid_minutes:90}),session({worked_seconds:5400,paid_minutes:60}),session({worked_seconds:3600,paid_minutes:0}),session({worked_seconds:299}),session({state:'canceled',worked_seconds:300}),session({state:'paused',worked_seconds:300}),session({day:'2026-11-28'})];expect(admissibleMinutes(ss,'2026-11-29')).toBe(240);expect(admissibleMinutes(ss,'2026-11-28')).toBe(25);expect(focusPay(300,admissibleMinutes(ss,'2026-11-29'))).toBe(1.25)})
 test('Paris DST, jour et semaine ISO',()=>{expect(parisDay(new Date('2026-03-28T23:30Z'))).toBe('2026-03-29');expect(parisDay(new Date('2026-10-25T23:30Z'))).toBe('2026-10-26');expect(monday('2026-11-29')).toBe('2026-11-23');expect(monday('2026-11-30')).toBe('2026-11-30')})
 test('missions et série sans gain fictif',()=>{const ss=Array.from({length:5},(_,i)=>session({id:String(i),day:`2026-11-${23+i}`,worked_seconds:3600,subject_id:String(i%3)}));const q=quests(ss,[],'2026-11-29');expect(q.slice(0,3).every(q=>q.value>=q.target)).toBe(true);expect(q.every(q=>!q.awarded)).toBe(true);expect(streak(ss,'2026-11-28')).toBe(5);expect(quests(ss,[],'2026-11-30')[0].value).toBe(0)})
})

test('préparations annulées exclues des missions et réattribution comptée une fois',()=>{
 const base:Transaction={id:'bonus',event_key:'task:2026-11-29:prepare',kind:'task',amount:15,xp_delta:15,label:'Préparation',day:'2026-11-29',created_at:'2026-11-29T17:49:37Z'}
 const correction:Transaction={...base,id:'correction',event_key:'correction:bonus',kind:'correction',amount:-15,xp_delta:-15,correction_of:base.id}
 const value=(rows:Transaction[])=>quests([],rows,'2026-11-29').find(q=>q.code==='prepare')!.value
 expect(value([base])).toBe(1);expect(value([base,correction])).toBe(0)
 expect(value([base,correction,{...base,id:'retry',event_key:'task:2026-11-29:prepare:session'}])).toBe(1)
})
