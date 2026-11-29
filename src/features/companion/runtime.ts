import type {CompanionEngine} from './engine'
import {drawGlobal,frameIndex} from './renderer'
import type {Atlases} from './renderer'
import {measureWorld} from './geometry'
import type {CompanionPreferences} from './settings'
export function loadAtlas(src:string,width:number,height:number):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const image=new Image();image.decoding='async';image.onload=()=>image.naturalWidth===width&&image.naturalHeight===height?resolve(image):reject(new Error('Dimensions de l’atlas incorrectes'));image.onerror=()=>reject(new Error('Atlas indisponible'));image.src=src})}
export type RuntimeStats={frames:number;paints:number;maxFrameMs:number;maxIntervalMs:number;paintMs:number;elapsedMs:number}
export function startCompanion(canvas:HTMLCanvasElement,engine:CompanionEngine,atlases:Atlases,initial:CompanionPreferences,immersive:boolean){
 let preferences=initial,inRoom=immersive,world=measureWorld(initial.size,immersive),raf:number|null=null,last:number|null=null,stopped=false,dirty=true,painted='',pageSuspended=false,geometryTimer:number|null=null,fade=0
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const stats:RuntimeStats={frames:0,paints:0,maxFrameMs:0,maxIntervalMs:0,paintMs:0,elapsedMs:0}
 Object.defineProperty(canvas,'companionMetrics',{get:()=>({...stats}),configurable:true})
 engine.calm=initial.calm;engine.setWorld(world)
 const still=()=>preferences.staticPose||reduced.matches
 function paint(){
  const key=`${engine.state}:${frameIndex(engine,still())}:${engine.x}:${engine.y}:${engine.facing}:${fade}`
  if(dirty||key!==painted){const t=performance.now();drawGlobal(canvas,engine,atlases,world,still(),still()?1:Math.min(1,fade/.2));stats.paintMs+=performance.now()-t;stats.paints++;painted=key;dirty=false}
 }
 function cancel(){if(raf!==null)cancelAnimationFrame(raf);raf=null;last=null;canvas.dataset.animating='false'}
 function loop(now:number){raf=null;if(stopped||pageSuspended||document.hidden||still()||!engine.safe){cancel();return}
  const start=performance.now(),raw=last===null?0:Math.max(0,(now-last)/1000),dt=Math.min(.1,raw);stats.maxIntervalMs=Math.max(stats.maxIntervalMs,raw*1000);last=now;fade=Math.min(.2,fade+dt);engine.tick(dt);paint();stats.frames++;stats.elapsedMs+=raw*1000;stats.maxFrameMs=Math.max(stats.maxFrameMs,performance.now()-start);raf=requestAnimationFrame(loop)
 }
 function resume(){if(stopped)return;canvas.dataset.reduced=String(reduced.matches);if(pageSuspended||document.hidden){cancel();return}paint();if(still()||!engine.safe){cancel();return}if(raf===null){last=null;raf=requestAnimationFrame(loop);canvas.dataset.animating='true'}}
 function resize(){if(stopped)return;world=measureWorld(preferences.size,inRoom);const dpr=Math.min(devicePixelRatio||1,2),w=Math.round(world.width*dpr),h=Math.round(world.height*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  if(engine.setWorld(world))fade=0;engine.calm=preferences.calm;dirty=true;resume()
 }
 const schedule=()=>{if(stopped)return;cancel();const ctx=canvas.getContext('2d');if(ctx){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.restore()}canvas.dataset.safe='false';dirty=true;fade=0;if(geometryTimer!==null)clearTimeout(geometryTimer);geometryTimer=window.setTimeout(()=>{geometryTimer=null;resize()},100)}
 const visibility=()=>{cancel();dirty=true;resize()}
 const pagehide=()=>{pageSuspended=true;cancel()};const pageshow=()=>{pageSuspended=false;visibility()}
 const observer=new ResizeObserver(schedule);const main=document.querySelector('main');if(main)observer.observe(main)
 const mutation=new MutationObserver(schedule);if(main)mutation.observe(main,{childList:true,subtree:true})
 reduced.addEventListener('change',visibility);document.addEventListener('visibilitychange',visibility);document.addEventListener('toggle',schedule,true);window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('pagehide',pagehide);window.addEventListener('pageshow',pageshow)
 window.visualViewport?.addEventListener('resize',schedule)
 resize()
 return {stats,refresh(){resize()},configure(next:CompanionPreferences,room:boolean){preferences=next;inRoom=room;cancel();resize()},stop(){document.dispatchEvent(new CustomEvent('grind:companion-pose',{detail:{pose:'idle',bookHeld:false,cupHeld:false}}));Reflect.deleteProperty(canvas,'companionMetrics');stopped=true;cancel();if(geometryTimer!==null)clearTimeout(geometryTimer);observer.disconnect();mutation.disconnect();reduced.removeEventListener('change',visibility);document.removeEventListener('visibilitychange',visibility);document.removeEventListener('toggle',schedule,true);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule);window.removeEventListener('pagehide',pagehide);window.removeEventListener('pageshow',pageshow);window.visualViewport?.removeEventListener('resize',schedule)}}
}
