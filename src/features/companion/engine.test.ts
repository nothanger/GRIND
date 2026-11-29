import {test,expect} from 'vitest'
import {CompanionEngine} from './engine'
import type {Action} from './engine'
import {ANIMATIONS,ANIMATION_NAMES,animationFrame,clipDuration} from './animations'
import {isSafe,route,clearSegment,nearestSafe} from './geometry'
import type {World} from './geometry'
const seed=(start=42)=>{let n=start;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
const until=(e:CompanionEngine,state:string)=>{for(let i=0;i<3000;i++){if(e.state===state)return;e.tick(.1)}throw Error('state not reached: '+state)}
const world=():World=>({width:800,height:360,size:56,areas:[{left:0,top:0,right:800,bottom:360}],obstacles:[],room:null,destinations:{desk:{x:414,y:285},library:{x:165,y:285},water:{x:660,y:285},rest:{x:285,y:285},observe:{x:575,y:285}}})
test.each(ANIMATION_NAMES)('clip %s : métadonnées et cadence bornées',name=>{const a=ANIMATIONS[name];expect(a.frames).toBeGreaterThan(0);expect(a.anchor[0]).toBeGreaterThan(0);expect(a.anchor[1]).toBeLessThanOrEqual(a.height);expect(animationFrame(name,1e8)).toBeLessThan(a.frames);expect(animationFrame(name,1e8,true)).toBe(0);expect(clipDuration(name)).toBeGreaterThan(0)})
test('écriture originale : 16 images à 80 ms, aucune nouvelle trajectoire de plume',()=>{expect(ANIMATIONS.write.frames).toBe(16);expect(ANIMATIONS.write.frameMs).toBe(80);expect(animationFrame('write',.079)).toBe(0);expect(animationFrame('write',.08)).toBe(1);expect(ANIMATIONS.write.art).toBe('validated-original')})
test('cycle complet : lever, marche, livre, verre, assise et victoire',()=>{
 const e=new CompanionEngine(seed());e.setWorld(world());e.go('read');expect(e.state).toBe('stand_up');until(e,'walk');expect(e.facing).toBe(-1);until(e,'pick_up_book');until(e,'read');expect(e.x).toBe(165)
 e.go('drink');expect(e.state).toBe('put_down_book');until(e,'pick_up_cup');until(e,'drink');expect(e.x).toBe(660)
 e.go('rest');expect(e.state).toBe('put_down_cup');until(e,'sit_down');until(e,'rest');e.go('write');until(e,'write');expect(e.x).toBe(414)
 e.complete();until(e,'celebrate');for(let i=0;i<80;i++)e.tick(.1);expect(e.state).not.toBe('celebrate')
})
test('changement de contexte pendant une transition : pas de pose bloquée',()=>{const e=new CompanionEngine(seed());e.go('read');expect(e.state).toBe('stand_up');e.setMode('pause');until(e,'rest');expect(e.mode).toBe('pause');e.setMode('focus');until(e,'write');expect(e.mode).toBe('focus')})
test('déplacement indépendant de la cadence et pas bornés après longue interruption',()=>{const a=new CompanionEngine(seed()),b=new CompanionEngine(seed());a.go('read');b.go('read');until(a,'walk');until(b,'walk');const x=a.x;for(let i=0;i<30;i++){a.tick(1/60);b.tick(1/60,12)}expect(a.x).toBeCloseTo(b.x);expect(x-a.x).toBeCloseTo(35);const before=a.x;a.tick(100);expect(Math.abs(a.x-before)).toBeLessThanOrEqual(7.01);for(const dt of [NaN,Infinity,-1,0]){const p={...a.position};a.tick(dt);expect(a.position).toEqual(p)}})
test('mémoire courte, décisions variables et travail très majoritaire en focus',()=>{
 const e=new CompanionEngine(seed());e.setWorld(world());let work=0,total=0;const actions=new Set<string>()
 for(let i=0;i<72000;i++){e.tick(.1);total++;if(['write','read'].includes(e.state))work++;actions.add(e.target);if(i%100===0){expect(e.safe).toBe(true);expect(e.history.length).toBeLessThanOrEqual(3)}}
 expect(work/total).toBeGreaterThan(.90);expect(actions.size).toBeGreaterThan(2);expect(e.history.length).toBe(3)
})
test('mode calme : activités plus longues et marche plus lente',()=>{const a=new CompanionEngine(()=>.5),b=new CompanionEngine(()=>.5);b.calm=true;a.go('drink');b.go('drink');until(a,'walk');until(b,'walk');const x=a.x;a.tick(.1);b.tick(.1);expect(a.x-x).toBeGreaterThan(b.x-x)})
test('planification : contourner les contrôles avec toute l’enveloppe du personnage',()=>{
 const w=world();w.width=400;w.size=40;w.areas=[{left:0,top:0,right:400,bottom:360}];w.obstacles=[{left:180,top:120,right:220,bottom:270}]
 const a={x:60,y:200},b={x:340,y:200};expect(clearSegment(a,b,w)).toBe(false);const path=route(a,b,w);expect(path).not.toBeNull();let p=a;for(const n of path!){expect(clearSegment(p,n,w)).toBe(true);p=n}expect(p).toEqual(b)
})
test('zones disjointes : attendre sans traverser les informations ni se téléporter',()=>{
 const w=world();w.areas=[{left:300,top:0,right:500,bottom:360},{left:0,top:0,right:200,bottom:360}];const e=new CompanionEngine(seed());e.setWorld(w);const position={...e.position};e.go('read');for(let i=0;i<40;i++)e.tick(.1);expect(e.position).toEqual(position);expect(e.safe).toBe(true)
 expect(route({x:400,y:285},{x:100,y:285},w)).toBeNull()
})
test('rotation/reflow : réancrage uniquement dans une zone autorisée, monde vide caché',()=>{const e=new CompanionEngine(seed());const w=world();w.width=320;w.areas=[{left:0,top:0,right:320,bottom:360}];w.destinations.desk={x:160,y:285};expect(e.setWorld(w)).toBe(true);expect(isSafe(e.position,w)).toBe(true);w.areas=[];expect(nearestSafe(e.position,w)).toBeNull();e.setWorld(w);expect(e.safe).toBe(false)})
test.each(['idle','write','read','drink','stretch','rest','sleep','celebrate'] as Action[])('activité %s accessible et stable',action=>{const e=new CompanionEngine(seed());e.go(action);until(e,action);expect(e.safe).toBe(true)})
test('24 heures simulées : mémoire bornée, positions finies et activités accessibles',()=>{const e=new CompanionEngine(seed(731));e.setMode('pause');for(let i=0;i<864000;i++){e.tick(.1);if(i%1000===0){expect(e.safe).toBe(true);expect(Number.isFinite(e.x+e.y+e.remaining+e.stateAge)).toBe(true);expect(e.history.length).toBeLessThanOrEqual(3)}}})
