import {useEffect,useRef,useState} from 'react'
import {useLocation} from 'react-router-dom'
import {useData} from '../../lib/data'
import {CompanionPresentation} from './presentation'
import {loadAtlas,startCompanion} from './runtime'
import './companion.css'

export function LivingCompanion(){
 const {snapshot}=useData(),{pathname}=useLocation()
 const [presentation]=useState(()=>new CompanionPresentation())
 const [error,setError]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null)
 const runtime=useRef<ReturnType<typeof startCompanion>|null>(null)
 useEffect(()=>{
  let live=true
  if(!canvas.current)return
  const element=canvas.current
  Promise.all([loadAtlas('/companion/write.png',1260,1244),loadAtlas('/companion/mobile-prototype.png',640,352)]).then(([write,mobile])=>{
   if(!live)return
   runtime.current=startCompanion(element,presentation.engine,{write,mobile})
   element.dataset.ready='true'
  }).catch(()=>{if(live)setError(true)})
  return()=>{live=false;runtime.current?.stop();runtime.current=null}
 },[presentation])
 useEffect(()=>{presentation.update(snapshot?.sessions??[]);runtime.current?.refresh()},[presentation,snapshot?.sessions])
 useEffect(()=>{runtime.current?.refresh()},[pathname])
 return <figure className="living-companion" aria-label="Atelier du compagnon"><div className="companion-stage"><canvas ref={canvas} width={800} height={360} aria-hidden="true" data-testid="living-companion"/></div><figcaption>{error?'Compagnon indisponible. Les quêtes restent utilisables.':'Compagnon · prototype technique — poses mobiles provisoires'}</figcaption></figure>
}
