export type Mode = 'focus' | 'pause' | 'idle';
export type Action = 'write' | 'read' | 'drink' | 'rest' | 'celebrate';
export type State = Action | 'walk';
export const STATIONS = {write: 414, read: 165, drink: 660, rest: 285, celebrate: 414} as const;
const HOLD: Record<Action,[number,number]> = {write:[65,150], read:[30,70], drink:[4,8], rest:[12,25], celebrate:[3,3]};
const WEIGHTS: Record<Mode, [Action,number][]> = {focus:[['write',65],['read',25],['drink',6],['rest',4]],pause:[['read',20],['drink',40],['rest',40]],idle:[['write',25],['read',35],['drink',15],['rest',25]]};
export class CompanionEngine {
  x = STATIONS.write as number; state:State='write'; target:Action='write'; mode:Mode='focus'; facing:1|-1=1; stateAge=0; remaining=90; speed=70;
  private random:()=>number; constructor(random:()=>number=Math.random){this.random=random;}
  go(action:Action){ this.target=action; this.stateAge=0; if(Math.abs(this.x-STATIONS[action])<.01){this.enter(action);return;} this.state='walk';this.facing=STATIONS[action]>this.x?1:-1; }
  private enter(action:Action){this.state=action;this.stateAge=0; const [lo,hi]=HOLD[action];this.remaining=lo+(hi-lo)*this.random();}
  setMode(mode:Mode){if(this.mode===mode)return;this.mode=mode;this.go(mode==='focus'?'write':mode==='pause'?'drink':'read');}
  complete(){this.go('celebrate');}
  next(){const options=WEIGHTS[this.mode].filter(([a])=>a!==this.state);const sum=options.reduce((n,[,w])=>n+w,0);let r=this.random()*sum;for(const [a,w] of options){r-=w;if(r<0){this.go(a);return;}}this.go(options[options.length-1][0]);}
  tick(dt:number, demoSpeed=1){if(!Number.isFinite(dt)||dt<=0)return; dt=Math.min(dt,.1);this.stateAge+=dt; if(this.state==='walk'){const dx=STATIONS[this.target]-this.x;const step=this.speed*dt; if(Math.abs(dx)<=step){this.x=STATIONS[this.target];this.enter(this.target);}else this.x+=Math.sign(dx)*step;return;} this.remaining-=dt*demoSpeed;if(this.remaining<=0)this.next();}
}
