import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {useLocation} from 'react-router-dom'
import {useData} from '../../lib/data'
import {CompanionPresentation} from './presentation'
import {loadAtlas,startCompanion} from './runtime'
import {useCompanion} from './settings'
import './companion.css'
export function LivingCompanion(){
 const {snapshot}=useData(),{pathname}=useLocation(),{preferences}=useCompanion()
 const [presentation]=useState(()=>new CompanionPresentation()),[error,setError]=useState(false)
 const canvas=useRef<HTMLCanvasElement>(null),runtime=useRef<ReturnType<typeof startCompanion>|null>(null)
 const latest=useRef({preferences,room:pathname==='/focus'&&preferences.immersive});latest.current={preferences,room:pathname==='/focus'&&preferences.immersive}
 useEffect(()=>{
  if(!preferences.enabled)return;let live=true;const element=canvas.current;if(!element)return
  setError(false)
  Promise.all([loadAtlas('/companion/write.png',1260,1244),loadAtlas('/companion/activities-a.png',768,896),loadAtlas('/companion/activities-b.png',768,896)]).then(([write,a,b])=>{if(!live)return;runtime.current=startCompanion(element,presentation.engine,{write,a,b},latest.current.preferences,latest.current.room);element.dataset.ready='true'}).catch(()=>{if(live)setError(true)})
  return()=>{live=false;runtime.current?.stop();runtime.current=null}
 },[presentation,preferences.enabled])
 useEffect(()=>{presentation.update(snapshot?.sessions??[]);runtime.current?.refresh()},[presentation,snapshot?.sessions])
 useEffect(()=>{const observe=()=>{if(presentation.engine.mode!=='focus'){presentation.engine.go('observe');runtime.current?.refresh()}};window.addEventListener('grind-story-focus',observe);return()=>window.removeEventListener('grind-story-focus',observe)},[presentation])
 useEffect(()=>{runtime.current?.configure(preferences,pathname==='/focus'&&preferences.immersive)},[preferences,pathname])
 if(!preferences.enabled)return null
 return <><canvas className="companion-overlay" ref={canvas} width={1} height={1} aria-hidden="true" data-testid="living-companion"/>{error&&document.querySelector('[data-companion-header]')&&createPortal(<img className="companion-fallback" src="/companion/static.png" alt="" aria-hidden="true"/>,document.querySelector('[data-companion-header]')!)}</>
}
