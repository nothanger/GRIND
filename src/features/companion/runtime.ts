import type {CompanionEngine} from './engine'
import {background,drawFrame,frameIndex,WORLD} from './renderer'
import type {Atlases} from './renderer'

export function loadAtlas(src:string,width:number,height:number):Promise<HTMLImageElement>{
 return new Promise((resolve,reject)=>{
  const image=new Image();image.decoding='async'
  image.onload=()=>image.naturalWidth===width&&image.naturalHeight===height?resolve(image):reject(new Error('Dimensions de l’atlas incorrectes'))
  image.onerror=()=>reject(new Error('Atlas du compagnon indisponible'))
  image.src=src
 })
}
export function startCompanion(canvas:HTMLCanvasElement,engine:CompanionEngine,atlases:Atlases){
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
 const scenes=[background(false),background(true)] as const
 let raf:number|null=null,last:number|null=null,stopped=false,dirty=true,painted='',inViewport=true,pageSuspended=false
 function paint(){
  const key=`${engine.state}:${frameIndex(engine,reduced.matches)}:${engine.x}:${engine.facing}`
  if(dirty||key!==painted){drawFrame(canvas,engine,atlases,scenes,reduced.matches);painted=key;dirty=false}
 }
 function cancel(){if(raf!==null)cancelAnimationFrame(raf);raf=null;last=null;canvas.dataset.animating='false'}
 function loop(now:number){
  raf=null
  if(stopped||pageSuspended||document.hidden||reduced.matches||!inViewport){cancel();return}
  if(last!==null)engine.tick((now-last)/1000)
  last=now;paint();raf=requestAnimationFrame(loop)
 }
 function resume(){
  if(stopped)return
  canvas.dataset.reduced=String(reduced.matches)
  if(pageSuspended||document.hidden||!inViewport){cancel();return}
  paint()
  if(reduced.matches){cancel();return}
  if(raf===null){last=null;raf=requestAnimationFrame(loop);canvas.dataset.animating='true'}
 }
 function resize(){
  const width=Math.min(canvas.getBoundingClientRect().width,800)
  if(width<=0)return
  const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(width*dpr),h=Math.round(width*WORLD.height/WORLD.width*dpr)
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;dirty=true}
  resume()
 }
 function visibility(){cancel();dirty=true;resume()}
 function motion(){cancel();dirty=true;resume()}
 const observer=new ResizeObserver(resize);observer.observe(canvas)
 const intersection=new IntersectionObserver(entries=>{inViewport=entries[0]?.isIntersecting??true;if(!inViewport)cancel();else resume()});intersection.observe(canvas)
 reduced.addEventListener('change',motion);document.addEventListener('visibilitychange',visibility)
 const pageshow=()=>{pageSuspended=false;visibility()}
 window.addEventListener('resize',resize);window.addEventListener('pageshow',pageshow)
 const pagehide=()=>{pageSuspended=true;cancel()};window.addEventListener('pagehide',pagehide)
 resize()
 return {
  refresh(){dirty=true;resize()},
  stop(){stopped=true;cancel();observer.disconnect();intersection.disconnect();reduced.removeEventListener('change',motion);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('resize',resize);window.removeEventListener('pageshow',pageshow);window.removeEventListener('pagehide',pagehide)},
 }
}
