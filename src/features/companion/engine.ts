import {ANIMATIONS,clipDuration} from './animations'
import type {AnimationName} from './animations'
import {isSafe,nearestSafe,route} from './geometry'
import type {Destination,Point,World} from './geometry'
export type Mode='focus'|'pause'|'idle'
export type Action='idle'|'write'|'read'|'drink'|'stretch'|'rest'|'sleep'|'celebrate'|'observe'
export type State=AnimationName
export const STATIONS={write:414,read:165,drink:660,rest:285,celebrate:414,observe:575,idle:575,stretch:575,sleep:285} as const
const HOLD:Record<Action,readonly [number,number]>={idle:[10,25],write:[120,240],read:[60,120],drink:[4,7],stretch:[2,3],rest:[25,55],sleep:[35,70],celebrate:[1.2,1.8],observe:[12,24]}
const WEIGHTS:Record<Mode,readonly (readonly [Action,number])[]>={focus:[['write',88],['read',9],['drink',1],['stretch',1],['idle',1],['observe',.5]],pause:[['rest',42],['sleep',15],['stretch',18],['drink',15],['read',6],['idle',4],['observe',6]],idle:[['read',25],['write',24],['rest',20],['stretch',10],['drink',9],['idle',8],['sleep',4],['observe',12]]}
const destination:Record<Action,Destination>={write:'desk',read:'library',drink:'water',rest:'rest',sleep:'rest',idle:'observe',stretch:'observe',celebrate:'desk',observe:'observe'}
const arrival:Record<Action,AnimationName[]>={write:['sit_down','write'],read:['pick_up_book','read'],drink:['pick_up_cup','drink'],rest:['sit_down','rest'],sleep:['sit_down','sleep'],idle:['idle'],stretch:['stretch'],celebrate:['celebrate'],observe:['observe']}
const virtualWorld=():World=>({width:800,height:360,size:72,areas:[{left:0,top:0,right:800,bottom:360}],obstacles:[],room:null,destinations:{desk:{x:414,y:285},library:{x:165,y:285},water:{x:660,y:285},rest:{x:285,y:285},observe:{x:575,y:285}}})
export class CompanionEngine{
 position:Point={x:414,y:285};state:State='write';target:Action='write';mode:Mode='focus';facing:1|-1=1;stateAge=0;remaining=120;speed=70;calm=false
 readonly recent:Action[]=[]
 private world:World=virtualWorld();private path:Point[]=[];private queue:AnimationName[]=[];private pending:Action|null=null;private travel:Action|null=null;private cooldown=false;private elapsed=0;private lastUsed=new Map<Action,number>();private random:()=>number
 constructor(random:()=>number=Math.random){this.random=random}
 get x(){return this.position.x}
 get y(){return this.position.y}
 setWorld(world:World){this.world=world;const moved=!isSafe(this.position,world),safe=nearestSafe(moved?world.destinations[destination[this.target]]:this.position,world);if(!safe){this.path=[];return false}if(moved){this.position=safe;this.path=[]}if(this.state==='walk')this.beginTravel(this.target);return moved}
 get safe(){return isSafe(this.position,this.world)}
 get history(){return [...this.recent]}
 go(action:Action){
  this.pending=null;this.cooldown=false;this.target=action
  if(!ANIMATIONS[this.state].loop&&this.state!=='celebrate'){this.pending=action;return}
  if(this.state==='walk'){this.beginTravel(action);return}
  const depart:AnimationName[]=this.state==='read'?['put_down_book']:this.state==='drink'?['put_down_cup']:['write','rest','sleep'].includes(this.state)?['stand_up']:[]
  this.queue=depart;this.travel=action;if(this.queue.length)this.advance();else this.beginTravel(action)
 }
 private beginTravel(action:Action){
  this.travel=null;this.target=action;const point=this.world.destinations[destination[action]],path=route(this.position,point,this.world)
  if(!path){this.path=[];this.queue=[];this.enter('idle');this.remaining=4;this.cooldown=true;return}
  this.path=path
  if(Math.hypot(point.x-this.x,point.y-this.y)<.5){this.path=[];this.arrive();return}
  this.queue=[];if(point.x!==this.x)this.facing=point.x>this.x?1:-1;this.enter('walk')
 }
 private arrive(){this.queue=[...arrival[this.target]];this.advance()}
 private enter(state:AnimationName){this.state=state;this.stateAge=0;if(ANIMATIONS[state].loop){const range=HOLD[state as Action]??[5,10];this.remaining=(range[0]+(range[1]-range[0])*this.random())*(this.calm?1.8:1)}else this.remaining=clipDuration(state)}
 private advance(){const next=this.queue.shift();if(next){this.enter(next);return}if(this.pending){const p=this.pending;this.pending=null;this.go(p);return}if(this.travel){const p=this.travel;this.beginTravel(p)}}
 setMode(mode:Mode){if(this.mode===mode)return;this.mode=mode;this.go(mode==='focus'?'write':mode==='pause'?'rest':'idle')}
 complete(){this.go('celebrate')}
 next(){
  const options=WEIGHTS[this.mode].map(([action,weight])=>{const since=this.elapsed-(this.lastUsed.get(action)??-Infinity),recent=this.recent.includes(action);return [action,weight*(recent?(action==='write'&&this.mode==='focus'?.7:.18):1)*(since<20?.05:1)*(this.calm&&['rest','write','read','idle'].includes(action)?2:1)] as const})
  const sum=options.reduce((n,[,w])=>n+w,0);let r=this.random()*sum
  for(const [a,w] of options){r-=w;if(r<0){this.go(a);return}}this.go(options[options.length-1][0])
 }
 tick(dt:number,demoSpeed=1){
  if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.1);this.elapsed+=dt;this.stateAge+=dt
  if(this.state==='walk'){
   let distance=this.speed*(this.calm?.75:1)*dt
   while(this.path.length&&distance>0){const p=this.path[0],dx=p.x-this.x,dy=p.y-this.y,d=Math.hypot(dx,dy);if(dx)this.facing=dx>0?1:-1
    const reached=d<=distance,n=reached?p:{x:this.x+dx/d*distance,y:this.y+dy/d*distance};if(!isSafe(n,this.world)){this.path=[];this.enter('idle');this.remaining=4;return}this.position={...n};if(reached){distance-=d;this.path.shift()}else distance=0
   }
   if(!this.path.length)this.arrive();return
  }
  this.remaining-=dt*Math.max(1,Math.min(12,demoSpeed))
  if(this.remaining>0)return
  if(this.pending){const p=this.pending;const settled:Partial<Record<State,Action>>={sit_down:'rest',stand_up:'idle',pick_up_book:'read',put_down_book:'idle',pick_up_cup:'drink',put_down_cup:'idle'};this.pending=null;this.queue=[];this.travel=null;this.enter(settled[this.state]??'idle');this.go(p);return}
  if(this.queue.length||this.travel){this.advance();return}
  if(!this.cooldown){const a=this.state as Action;if(a in HOLD){this.recent.push(a);if(this.recent.length>3)this.recent.shift();this.lastUsed.set(a,this.elapsed)}this.enter('idle');this.remaining=2+this.random()*4;this.cooldown=true;return}
  this.cooldown=false;this.next()
 }
}
