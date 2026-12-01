import {useState,type FormEvent} from 'react';
import {Printer,Save,Check,RefreshCw,Trash2,BookOpen,Wallet,ReceiptText,Scale} from 'lucide-react';
import {blankDaily,collections,fuels,fuelTotals,litres,money,net,number,round,total,type Daily as RecordSheet,type Data,type Reading,type Staff} from './domain';
import {Heading,Metric,Num,Panel,ReadingTable} from './ui';
import './manager.css';
export default function Daily({data,profile,mutate}:{data:Data;profile:Staff|null;mutate:(action:string,payload:Record<string,unknown>)=>Promise<boolean>}){
 const [sheet,setSheet]=useState(()=>blankDaily(data.station));
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const frozen=sheet.finalized&&profile?.role!=='admin';
 const set=(updates:Partial<RecordSheet>)=>setSheet(current=>({...current,...updates}));
 const updateReading=(index:number,key:keyof Reading,value:string)=>set({readings:sheet.readings.map((r,i)=>index===i?{...r,[key]:value}:r)});
 const sales=fuelTotals(sheet.readings);
 const revenue=sales.map((v,i)=>v*sheet.rates[i]);
 const collected=total(sheet.payment);
 const difference=round(collected-total(revenue));
 const manager=profile?.role==="manager";
 const [startDate,setStartDate]=useState(sheet.date);
 const [endDate,setEndDate]=useState(sheet.date);
 async function markStaffAttendance(date:string,staffValue:string){
  const tokens=staffValue.split(/[\n,]+/).map(value=>value.trim().toLowerCase()).filter(Boolean);
  const entries=data.staff.filter(member=>tokens.includes(member.employeeId.toLowerCase())||tokens.includes(member.email.toLowerCase())||(member.name&&tokens.includes(member.name.toLowerCase()))).map(member=>({uid:member.uid,employeeId:member.employeeId,email:member.email,status:'Present' as const}));
  if(date&&entries.length)await mutate('attendance',{records:[{id:date,date,entries}]});
 }
 const lubesTotal=total(data.lubesEntries.filter(entry=>entry.date>=startDate&&entry.date<=endDate).map(entry=>entry.amount));
 if(manager)return <section className="manager-daily" aria-label="Manager page">
  <Panel title="Station details"><div className="fields five">
   <label>Station name<input value={data.station.name} readOnly aria-readonly="true"/></label>
   <label>Start date<input type="date" required value={startDate} onChange={e=>{setStartDate(e.target.value);set({date:e.target.value});void markStaffAttendance(e.target.value,sheet.staff);}}/></label>
   <label>End date<input type="date" required value={endDate} min={startDate} onChange={e=>setEndDate(e.target.value)}/></label>
   <label>Petrol rate (₹/L)<Num label="Petrol rate" value={sheet.rates[0]} onChange={v=>set({rates:[number(v),sheet.rates[1]]})}/></label>
   <label>Diesel rate (₹/L)<Num label="Diesel rate" value={sheet.rates[1]} onChange={v=>set({rates:[sheet.rates[0],number(v)]})}/></label>
   <label>Staff (comma-separated)<input placeholder="PG-102, PG-103" value={sheet.staff} onChange={e=>set({staff:e.target.value})} onBlur={()=>void markStaffAttendance(startDate,sheet.staff)}/></label>
  </div></Panel>
  <div className="daily-pumps"><Panel title="Pump readings" extra={<span className="muted">Litres</span>}><ReadingTable rows={sheet.readings} rates={sheet.rates} disabled={false} update={updateReading}/><div className="summary-strip inner">{['Petrol sales','Diesel sales','Grand total'].map((label,i)=><Metric key={label} label={label} value={money(i===2?total(revenue):revenue[i])} unit={litres(i===2?total(sales):sales[i])+' L'}/>)}<Metric label="Lubes" value={money(lubesTotal)}/></div></Panel></div>
 </section>;
 const hasActivity=collected!==0||total(revenue)!==0||sheet.readings.some(r=>net(r)!==null);
 const reconciliation=hasActivity?(difference===0?"Tallied":difference<0?"Short":"Excess"):"Short / Excess";
 function autofill(){
  const shifts=data.shifts.filter(s=>s.date===sheet.date&&s.status==='Approved');
  const readings=blankDaily(data.station).readings;
  for(const pump of [1,2]){
   const matches=shifts.filter(s=>data.dutyBays.find(b=>b.id===s.bayId)?.pump===pump).sort((a,b)=>(a.createdAt??0)-(b.createdAt??0));
   if(!matches.length)continue;
   matches[0].readings.forEach((first,i)=>{
    const testing=round(total(matches.map(s=>number(s.readings[i].testing))));
    const sold=round(total(matches.map(s=>net(s.readings[i])??0)));
    readings[(pump-1)*4+i]={opening:first.opening,closing:String(round(+first.opening+sold+testing)),testing:String(testing)};
   });
  }
  const dayPurchases=fuels.map(fuel=>total(data.deliveries.filter(r=>r.date===sheet.date&&r.fuel===fuel).map(r=>r.amount)));
  const daySales=fuelTotals(readings);
  const stock=fuels.map((fuel,i)=>{
   const now=data.tanks.find(t=>t.id===fuel)?.amount;
   const afterPurchases=total(data.deliveries.filter(r=>(r.date??'')>sheet.date&&r.fuel===fuel).map(r=>r.amount));
   const afterSales=total(data.shifts.filter(s=>s.date>sheet.date&&s.status==='Approved').map(s=>fuelTotals(s.readings)[i]));
   const end=now===undefined?'':String(round(now-afterPurchases+afterSales));
   return [end===''?'':String(round(+end-dayPurchases[i]+daySales[i])),String(dayPurchases[i]),sheet.stock[i][2]];
  });
  const payment=[0,1,2,-1,-1,3].map((i,j)=>j===3?round(total(shifts.map(s=>s.otpAmount??0))):j===4?round(total(shifts.map(s=>s.advanceAmount??0))):i<0?sheet.payment[j]:round(total(shifts.map(s=>s.payment[i]))));
  set({station:data.station.name,rates:[...data.station.rates],staff:[...new Set(shifts.map(s=>s.employeeId))].join(', '),readings,stock,payment,expenses:total(data.expenses.filter(r=>r.date===sheet.date).map(r=>r.amount))});
  setMessage('Filled from approved shifts and station ledgers. Enter the actual tank dips.');
 }
 async function save(finalized:boolean){
  setMessage('');
  if(sheet.readings.some(r=>net(r)!==null&&net(r)!<0)){setMessage('Closing must cover opening plus testing.');return;}
  if(finalized&&(!sheet.station.trim()||!sheet.date||sheet.rates.some(rate=>rate<=0))){setMessage('Enter the station, date and both fuel rates before finalizing.');return;}
  const record={...sheet,id:sheet.id||sheet.date,finalized:finalized||sheet.finalized};
  setBusy(true);
  if(await mutate('daily',{record}))setSheet(record);
  setBusy(false);
 }
 function submit(e:FormEvent){e.preventDefault();const button=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;if(profile&&button?.value)void save(button.value==='finalize');}
 return <form className={manager?"stack daily manager-daily":"stack daily"} onSubmit={submit}>
  {manager?<header className="manager-hero">
   <div><h1>FUEL STATION - DAILY RECORD</h1><div className="manager-context"><span>{data.station.name}</span><span className={'status '+(sheet.finalized?'approved':'pending')}>{sheet.finalized?'Finalized':sheet.id?'Draft':'Unsaved'}</span></div></div>
   <div className="manager-tools no-print">
    <a className="secondary" href="#manager-register"><BookOpen size={15}/>Saved records</a>
    <button type="button" className="secondary" onClick={()=>window.print()}><Printer size={15}/>Print Record</button>
    {!frozen&&<button type="button" className="primary" onClick={autofill}><RefreshCw size={15}/>Auto-fill</button>}
   </div>
  </header>:<Heading title="FUEL STATION - DAILY RECORD" description={profile?'Reconcile nozzle sales, collections and stock for the selected date.':'Blank record sheet for calculations and printing.'} actions={<><button type="button" className="secondary" onClick={()=>window.print()}><Printer size={16}/>Print Record</button>{profile&&!frozen&&<button type="button" className="secondary" onClick={autofill}><RefreshCw size={16}/>Auto-fill</button>}</>}/>}
  {manager&&<dl className="manager-overview no-print" aria-label="Reconciliation summary">
   {[
    {label:'Total sales',value:money(total(revenue)),icon:ReceiptText},
    {label:'Total collected',value:money(collected),icon:Wallet},
    {label:reconciliation,value:hasActivity?money(difference):'—',icon:Scale,style:hasActivity?(difference===0?'manager-balanced':difference<0?'manager-short':'manager-excess'):undefined}
   ].map(({label,value,icon:Icon,style})=><div key={label} className={style}><span className="manager-kpi-icon"><Icon size={18}/></span><div><dt>{label}</dt><dd>{value}</dd></div></div>)}
  </dl>}
  {frozen&&<div className="notice">Finalized record · Read-only</div>}{message&&<div className="notice" role="status">{message}</div>}
  <Panel title="Station details"><div className="fields five">
   <label>Station name<input value={sheet.station} disabled={frozen} onChange={e=>set({station:e.target.value})}/></label>
   <label>Date<input type="date" required value={sheet.date} disabled={frozen||Boolean(sheet.id)} onChange={e=>set({date:e.target.value})}/></label>
   <label>Petrol rate (₹/L)<Num label="Petrol rate" value={sheet.rates[0]} disabled={frozen} onChange={v=>set({rates:[number(v),sheet.rates[1]]})}/></label>
   <label>Diesel rate (₹/L)<Num label="Diesel rate" value={sheet.rates[1]} disabled={frozen} onChange={v=>set({rates:[sheet.rates[0],number(v)]})}/></label>
   <label>Shift / staff<input value={sheet.staff} disabled={frozen} onChange={e=>set({staff:e.target.value})}/></label>
  </div></Panel>
  <div className="daily-pumps"><Panel title="Pump readings" extra={manager?<span className="muted">Litres and ₹</span>:undefined}><ReadingTable rows={sheet.readings} rates={sheet.rates} disabled={frozen} update={updateReading}/>
   <div className="summary-strip inner">{['Petrol sales','Diesel sales','Grand total'].map((label,i)=><Metric key={label} label={label} value={money(i===2?total(revenue):revenue[i])} unit={litres(i===2?total(sales):sales[i])+' L'}/>)}</div>
  </Panel></div>
  <Panel title="Sales and collection reconciliation"><div className="fields six">{collections.map((name,i)=><label key={name}>{name}<Num label={name} value={sheet.payment[i]} disabled={frozen} onChange={v=>set({payment:sheet.payment.map((p,j)=>i===j?number(v):p)})}/></label>)}</div>
   <div className="summary-strip inner"><Metric label="Total sales" value={money(total(revenue))}/><Metric label="Total collected" value={money(collected)}/><Metric label={difference===0?'Tallied':difference<0?'Short':'Excess'} value={money(difference)}/></div>
  </Panel>
  <Panel title="Fuel stock (litres)"><div className="table-scroll"><table><thead><tr>{['Fuel','Opening stock','Purchases','Sales','Expected closing','Actual dip','Variance'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
   {fuels.map((fuel,i)=>{const row=sheet.stock[i];const expected=number(row[0])+number(row[1])-sales[i];const field=(j:number,label:string)=><Num label={fuel+' '+label} value={row[j]} disabled={frozen} onChange={v=>set({stock:sheet.stock.map((r,k)=>k===i?r.map((cell,c)=>c===j?v:cell):r)})}/>;return <tr key={fuel}><th className="capitalize">{fuel}</th><td>{field(0,'opening stock')}</td><td>{field(1,'purchases')}</td><td>{litres(sales[i])}</td><td>{litres(expected)}</td><td>{field(2,'actual dip')}</td><td>{row[2]===''?'—':litres(+row[2]-expected)}</td></tr>;})}
  </tbody></table></div></Panel>
  <Panel title="Remarks and sign-offs"><div className="fields two"><label>Remarks<textarea value={sheet.remarks} disabled={frozen} onChange={e=>set({remarks:e.target.value})}/></label><label>Expenses (₹)<Num label="Expenses" value={sheet.expenses} disabled={frozen} onChange={v=>set({expenses:number(v)})}/></label></div>
   <div className="fields three">{['Pump Attendant','Cashier','Manager'].map((name,i)=><label key={name}>{name}<input value={sheet.signoffs[i]} disabled={frozen} onChange={e=>set({signoffs:sheet.signoffs.map((s,j)=>j===i?e.target.value:s)})}/></label>)}</div>
   <p className="formula">Net litres = Closing − Opening − Testing · Amount = Net litres × Rate · Short/Excess = Collections − Sales<br/>Expected stock = Opening + Purchases − Sales · Variance = Actual dip − Expected stock</p>
   {profile&&!frozen&&<div className="panel-actions"><button className="secondary" value="draft" disabled={busy}><Save size={16}/>Save Draft</button><button className="primary" value="finalize" disabled={busy}><Check size={16}/>{sheet.finalized?'Save finalized record':'Finalize Daily Record'}</button></div>}
  </Panel>
  {profile&&<section className="no-print manager-register" id="manager-register"><Panel title="Saved Daily Record Register" extra={sheet.id&&<button type="button" className="secondary" onClick={()=>{setSheet(blankDaily(data.station));setMessage('');}}>New record</button>}>
   {data.dailyRecords.length?<div className="table-scroll"><table><thead><tr><th>Date</th><th>Station</th><th>Status</th><th>Actions</th></tr></thead><tbody>{data.dailyRecords.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(r=><tr key={r.id}><th>{r.date}</th><td>{r.station}</td><td><span className={'status '+(r.finalized?'approved':'pending')}>{r.finalized?'Finalized':'Draft'}</span></td><td><div className="actions"><button type="button" className="secondary" onClick={()=>{setSheet(structuredClone(r));setMessage('');window.scrollTo(0,0);}}>Open</button>{profile.role==='admin'&&<button type="button" className="secondary" aria-label={'Delete '+r.date} onClick={async()=>{if(window.confirm('Delete the daily record for '+r.date+'?')&&await mutate('deleteDaily',{id:r.id})&&sheet.id===r.id)setSheet(blankDaily(data.station));}}><Trash2 size={16}/></button>}</div></td></tr>)}</tbody></table></div>:<p className={manager?"manager-register-empty":"empty"}>There are no saved records for this station.</p>}
  </Panel></section>}
 </form>;
}


