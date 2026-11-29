import {lazy,Suspense} from 'react'
import {PwaUpdate} from './components/layout/PwaUpdate'
import {BrowserRouter,Navigate,Route,Routes} from 'react-router-dom'
import {AuthProvider,Login,useAuth} from './features/auth/Auth'
import {DataProvider} from './lib/data'
import {Shell} from './components/layout/Shell'
import {Home} from './features/profile/Home'
import {FocusPage} from './features/focus/Focus'
import {GradesPage} from './features/grades/Grades'
import {ShopPage} from './features/shop/Shop'
import {ProfilePage} from './features/profile/Profile'
const StoryPage=lazy(()=>import('./features/narrative/StoryPage').then(m=>({default:m.StoryPage})))
function Protected(){const {session,loading}=useAuth();if(loading)return <main role="status">Vérification de la session…</main>;return session?<DataProvider key={session.user.id}><Shell/></DataProvider>:<Navigate to="/login" replace/>}
function LoginRoute(){const {session,loading}=useAuth();return loading?<p role="status">Chargement…</p>:session?<Navigate to="/" replace/>:<Login/>}
export function App(){return <BrowserRouter><PwaUpdate/><AuthProvider><Routes><Route path="/login" element={<LoginRoute/>}/><Route element={<Protected/>}><Route index element={<Home/>}/><Route path="/focus" element={<FocusPage/>}/><Route path="/grades" element={<GradesPage/>}/><Route path="/shop" element={<ShopPage/>}/><Route path="/profile" element={<ProfilePage/>}/><Route path="/story" element={<Suspense fallback={<p role="status">Chargement…</p>}><StoryPage/></Suspense>}/><Route path="*" element={<Navigate to="/" replace/>}/></Route></Routes></AuthProvider></BrowserRouter>}
