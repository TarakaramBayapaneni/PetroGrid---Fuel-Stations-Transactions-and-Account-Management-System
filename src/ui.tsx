import {useState,type FormEvent,type ReactNode} from 'react';
import {Fuel, Eye, EyeOff, ChevronDown, LockKeyhole, CircleAlert} from 'lucide-react';
import {money,litres,net,nozzleLabels,type Reading} from './domain';
export function Brand(){return <span className="brand"><span className="brand-icon"><Fuel size={21}/></span>PetroGrid</span>;}
export function Home({demo,error,login,help,forgotPassword}:{demo:boolean;help?:ReactNode;error:string;login:(email:string,password:string)=>Promise<void>;forgotPassword:(email:string)=>Promise<void>}){
 const [show,setShow]=useState(false);
 const [busy,setBusy]=useState(false);
 const [localError,setLocalError]=useState('');
 const [email,setEmail]=useState('');
 const [resetMessage,setResetMessage]=useState('');
 const staffLogin=/manager|dsm/.test(email);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const fields=new FormData(e.currentTarget);
  setBusy(true);setLocalError('');
  try{await login(String(fields.get('email')).trim().toLowerCase(),String(fields.get('password')));}
  catch(error){setLocalError(error instanceof Error && !('code' in error)?error.message:'Invalid email or password.');}
  finally{setBusy(false);}
 }
 return <main className="home">
  <div className="home-group">
   <section className="hero-copy"><span className="hero-rule"/><h1>Run your forecourt<br className="hero-break"/> with <em>confidence.</em></h1><p>Manage shifts, reconcile sales and track fuel stock across your station in one place.</p></section>
   <section className="login-card">
    <h2><Brand/></h2>
    {demo&&<div className="demo-home">Local demo · Simulated sign-in and browser storage</div>}
    <form onSubmit={submit}>
     <label>Email address<input name="email" type="email" autoComplete="username" placeholder="you@example.com" required value={email} onChange={e=>{setEmail(e.target.value.trim().toLowerCase());setResetMessage('');}} /></label>
     <label>Password<span className="password-field"><input name="password" aria-label="Password" type={show?'text':'password'} autoComplete="current-password" placeholder="Enter your password" required/><button type="button" className="show-password" onClick={()=>setShow(!show)} aria-label={show?'Hide password':'Show password'}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>
     {(localError||error)&&<p className="login-error" role="alert"><CircleAlert size={17}/>{localError||error}</p>}
     <button className="primary sign-in" disabled={busy}>{busy?'Signing in…':'Sign in'}</button>
    </form>
    <details><summary><LockKeyhole size={15}/> {staffLogin?'Forgot password?':'Need help signing in?'} <ChevronDown size={16}/></summary>
     {staffLogin?<div>
      <p>Enter your email address, then use Forgot password to receive reset instructions.</p>
      <button type="button" className="secondary" disabled={!email||busy} onClick={async()=>{
       setResetMessage('');
       try{await forgotPassword(email);setResetMessage(demo?'Password reset instructions are available to the station owner.':'Password reset email sent. Check your inbox.');}
       catch(error){setResetMessage(error instanceof Error?error.message:'Could not send password reset email.');}
      }}>Forgot password</button>
      {resetMessage&&<p role="status">{resetMessage}</p>}
     </div>:help??<p>Use your verified work email. Contact your station owner for access or a password reset.</p>}
    </details>
   </section>
  </div>
  <footer className="home-footer"><a href="/">Open blank Daily Record Sheet</a></footer>
 </main>;
}
export function Heading({title,description,actions}:{title:string;description?:string;actions?:ReactNode}){
 return <div className="page-heading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{actions&&<div className="actions">{actions}</div>}</div>;
}
export function Panel({title,children,extra}:{title:string;children:ReactNode;extra?:ReactNode}){
 return <section className="panel"><div className="panel-heading"><h2>{title}</h2>{extra}</div>{children}</section>;
}
export function Metric({label,value,unit}:{label:string;value:string;unit?:string}){
 return <div className="metric"><span>{label}</span><strong>{value} {unit&&<small>{unit}</small>}</strong></div>;
}
export function Num({label,value,onChange,disabled=false,integer=false}:{label:string;value:string|number;onChange:(value:string)=>void;disabled?:boolean;integer?:boolean}){
 return <input aria-label={label} type="number" inputMode={integer?'numeric':'decimal'} min="0" step={integer?'1':'any'} disabled={disabled} value={value} onChange={e=>onChange(e.target.value)}/>;
}
export function ReadingTable({rows,rates,disabled,update}:{rows:Reading[];rates:number[];disabled:boolean;update:(i:number,key:keyof Reading,value:string)=>void}){
 return <div className="table-scroll"><table><thead><tr><th>Pump / Nozzle</th><th>Opening</th><th>Closing</th><th>Testing</th><th>Net litres</th><th>Rate</th><th>Amount</th></tr></thead><tbody>
  {rows.map((row,i)=>{const n=net(row);const label=nozzleLabels[i%4];const pump=Math.floor(i/4)+1;const rate=rates[i%4<2?0:1];return <tr key={i}><th><span className="muted">Pump {pump}</span>{label}</th>
   {(['opening','closing','testing'] as const).map(key=><td key={key}><Num label={'Pump '+pump+' '+label+' '+key} value={row[key]} disabled={disabled} onChange={v=>update(i,key,v)}/></td>)}
   <td className={n!==null&&n<0?'negative':''}>{n===null?'—':litres(n)}</td><td>{money(rate)}</td><td>{n===null?'—':money(n*rate)}</td></tr>;})}
 </tbody></table></div>;
}



