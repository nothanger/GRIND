import {test,expect} from 'vitest'
import {CompanionPresentation} from './presentation'
import type {Focus} from '../../lib/types'
const session=(state:Focus['state']):Focus=>({id:'synthetic',subject_id:'math',label:'',planned_minutes:25,state,started_at:'2026-11-29T12:00Z',running_since:state==='active'?'2026-11-29T12:00Z':null,worked_seconds:300,paid_minutes:5,day:state==='completed'?'2026-11-29':null,evidence:null})
test('projection des états serveur sans modifier la session ou les temps',()=>{
 const p=new CompanionPresentation(()=>.5),active=Object.freeze(session('active')),paused=Object.freeze(session('paused'))
 p.update([active]);expect(p.engine.mode).toBe('focus');p.engine.tick(.1);expect(active.worked_seconds).toBe(300);expect(active.running_since).toBe('2026-11-29T12:00Z')
 p.update([paused]);expect(p.engine.mode).toBe('pause');expect(p.engine.target).toBe('drink');expect(paused.paid_minutes).toBe(5)
 p.update([session('completed')]);expect(p.engine.target).toBe('celebrate')
 p.engine.go('rest');p.update([session('completed')]);expect(p.engine.target).toBe('rest')
})
test('ni célébration historique au montage, ni récompense sur annulation',()=>{
 const p=new CompanionPresentation(()=>.5);p.update([session('completed')]);expect(p.engine.target).toBe('read')
 p.update([session('active')]);p.update([session('canceled')]);expect(p.engine.mode).toBe('idle');expect(p.engine.target).toBe('read')
})
