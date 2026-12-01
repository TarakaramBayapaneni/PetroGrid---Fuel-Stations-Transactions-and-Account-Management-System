import {useCallback,useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ClipboardList,ClipboardCheck,LayoutDashboard,UsersRound,Layers,Truck,Wallet,Settings,Menu,X,LogOut,House,ChevronRight,Radio,CheckCircle2,CircleAlert} from 'lucide-react';
import {allowed,destinations,empty,type Staff,type Data} from './domain';
import {Brand,Heading,Home} from './ui';
import Daily from './Daily';
import Attendance from './Attendance';
import Dsm from './Dsm';
import {Ledger,Roster,Shifts,Station} from './Operations';
import './style.css';
const demo=import.meta.env.DEV||import.meta.env.MODE==='demo';
const demoHelp=demo?<p>Use superadmin@petrogrid.test, admin@petrogrid.test, manager@petrogrid.test, or dsm@petrogrid.test with password <strong>PetroGrid123!</strong>.</p>:undefined;
const demoModule=demo?import('./demo'):null;
const firebaseModule=demo?null:import('./firebase');
const navigation=[
 {path:'/station',label:'Station Settings',icon:Settings},
 {path:'/daily',label:'Daily Record Sheet',icon:ClipboardList},
 {path:'/attendance',label:'Attendance',icon:CheckCircle2},
 {path:'/shifts',label:'Shift Operations',icon:LayoutDashboard},
 {path:'/verification',label:'Shift Verification',icon:ClipboardCheck},
 {path:'/roster',label:'Dispenser Roster',icon:UsersRound},
 {path:'/tanks',label:'Tanks & Tanker Intake',icon:Layers},
 {path:'/fleet',label:'Fleet Credit Ledger',icon:Truck},
 {path:'/expenses',label:'Station Expenses',icon:Wallet},
];
function App(){
 const initialPath=location.pathname.replace(/\/$/,'')||'/home';
 const [path,setPath]=useState(initialPath==='/'?'/home':initialPath);
 const [profile,setProfile]=useState<Staff|null>(null);
 const [data,setData]=useState<Data|null>(null);
 const [authReady,setAuthReady]=useState(false);
 const [authError,setAuthError]=useState('');
 const [loadError,setLoadError]=useState('');
 const [feedback,setFeedback]=useState<{text:string;error:boolean}|null>(null);
 const [drawer,setDrawer]=useState(false);
 const navigate=useCallback((next:string,replace=false)=>{
  if(location.pathname!==next){if(replace)history.replaceState(null,'',next);else history.pushState(null,'',next);}
  setPath(next);setDrawer(false);setFeedback(null);window.scrollTo(0,0);
 },[]);
 const reload=useCallback(async (account:Staff)=>{
  const result=demoModule?(await demoModule).readDemo():await (await firebaseModule!).load(account);
  setData(demo?{...result,shifts:account.role==='dsm'?result.shifts.filter(s=>s.uid===account.uid):result.shifts}:result);
 },[]);
 useEffect(()=>{
  let cancel=()=>{};let active=true;
  const pop=()=>{const next=location.pathname.replace(/\/$/,'')||'/home';setPath(next==='/'?'/home':next);setDrawer(false);setFeedback(null);};
  window.addEventListener('popstate',pop);
  if(demoModule)void demoModule.then(m=>{if(active){setProfile(m.sessionDemo());setAuthReady(true);}});
  else void firebaseModule!.then(m=>{if(active)cancel=m.observe((account,error)=>{setProfile(account);setAuthError(error??'');setAuthReady(true);});});
  return ()=>{active=false;cancel();window.removeEventListener('popstate',pop);};
 },[]);
 useEffect(()=>{
  setData(null);setLoadError('');
  if(profile)void reload(profile).catch(e=>setLoadError(e instanceof Error?e.message:'Could not load station data.'));
 },[profile,reload]);
 useEffect(()=>{
  if(!authReady)return;
  if(profile){
   if(!allowed(path,profile.role)||!navigation.some(n=>n.path===path)&&path!=='/duty')navigate(destinations[profile.role],true);
  }else if(path!=='/'&&path!=='/home')navigate('/home',true);
 },[authReady,path,profile,navigate]);
 useEffect(()=>{
  if(!feedback)return;
  const timer=window.setTimeout(()=>setFeedback(null),6000);
  return ()=>clearTimeout(timer);
 },[feedback]);
 async function login(email:string,password:string){
  setAuthError('');
  if(demoModule){const account=(await demoModule).signInDemo(email,password);setProfile(account);navigate(destinations[account.role]);}
  else await (await firebaseModule!).login(email,password);
 }
 async function signOut(){
  if(demoModule)sessionStorage.removeItem('petrogrid-demo-session');
  else await (await firebaseModule!).logout();
  setProfile(null);navigate('/home');
 }
 async function forgotPassword(email:string){
  if(demoModule)throw Error('This local demo uses the fixed password PetroGrid123!');
  await (await firebaseModule!).resetPassword(email);
 }
 async function mutate(action:string,payload:Record<string,unknown>){
  if(!profile)return false;
  try{
   if(demoModule)await (await demoModule).changeDemo(profile,action,payload);
   else await (await firebaseModule!).change(action,payload);
  }catch(e){
   setFeedback({text:e instanceof Error?e.message:'Could not save changes.',error:true});
   return false;
  }
  try{
   await reload(profile);
   const messages:Record<string,string>={submit:'Handover submitted for verification.',post:payload.reverse?'Shift posting reversed.':'Shift approved and posted.',deleteDaily:'Daily record deleted.',staff:'Staff access granted.',assign:'Duty bay assigned.'};
   setFeedback({text:messages[action]??'Changes saved.',error:false});
  }catch{setFeedback({text:'Changes saved. Refresh to reload station data.',error:false});}
  return true;
 }
 if(!authReady)return <div className="screen-message"><Brand/><p>Loading PetroGrid…</p></div>;
 if(!profile&&path==='/home')return <Home demo={demo} error={authError} login={login} forgotPassword={forgotPassword} help={demoHelp}/>;
 if(!profile&&path!=='/')return null;
 if(profile&&(!allowed(path,profile.role)||!navigation.some(n=>n.path===path)&&path!=='/duty'))return null;
 const workspace=Boolean(profile&&profile.role!=='dsm');
 const current=navigation.find(n=>n.path===path);
 const station=data?.station.name;
 let content;
 if(!profile)content=<Daily data={empty()} profile={null} mutate={mutate}/>;
 else if(loadError)content=<div className="notice" role="alert">{loadError} <button className="secondary" onClick={()=>{setLoadError('');void reload(profile).catch(e=>setLoadError(e.message));}}>Retry</button></div>;
 else if(!data)content=<p className="empty">Loading station data…</p>;
 else if(path==='/duty')content=<Dsm data={data} profile={profile} mutate={mutate}/>;
 else if(path==='/daily')content=<Daily data={data} profile={profile} mutate={mutate}/>;
 else if(path==='/attendance')content=<Attendance data={data} mutate={mutate}/>;
 else if(path==='/station')content=<Station data={data} mutate={mutate}/>;
 else if(path==='/shifts'||path==='/verification')content=<Shifts data={data} profile={profile} mutate={mutate} verify={path==='/verification'}/>;
 else if(path==='/roster')content=<Roster data={data} admin={profile.role==='admin'} mutate={mutate}/>;
 else if(path==='/tanks')content=<><Heading title="Tanks & Tanker Intake" description="Track current stock and record fuel deliveries."/><Ledger title="Current tank stock" table="tanks" data={data} mutate={mutate} editable={false}/><Ledger title="Tanker deliveries" table="deliveries" data={data} mutate={mutate}/></>;
 else if(path==='/fleet')content=<><Heading title="Fleet Credit Ledger" description="Track fleet accounts and credit posted from approved shifts."/><Ledger title="Fleet accounts" table="fleetAccounts" data={data} mutate={mutate}/></>;
 else if(path==='/expenses')content=<><Heading title="Station Expenses" description="Record operating costs for the daily reconciliation."/><Ledger title="Expense register" table="expenses" data={data} mutate={mutate}/></>;
 return <div className={workspace?'app workspace':'app standalone'}>
  {workspace&&<>
   {drawer&&<button className="overlay" aria-label="Close navigation" onClick={()=>setDrawer(false)}/>}
   <aside className={'sidebar '+(drawer?'open':'')}>
    <div className="sidebar-brand"><Brand/><button className="icon-button mobile-only" aria-label="Close navigation" onClick={()=>setDrawer(false)}><X size={22}/></button></div>
    <div className="station-label"><span className="station-avatar"><Radio size={17}/></span><div><strong>{station||'Station workspace'}</strong><small>{profile?.role==='admin'?'Owner':'Manager'}</small></div></div>
    <nav aria-label="Workspace">{navigation.filter(n=>profile&&allowed(n.path,profile.role)).map(n=><a href={n.path} onClick={e=>{e.preventDefault();navigate(n.path);}} className={n.path===path?'active':''} aria-current={n.path===path?'page':undefined} key={n.path}><n.icon size={18}/>{n.label}</a>)}</nav>
    <button className="sidebar-signout" onClick={signOut}><LogOut size={18}/>Sign out</button>
   </aside>
  </>}
  <div className="app-body">
   {workspace?<header className="topbar"><button className="icon-button mobile-only" aria-label="Open navigation" onClick={()=>setDrawer(true)}><Menu size={22}/></button><div className="breadcrumb"><House size={16}/><ChevronRight size={14}/>{current?.label}</div><span className="top-identity">{profile?.employeeId}</span></header>:
   <header className="topbar standalone-header"><Brand/>{!profile&&<a href="/home" onClick={e=>{e.preventDefault();navigate('/home');}} className="secondary"><LogOut size={16}/>Sign in</a>}</header>}
   {demo&&<div className="demo-strip">Local demo · Simulated authentication and browser-local storage</div>}
   <main key={path} className="content stack">{content}
    {profile?.role==='dsm'&&<div className="dsm-footer no-print"><button className="secondary" onClick={signOut}><LogOut size={16}/>Sign out</button></div>}
   </main>
  </div>
  {feedback&&<div role={feedback.error?'alert':'status'} className={'toast '+(feedback.error?'error':'')}>{feedback.error?<CircleAlert size={18}/>:<CheckCircle2 size={18}/>} {feedback.text}<button className="icon-button" aria-label="Dismiss message" onClick={()=>setFeedback(null)}><X size={16}/></button></div>}
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);


