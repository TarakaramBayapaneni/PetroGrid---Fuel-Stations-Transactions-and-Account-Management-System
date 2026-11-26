import {lazy,Suspense,useState,type FormEvent} from 'react';
const SalesChart=lazy(()=>import('./SalesChart'));
import {Check,Plus,RotateCcw} from 'lucide-react';
import {nozzles,nozzleLabels,fuels,fuelTotals,litres,money,net,number,today,total,type Data,type Staff,type Table,type Row} from './domain';
import {Heading,Metric,Num,Panel} from './ui';
type Mutate=(action:string,payload:Record<string,unknown>)=>Promise<boolean>;
export function Shifts({data,profile,mutate,verify}:{data:Data;profile:Staff;mutate:Mutate;verify:boolean}){
 const [busy,setBusy]=useState('');
 const items=data.shifts.slice().sort((a,b)=>b.date.localeCompare(a.date));
 const chart=[...new Set(items.map(s=>s.date))].sort().slice(-7).map(date=>{
  const sales=items.filter(s=>s.date===date&&s.status==='Approved').map(s=>fuelTotals(s.readings));
  return {date:date.slice(5),Petrol:total(sales.map(s=>s[0])),Diesel:total(sales.map(s=>s[1]))};
 });
 return <><Heading title={verify?'Shift Verification':'Shift Operations'} description={verify?'Review readings and post each handover as one bundle.':'Monitor handovers and approved fuel sales.'}/>
  <div className="summary-strip">{(['Pending','Approved','Reversed'] as const).map(status=><Metric key={status} label={status} value={String(items.filter(s=>s.status===status).length)}/>)}</div>
  {!verify&&<Panel title="Approved sales by date (L)">{chart.length?<Suspense fallback={<p className="empty">Loading sales chart…</p>}><SalesChart data={chart}/></Suspense>:<p className="empty">Daily sales appear after your first handover.</p>}</Panel>}
  <Panel title="Shift bundles">{items.length?items.map(s=><details className="shift" key={s.id}><summary><span><strong>{s.employeeId}</strong> · {s.email}<small>{s.date} · {data.dutyBays.find(b=>b.id===s.bayId)?.name??s.bayId}</small></span><span className={'status '+s.status.toLowerCase()}>{s.status}</span></summary>
   <div className="table-scroll"><table><thead><tr>{['Nozzle','Opening','Closing','Testing','Net litres'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{s.readings.map((r,i)=><tr key={i}><th>{nozzleLabels[i]}</th><td>{r.opening}</td><td>{r.closing}</td><td>{r.testing||'0'}</td><td>{litres(net(r)??0)}</td></tr>)}</tbody></table></div>
   <div className="summary-strip inner">{['Cash','UPI','Card','Fleet credit'].map((label,i)=><Metric key={label} label={label} value={money(s.payment[i])} unit={i===3?data.fleetAccounts.find(f=>f.id===s.fleetId)?.name:undefined}/>)}</div>
   {(s.creditEntries?.length||s.cardEntries?.length)&&<div className="summary-strip inner">{s.creditEntries?.map(entry=><Metric key={entry.id} label={'Credit · '+entry.creditor} value={money(entry.amount)} unit={litres(entry.litres)+' L '+entry.fuel}/>)}{s.cardEntries?.map((entry,i)=><Metric key={entry.id} label={'Card payment '+(i+1)} value={money(entry.amount)}/>)}</div>}
   {verify&&(s.status==='Pending'||(s.status==='Approved'&&profile.role==='admin'))&&<div className="panel-actions"><button className={s.status==='Approved'?'secondary':'primary'} disabled={!!busy} onClick={async()=>{if(s.status==='Approved'&&!window.confirm('Reverse this shift and its tank and fleet postings?'))return;setBusy(s.id);await mutate('post',{id:s.id,reverse:s.status==='Approved'});setBusy('');}}>{s.status==='Approved'?<><RotateCcw size={16}/>Reverse posting</>:<><Check size={16}/>Approve shift</>}</button></div>}
  </details>):<p className="empty">No handovers have been submitted.</p>}</Panel>
 </>;
}
export function Roster({data,admin,mutate}:{data:Data;admin:boolean;mutate:Mutate}){
 const [busy,setBusy]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>,action:string){
  e.preventDefault();const form=e.currentTarget;const fields=Object.fromEntries(new FormData(form));setBusy(true);
  if(await mutate(action,fields))form.reset();
  setBusy(false);
 }
 return <><Heading title="Dispenser Roster" description="Assign attendants to complete pump duty bays."/>
  <Panel title="Duty bays"><div className="nozzle-grid">{data.dutyBays.map(b=><div className="nozzle-card" key={b.id}><h3>{b.name}</h3><p>{b.nozzleIds?.map(id=>nozzleLabels[nozzles.indexOf(id as typeof nozzles[number])]??id).join(' · ')}</p></div>)}</div></Panel>
  <Panel title="Assign duty bay"><form onSubmit={e=>submit(e,'assign')}><div className="fields two"><label>Attendant<select name="uid" required><option value="">Select DSM</option>{data.staff.filter(s=>s.role==='dsm').map(s=><option key={s.uid} value={s.uid}>{s.employeeId} · {s.email}</option>)}</select></label><label>Duty bay<select name="bayId" required><option value="">Select bay</option>{data.dutyBays.filter(b=>b.nozzleIds?.join()===nozzles.join()).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></div><div className="panel-actions"><button className="primary" disabled={busy}>Assign bay</button></div></form></Panel>
  {admin&&<Panel title="Grant staff access"><form onSubmit={e=>submit(e,'staff')}><div className="fields three"><label>Work email<input name="email" type="email" required/></label><label>Employee ID<input name="employeeId" required maxLength={40}/></label><label>Role<select name="role"><option value="manager">Manager</option><option value="dsm">DSM</option></select></label></div><div className="panel-actions"><button className="primary" disabled={busy}><Plus size={16}/>Grant access</button></div></form></Panel>}
  <Panel title="Station staff"><div className="table-scroll"><table><thead><tr><th>Employee ID</th><th>Email</th><th>Role</th><th>Duty bay</th></tr></thead><tbody>{data.staff.map(s=><tr key={s.uid}><th>{s.employeeId}</th><td>{s.email}</td><td className="capitalize">{s.role}</td><td>{data.dutyBays.find(b=>b.id===s.bayId)?.name??'—'}</td></tr>)}</tbody></table></div></Panel>
 </>;
}
export function Station({data,mutate}:{data:Data;mutate:Mutate}){
 const [name,setName]=useState(data.station.name);
 const [rates,setRates]=useState(data.station.rates);
 const [busy,setBusy]=useState(false);
 const [pump,setPump]=useState(1);
 const bay=data.dutyBays.find(b=>b.pump===pump);
 return <><Heading title="Station Settings" description="Manage your station identity, fuel rates and equipment."/>
  <Panel title="Station and fuel rates"><form onSubmit={async e=>{e.preventDefault();setBusy(true);await mutate('station',{station:{name,rates}});setBusy(false);}}>
   <div className="fields three"><label>Station name<input value={name} required onChange={e=>setName(e.target.value)}/></label>{fuels.map((fuel,i)=><label key={fuel} className="capitalize">{fuel} rate (₹/L)<Num label={fuel+' rate'} value={rates[i]} onChange={v=>setRates(current=>current.map((r,j)=>i===j?number(v):r))}/></label>)}</div>
   <div className="panel-actions"><button className="primary" disabled={busy}>Save station settings</button></div>
  </form></Panel>
  <Panel title="Nozzle configuration"><form key={pump} onSubmit={async e=>{e.preventDefault();const form=new FormData(e.currentTarget);setBusy(true);await mutate('row',{table:'dutyBays',row:{id:'pump-'+pump,name:String(form.get('name')),pump,amount:0,nozzleIds:[...nozzles]}});setBusy(false);}}>
   <div className="fields two"><label>Pump<select value={pump} onChange={e=>setPump(+e.target.value)}><option value={1}>Pump 1</option><option value={2}>Pump 2</option></select></label><label>Duty bay name<input name="name" defaultValue={bay?.name??'Pump '+pump} required/></label></div>
   <p className="formula">{nozzleLabels.join(' · ')}</p><div className="panel-actions"><button className="primary" disabled={busy}>Save complete duty bay</button></div>
  </form></Panel>
  <Ledger title="Tank setup" table="tanks" data={data} mutate={mutate} editable/>
 </>;
}
export function Ledger({title,table,data,mutate,editable=true}:{title:string;table:Exclude<Table,'dutyBays'>;data:Data;mutate:Mutate;editable?:boolean}){
 const [busy,setBusy]=useState(false);
 const liquid=table==='tanks'||table==='deliveries';
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;const fields=new FormData(form);
  const fuel=String(fields.get('fuel')??'');
  const row:Row={id:table==='tanks'?fuel:crypto.randomUUID(),name:String(fields.get('name')).trim(),amount:number(String(fields.get('amount')))};
  if(liquid)row.fuel=fuel;
  if(table==='expenses'||table==='deliveries')row.date=String(fields.get('date'));
  setBusy(true);if(await mutate('row',{table,row}))form.reset();setBusy(false);
 }
 return <Panel title={title}>
  {data[table].length?<div className="table-scroll"><table><thead><tr><th>Name</th>{liquid&&<th>Fuel</th>}{(table==='deliveries'||table==='expenses')&&<th>Date</th>}<th>{liquid?'Litres':table==='fleetAccounts'?'Credit balance':'Amount'}</th></tr></thead><tbody>{data[table].map(row=><tr key={row.id}><th>{row.name}</th>{liquid&&<td className="capitalize">{row.fuel}</td>}{row.date&&<td>{row.date}</td>}<td>{liquid?litres(row.amount)+' L':money(row.amount)}</td></tr>)}</tbody></table></div>:<p className="empty">No entries yet.</p>}
  {editable&&<form className="ledger-form" onSubmit={submit}><div className="fields four"><label>{table==='deliveries'?'Tanker reference':'Name'}<input name="name" required/></label>{liquid&&<label>Fuel<select name="fuel"><option value="petrol">Petrol</option><option value="diesel">Diesel</option></select></label>}{(table==='expenses'||table==='deliveries')&&<label>Date<input name="date" type="date" defaultValue={today()} required/></label>}<label>{liquid?'Litres':table==='fleetAccounts'?'Opening balance (₹)':'Amount (₹)'}<input name="amount" type="number" min="0" step="any" required/></label></div><div className="panel-actions"><button className="primary" disabled={busy}><Plus size={16}/>{table==='tanks'?'Save tank':'Add entry'}</button></div></form>}
 </Panel>;
}


