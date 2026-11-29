import {createContext,useContext,useEffect,useState} from 'react'
import type {ReactNode} from 'react'
export type CompanionPreferences={enabled:boolean;size:56|72|88;calm:boolean;staticPose:boolean;immersive:boolean}
export const DEFAULT_PREFERENCES:CompanionPreferences={enabled:true,size:72,calm:false,staticPose:false,immersive:false}
const KEY='grind:companion:prefs:v1'
export function parsePreferences(value:unknown):CompanionPreferences{
 const v=typeof value==='object'&&value!==null?value as Record<string,unknown>:{}
 return {enabled:typeof v.enabled==='boolean'?v.enabled:true,size:v.size===56||v.size===88?v.size:72,calm:typeof v.calm==='boolean'?v.calm:false,staticPose:typeof v.staticPose==='boolean'?v.staticPose:false,immersive:typeof v.immersive==='boolean'?v.immersive:false}
}
function stored(){try{return parsePreferences(JSON.parse(localStorage.getItem(KEY)??'null'))}catch{return {...DEFAULT_PREFERENCES}}}
const Context=createContext<{preferences:CompanionPreferences;update:(patch:Partial<CompanionPreferences>)=>void}|null>(null)
export function CompanionProvider({children}:{children:ReactNode}){
 const [preferences,setPreferences]=useState(stored)
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(preferences))}catch{/* Cosmetic preferences remain usable without storage. */}},[preferences])
 return <Context.Provider value={{preferences,update:patch=>setPreferences(old=>parsePreferences({...old,...patch}))}}>{children}</Context.Provider>
}
export function useCompanion(){const value=useContext(Context);if(!value)throw Error('CompanionProvider absent');return value}
export function CompanionControls(){
 const {preferences:p,update}=useCompanion()
 return <details className="companion-controls" data-companion-controls><summary>Compagnon</summary><div className="companion-settings stack"><h2>Ton compagnon</h2><label className="checkbox"><input type="checkbox" checked={p.enabled} onChange={e=>update({enabled:e.target.checked})}/>Afficher le compagnon</label><label>Taille du compagnon<select value={p.size} onChange={e=>update({size:Number(e.target.value) as CompanionPreferences['size']})}><option value={56}>Petite</option><option value={72}>Normale</option><option value={88}>Grande</option></select></label><label className="checkbox"><input type="checkbox" checked={p.calm} onChange={e=>update({calm:e.target.checked})}/>Mode calme · moins de déplacements</label><label className="checkbox"><input type="checkbox" checked={p.staticPose} onChange={e=>update({staticPose:e.target.checked})}/>Image fixe</label><small>Le réglage de mouvement réduit de ton appareil est toujours respecté. Le minuteur continue indépendamment.</small></div></details>
}
