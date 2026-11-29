import {CompanionEngine} from './engine'
import type {Focus} from '../../lib/types'
// Read-only projection. No RPC, economy or real-clock access is available here.
export class CompanionPresentation {
 readonly engine:CompanionEngine
 private previousOpen:string|null=null
 constructor(random:()=>number=Math.random){this.engine=new CompanionEngine(random)}
 update(sessions:readonly Focus[]){
  const open=sessions.find(s=>s.state==='active'||s.state==='paused')
  const completed=this.previousOpen!==null&&!open&&sessions.some(s=>s.id===this.previousOpen&&s.state==='completed')
  this.engine.setMode(open?.state==='active'?'focus':open?.state==='paused'?'pause':'idle')
  if(completed)this.engine.complete()
  this.previousOpen=open?.id??null
 }
}
