import {useEffect,useState,createContext,useContext} from 'react'
import type {Session} from '@supabase/supabase-js'
import type {ReactNode,FormEvent} from 'react'
import {supabase} from '../../lib/supabase'
const AuthContext=createContext<{session:Session|null;loading:boolean}>({session:null,loading:true})
export const useAuth=()=>useContext(AuthContext)
export function AuthProvider({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true)
 useEffect(()=>{if(!supabase){setLoading(false);return}let live=true;supabase.auth.getSession().then(({data})=>{if(live){setSession(data.session);setLoading(false)}});const {data}=supabase.auth.onAuthStateChange((_event,s)=>{setSession(s);setLoading(false)});return()=>{live=false;data.subscription.unsubscribe()}},[])
 return <AuthContext.Provider value={{session,loading}}>{children}</AuthContext.Provider>
}
export function Login(){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy||!supabase)return;setBusy(true);setError('');const f=new FormData(e.currentTarget);try{const {error}=await supabase.auth.signInWithPassword({email:String(f.get('email')).trim(),password:String(f.get('password'))});if(error)setError('Connexion impossible. Vérifie tes identifiants ou réessaie.')}catch{setError('Connexion impossible. Réessaie lorsque le réseau est disponible.')}finally{setBusy(false)}}
 return <main className="login stack"><p className="eyebrow">GRIND / SAISON I</p><img src="/avatar.svg" alt="Aventurier pixel" width="128" height="112"/><h1>Ton aventure commence ici.</h1><p>Un effort à la fois.</p>{!supabase&&<p role="alert">Configuration locale requise : renseigne les deux variables publiques de .env.local.</p>}<form className="card stack" onSubmit={submit}><label>Adresse email<input name="email" type="email" autoComplete="username" required/></label><label>Mot de passe<input name="password" type="password" autoComplete="current-password" required/></label>{error&&<p role="alert">{error}</p>}<button disabled={busy||!supabase}>{busy?'Connexion…':'Se connecter'}</button><small>Compte personnel créé par ton administrateur. Aucune inscription publique.</small></form></main>
}
