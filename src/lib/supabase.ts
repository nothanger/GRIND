import {createClient} from '@supabase/supabase-js'
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined
function publicKey(value:string){
 if(value.startsWith('sb_publishable_'))return !value.includes('REPLACE_ME')
 // Legacy JWTs are accepted only for anon; privileged keys never initialize a client.
 try{return JSON.parse(atob(value.split('.')[1])).role==='anon'}catch{return false}
}
export const supabase=url&&key&&/^https?:\/\//.test(url)&&publicKey(key)?createClient(url,key):null
