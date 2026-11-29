import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {useAuth} from '../auth/Auth'
import {useData} from '../../lib/data'
import {supabase} from '../../lib/supabase'
import {NARRATIVE_ENABLED} from './types'
import type {StoryAction,StorySnapshot} from './types'
type StoryData={data:StorySnapshot|null;busy:boolean;error:string;online:boolean;refresh:()=>Promise<void>;act:(action:StoryAction,payload:Record<string,unknown>)=>Promise<boolean>}
const Context=createContext<StoryData|null>(null)
export function useStory(){const v=useContext(Context);if(!v)throw Error('Présentation indisponible');return v}
// Saves are server-owned. No narrative content is stored in localStorage, caches or a worker.
export function StoryProvider({children}:{children:ReactNode}){
 const {session}=useAuth(),{snapshot,online}=useData(),[data,setData]=useState<StorySnapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const generation=useRef(0),sequence=useRef(0),lock=useRef(false),pending=useRef(new Map<string,string>()),alive=useRef(false)
 const key='grind-story-pending-'+session?.user.id
 useEffect(()=>{alive.current=true;const gen=++generation.current;setData(null);try{pending.current=new Map(JSON.parse(sessionStorage.getItem(key)??'[]'))}catch{pending.current.clear()}return()=>{alive.current=false;generation.current=gen+1}},[key])
 const refresh=useCallback(async(force=false)=>{
  if(!NARRATIVE_ENABLED||!supabase||!session||!online||lock.current&&!force)return
  const gen=generation.current,seq=++sequence.current
  try{
  const {data:next,error:failure}=await supabase.rpc('grind_story_snapshot')
  if(!alive.current||gen!==generation.current||seq!==sequence.current)return
  if(failure){setError('Le contenu facultatif est indisponible. Tes données scolaires restent accessibles.');return}
  setData(next as StorySnapshot);setError('')
  }catch{if(alive.current&&gen===generation.current&&seq===sequence.current)setError('Synchronisation facultative impossible. Réessaie après reconnexion.')}
 },[session,online])
 useEffect(()=>{if(snapshot)void refresh()},[snapshot,refresh])
 useEffect(()=>{if(data?.selected_event)window.dispatchEvent(new CustomEvent('grind-story-focus',{detail:{eventId:data.selected_event}}))},[data?.selected_event])
 useEffect(()=>{const visible=()=>{if(document.visibilityState==='visible')void refresh()};document.addEventListener('visibilitychange',visible);return()=>document.removeEventListener('visibilitychange',visible)},[refresh])
 async function act(action:StoryAction,payload:Record<string,unknown>){
  if(!NARRATIVE_ENABLED||!supabase||!online||lock.current)return false
  lock.current=true;sequence.current++;setBusy(true);setError('');const gen=generation.current,identity=JSON.stringify([action,payload])
  let request=pending.current.get(identity);if(!request){request=crypto.randomUUID();pending.current.set(identity,request)}
  const persist=()=>{try{sessionStorage.setItem(key,JSON.stringify([...pending.current]))}catch{/* Retry remains stable within this tab. */}}
  persist()
  try{
   const {data:next,error:failure}=await supabase.rpc('grind_story_action',{request_id:request,action,payload})
   if(!alive.current||gen!==generation.current)return false
   if(failure){if(failure.code){pending.current.delete(identity);persist()}setError(failure.code==='P0001'?failure.message:'Action non confirmée. Réessaie pour vérifier son résultat.');return false}
   if(!next){setError('Réponse manquante. Réessaie la même action.');return false}
   pending.current.delete(identity);persist();setData(next as StorySnapshot);await refresh(true);return true
  }catch{if(alive.current&&gen===generation.current)setError('Connexion interrompue. Réessaie la même action.');return false}
  finally{lock.current=false;if(alive.current&&gen===generation.current)setBusy(false)}
 }
 return <Context.Provider value={{data,busy,error,online,refresh,act}}>{children}</Context.Provider>
}
