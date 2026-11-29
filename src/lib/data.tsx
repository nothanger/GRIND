import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {supabase} from './supabase'
import {useAuth} from '../features/auth/Auth'
import type {ActionArgs,Snapshot} from './types'
type Data={snapshot:Snapshot|null;busy:boolean;error:string;notice:string;online:boolean;serverNow:()=>number;refresh:()=>Promise<void>;act:<K extends keyof ActionArgs>(kind:K,args:ActionArgs[K])=>Promise<boolean>}
const Context=createContext<Data|null>(null)
export function useData(){const c=useContext(Context);if(!c)throw Error('Données indisponibles');return c}
export function DataProvider({children}:{children:ReactNode}){
 const {session}=useAuth();const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[online,setOnline]=useState(navigator.onLine)
 const lock=useRef(false),clock=useRef({server:Date.now(),local:performance.now()}),requests=useRef(new Map<string,string>()),generation=useRef(0)
 const accept=useCallback((s:Snapshot)=>{clock.current={server:Date.parse(s.server_now),local:performance.now()};setSnapshot(s)},[])
 const serverNow=useCallback(()=>clock.current.server+performance.now()-clock.current.local,[])
 const refresh=useCallback(async()=>{if(!supabase||!session)return;const gen=generation.current;const {data,error}=await supabase.rpc('grind_init');if(gen!==generation.current)return;if(error||!data?.profile)throw Error('Synchronisation impossible. Réessaie.');setError('');accept(data as Snapshot)},[session,accept])
 useEffect(()=>{generation.current++;requests.current.clear();if(session){try{requests.current=new Map(JSON.parse(sessionStorage.getItem('grind-pending-'+session.user.id)??'[]') as [string,string][])}catch{requests.current.clear()}}setSnapshot(null);setError('');if(!session||!supabase)return;let live=true;setBusy(true);supabase.rpc('grind_init').then(({data,error})=>{if(!live)return;if(error)setError('Initialisation impossible. Vérifie la migration et la connexion.');else accept(data as Snapshot);setBusy(false)});return()=>{live=false}},[session,accept])
 useEffect(()=>{const on=()=>{setOnline(true);void refresh().catch(e=>setError((e as Error).message))},off=()=>setOnline(false),visible=()=>{if(document.visibilityState==='visible'&&navigator.onLine)void refresh().catch(e=>setError((e as Error).message))};window.addEventListener('online',on);window.addEventListener('offline',off);document.addEventListener('visibilitychange',visible);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);document.removeEventListener('visibilitychange',visible)}},[refresh])
 async function act<K extends keyof ActionArgs>(kind:K,args:ActionArgs[K]){
  if(lock.current||!supabase)return false;if(!navigator.onLine){setError('Hors ligne : aucune action envoyée. Reconnecte-toi pour continuer.');return false}
  const persist=()=>{if(session)sessionStorage.setItem('grind-pending-'+session.user.id,JSON.stringify([...requests.current]))}
  lock.current=true;setBusy(true);setError('');setNotice('');const gen=generation.current,key=JSON.stringify([kind,args]);let request=requests.current.get(key);if(!request){request=crypto.randomUUID();requests.current.set(key,request)}
  try{persist();const {data,error}=await supabase.rpc('grind_'+kind,{request_id:request,...args});if(gen!==generation.current)return false;if(error){if(error.code&&error.code!=='')requests.current.delete(key);persist();throw Error(error.code==='P0001'?error.message:'Action refusée par le serveur. Vérifie les champs et réessaie.')}if(!data)throw Error('Réponse serveur manquante. Réessaie la même action.');requests.current.delete(key);persist();const confirmed=data as Snapshot&{deltas?:{amount:number}};accept(confirmed);setNotice(confirmed.deltas?.amount?`Action confirmée : ${confirmed.deltas.amount>0?'+':''}${confirmed.deltas.amount} G.`:'Action confirmée.');try{await refresh()}catch{setError('Action confirmée. Resynchronisation impossible, réessaie avant la prochaine action.')}return true}catch(e){if(gen===generation.current)setError((e as Error).message);return false}finally{lock.current=false;if(gen===generation.current)setBusy(false)}
 }
 return <Context.Provider value={{snapshot,busy,error,notice,online,serverNow,refresh,act}}>{children}</Context.Provider>
}
