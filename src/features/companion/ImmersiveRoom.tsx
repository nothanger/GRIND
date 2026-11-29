import {useEffect,useRef} from 'react'
import {background} from './renderer'
export function ImmersiveRoom(){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{const canvas=ref.current;if(!canvas)return;const images=[background(false),background(true),background(true,{bookMissing:true,cupMissing:false}),background(true,{bookMissing:false,cupMissing:true})],ctx=canvas.getContext('2d');if(!ctx)return
  const actor=document.querySelector('[data-testid="living-companion"]');let scene=actor?.getAttribute('data-state')==='write'?0:actor?.getAttribute('data-book-held')==='true'?2:actor?.getAttribute('data-cup-held')==='true'?3:1
  const resize=()=>{const {width,height}=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.imageSmoothingEnabled=false;ctx.drawImage(images[scene],0,0,canvas.width,canvas.height)}
  const pose=(event:Event)=>{const data=(event as CustomEvent<{pose:string;bookHeld:boolean;cupHeld:boolean}>).detail;scene=data.pose==='write'?0:data.bookHeld?2:data.cupHeld?3:1;resize()}
  document.addEventListener('grind:companion-pose',pose)
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();return()=>{observer.disconnect();document.removeEventListener('grind:companion-pose',pose)}
 },[])
 return <div className="immersive-room" data-companion-room role="img" aria-label="Atelier fantasy : bibliothèque, bureau, eau et coin repos"><canvas ref={ref} width={800} height={360} aria-hidden="true"/><span className="room-light" aria-hidden="true"/></div>
}
