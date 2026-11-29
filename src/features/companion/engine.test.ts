import {test,expect} from 'vitest'
import {CompanionEngine,STATIONS} from './engine'
import {frameIndex} from './renderer'
const settle=(e:CompanionEngine)=>{for(let i=0;i<200;i++){e.tick(.1);if(e.state!=='walk')return}throw Error('stuck')}

test('kit original : transitions, destinations, victoire et dt plafonné',()=>{
 const e=new CompanionEngine(()=>.5)
 expect(e.state).toBe('write');e.go('read');expect(e.state).toBe('walk');expect(e.facing).toBe(-1);settle(e)
 expect(e.state).toBe('read');expect(e.x).toBe(STATIONS.read);e.setMode('pause');settle(e)
 expect(e.state).toBe('drink');expect(e.x).toBe(STATIONS.drink);e.complete();settle(e);expect(e.state).toBe('celebrate')
 for(let i=0;i<40;i++)e.tick(.1);expect(e.state).not.toBe('celebrate');e.setMode('focus');settle(e);expect(e.state).toBe('write')
 const x=e.x;e.tick(NaN);expect(e.x).toBe(x);e.go('drink');e.tick(100);expect(Math.abs(e.x-x)).toBeLessThanOrEqual(7.01)
 e.go('rest');settle(e);expect(e.state).toBe('rest')
})
test('cadence écriture 80 ms et locomotion indépendantes des décisions accélérées',()=>{
 const a=new CompanionEngine(()=>.5),b=new CompanionEngine(()=>.5)
 a.stateAge=.079;expect(frameIndex(a,false)).toBe(0);a.stateAge=.08;expect(frameIndex(a,false)).toBe(1);expect(frameIndex(a,true)).toBe(0)
 a.go('read');b.go('read');for(let i=0;i<30;i++){a.tick(1/60);b.tick(1/60,12)}expect(a.x).toBeCloseTo(b.x);expect(a.x).toBeCloseTo(STATIONS.write-35)
 for(const dt of [NaN,Infinity,0,-1]){const x=a.x;a.tick(dt);expect(a.x).toBe(x)}
})
test('décisions pondérées conservées et pas de dérive hors atelier',()=>{
 for(const random of [()=>0,()=>.5,()=>.999]){
  const e=new CompanionEngine(random)
  for(let i=0;i<8000;i++){e.tick(.1,12);expect(e.x).toBeGreaterThanOrEqual(165);expect(e.x).toBeLessThanOrEqual(660)}
 }
})
