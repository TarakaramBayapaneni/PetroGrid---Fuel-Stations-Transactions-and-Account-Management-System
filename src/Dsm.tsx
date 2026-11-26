import {useRef,useState,type FormEvent} from 'react';
import {CalendarDays,Check,ClipboardList,Droplet,Fuel,History,IdCard,MapPin,Plus,Send,Trash2,X} from 'lucide-react';
import {blankReadings,denominations,fuelTotals,litres,money,net,nozzles,nozzleLabels,number,currencyAmount,today,total,type Data,type Staff,type Reading,type Shift} from './domain';
import {Num} from './ui';
import './dsm.css';

const displayDate=(date:string)=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));

export default function Dsm({data,profile,mutate}:{data:Data;profile:Staff;mutate:(action:string,payload:Record<string,unknown>)=>Promise<boolean>}){
 const [rows,setRows]=useState(blankReadings(4));
 const [values,setValues]=useState(['','','','']);
 const [counts,setCounts]=useState<string[]>(denominations.map(()=>''));
 const [fleetId,setFleetId]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [creditor,setCreditor]=useState('');
 const [creditFuel,setCreditFuel]=useState<'petrol'|'diesel'>('petrol');
 const [creditLitres,setCreditLitres]=useState('');
 const [cardAmount,setCardAmount]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const appliedCounts=useRef<string[]>([]);
 const shiftId=useRef<string|null>(null);
 const bay=data.dutyBays.find(b=>b.id===profile.bayId&&b.nozzleIds?.join()===nozzles.join());
 const cash=total(counts.map((count,i)=>number(count)*denominations[i]));
 const savedCredits=(data.creditEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const savedCards=(data.cardEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const creditTotal=currencyAmount(total(savedCredits.map(entry=>entry.amount)));
 const cardTotal=currencyAmount(total(savedCards.map(entry=>entry.amount)));
 const cardAmountValue=currencyAmount(number(cardAmount));
 const payment=values.map(number);
 payment[2]=cardTotal||payment[2];
 payment[3]=creditTotal||payment[3];
 const creditAmount=Math.round((number(creditLitres)*data.station.rates[creditFuel==='petrol'?0:1]+Number.EPSILON)*100)/100;
 const [petrol,diesel]=fuelTotals(rows);
 const sales=rows.map(net);
 const ready=sales.filter(sale=>sale!==null&&sale>=0).length;
 const update=(index:number,key:keyof Reading,value:string)=>setRows(current=>current.map((r,i)=>i===index?{...r,[key]:value}:r));

 async function submit(e:FormEvent){
  e.preventDefault();
  setError('');
  if(!bay||ready!==nozzles.length){setError('Complete all four nozzles. Closing must cover opening plus testing.');return;}
  if(payment[3]>0&&!savedCredits.length&&!fleetId){setError('Select the fleet account for this credit sale.');return;}
  const shift:Shift={id:shiftId.current??=crypto.randomUUID(),uid:profile.uid,email:profile.email,employeeId:profile.employeeId,bayId:bay.id,date:today(),status:'Pending',readings:rows,payment,fleetId:payment[3]>0?fleetId:'',creditEntries:savedCredits.map(entry=>({...entry})),cardEntries:savedCards.map(entry=>({...entry}))};
  setBusy(true);
  if(await mutate('submit',{shift})){
   setRows(blankReadings(4));setValues(['','','','']);setFleetId('');appliedCounts.current=[];shiftId.current=null;
  }
  setBusy(false);
 }

 return <div className="dsm">
  <section className="dsm-intro" aria-labelledby="dsm-title">
   <div className="dsm-intro-top">
    <div><h1 id="dsm-title">Duty bay</h1><p>Record your nozzle readings and hand over shift collections.</p></div>
    <time dateTime={today()}><CalendarDays size={16}/>{displayDate(today())}</time>
   </div>
   <dl className="dsm-assignment">
    <div><MapPin size={19}/><span><dt>Station</dt><dd>{data.station.name}</dd></span></div>
    <div><IdCard size={19}/><span><dt>Employee name</dt><dd>{profile.name??profile.email}</dd></span></div>
    <div><IdCard size={19}/><span><dt>Employee ID</dt><dd className="numeric">{profile.employeeId}</dd></span></div>
    <div><Fuel size={19}/><span><dt>Assigned pump</dt><dd>{bay?.name??'Unassigned'}</dd></span></div>
   </dl>
  </section>

  {!bay?<div className="notice">Your account needs a complete duty bay assignment. Contact your manager.</div>:<form onSubmit={submit} className="dsm-form">
   <section className="panel dsm-readings" aria-labelledby="readings-title">
    <div className="dsm-section-header">
     <div><h2 id="readings-title">Nozzle readings</h2><p>Enter readings in litres. Leave testing blank if none.</p></div>
     <div className="dsm-progress" aria-live="polite"><span className="dsm-progress-bars" aria-hidden="true">{sales.map((sale,i)=><span key={nozzles[i]} data-complete={sale!==null&&sale>=0}/>)}</span>{ready} of 4 ready</div>
    </div>
    <div className="dsm-nozzles">
     {rows.map((row,i)=>{
      const sale=sales[i];
      const invalid=sale!==null&&sale<0;
      return <article className="dsm-nozzle" data-fuel={i<2?'petrol':'diesel'} key={nozzles[i]} aria-labelledby={nozzles[i]}>
       <div className="dsm-nozzle-title"><span className="dsm-fuel-icon"><Fuel size={16}/></span><h3 id={nozzles[i]}>{nozzleLabels[i]}</h3>{sale!==null&&!invalid&&<Check className="dsm-nozzle-check" size={16} aria-label="Reading complete"/>}</div>
       <div className="dsm-nozzle-fields">
        {(['opening','closing','testing'] as const).map(key=><label key={key}>{key}<Num label={nozzleLabels[i]+' '+key} value={row[key]} onChange={v=>update(i,key,v)}/></label>)}
       </div>
       <div className="dsm-net"><span>Net sale</span><strong className={invalid?'negative':''}>{sale===null?'—':litres(sale)+' L'}</strong></div>
       {invalid&&<p className="dsm-reading-error">Closing is below opening plus testing.</p>}
      </article>;
     })}
    </div>
    <div className="dsm-fuel-totals">
     {[{label:'Petrol sold',value:petrol,fuel:'petrol'},{label:'Diesel sold',value:diesel,fuel:'diesel'}].map(item=><div key={item.fuel} data-fuel={item.fuel}><span className="dsm-fuel-icon"><Droplet size={17}/></span><span>{item.label}</span><strong>{litres(item.value)} <small>L</small></strong></div>)}
    </div>
   </section>

   <section className="panel dsm-payment-summary" aria-labelledby="payment-summary-title">
    <div className="dsm-section-header"><div><h2 id="payment-summary-title">Collection totals</h2><p>Current totals for this handover.</p></div></div>
    <div className="dsm-summary-totals">
     <button type="button" className="dsm-summary-total cash" aria-label="Open cash denominations" onClick={()=>{setCounts(denominations.map((_,index)=>appliedCounts.current[index]??''));dialog.current?.showModal();}}><span>Cash</span><strong>{money(payment[0])}</strong></button>
     <div><span>UPI</span><strong>{money(payment[1])}</strong></div>
     <div><span>Cards</span><strong>{money(payment[2])}</strong></div>
     <div><span>Credit</span><strong>{money(payment[3])}</strong></div>
     <div className="all"><span>All</span><strong>{money(total(payment))}</strong></div>
    </div>
   </section>

   <section className="panel dsm-payments dsm-payment-entry" aria-labelledby="payments-title">
    <div className="dsm-section-header"><div><h2 id="payments-title">Payment handover</h2><p>Enter the combined collections for this pump.</p></div></div>
    <div className="dsm-collected"><span>Total collected</span><strong>{money(total(payment))}</strong></div>
    <div className="dsm-entry-columns">
    <div className="dsm-credit-record">
     <div className="dsm-credit-header"><strong>Creditor fuel sales</strong><small>Saved entries stay in draft until shift submission.</small></div>
     <label>Creditor<input value={creditor} onChange={e=>setCreditor(e.target.value)} placeholder="Creditor or fleet name"/></label>
     <div className="dsm-credit-fields">
      <label>Account<select value={fleetId} onChange={e=>setFleetId(e.target.value)}><option value="">Select account</option>{data.fleetAccounts.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      <label>Fuel<select value={creditFuel} onChange={e=>setCreditFuel(e.target.value as 'petrol'|'diesel')}><option value="petrol">Petrol</option><option value="diesel">Diesel</option></select></label>
      <label>Litres<Num label="Credit litres" value={creditLitres} onChange={setCreditLitres}/></label>
      <label>Rate / L<input value={money(data.station.rates[creditFuel==='petrol'?0:1])} readOnly/></label>
      <label>Amount (₹)<input aria-label="Credit amount" value={money(creditAmount)} readOnly/></label>
     </div>
     <button type="button" className="secondary dsm-save-credit" disabled={busy||!creditor.trim()||!fleetId||number(creditLitres)<=0||creditAmount<=0} onClick={async()=>{
      const saved=await mutate('saveCredit',{entry:{id:crypto.randomUUID(),uid:profile.uid,fleetId,creditor:creditor.trim(),fuel:creditFuel,litres:number(creditLitres),rate:data.station.rates[creditFuel==='petrol'?0:1],amount:creditAmount,date:today(),createdAt:Date.now()}});
      if(saved){setCreditor('');setCreditLitres('');}
     }}><Plus size={15}/>Save credit entry</button>
     {savedCredits.length?<div className="dsm-credit-list">{savedCredits.map(entry=>{
      const account=data.fleetAccounts.find(f=>f.id===entry.fleetId);
      return <div className="dsm-credit-entry" key={entry.id}><span><strong>{entry.creditor}</strong><small>{account?.name??entry.fleetId} · {litres(entry.litres)} L {entry.fuel}</small></span><strong>{money(entry.amount)}</strong><button type="button" className="icon-button" aria-label={'Delete credit entry for '+entry.creditor} onClick={()=>void mutate('deleteCredit',{id:entry.id})}><Trash2 size={15}/></button></div>;
     })}</div>:<p className="dsm-credit-empty">No saved credit entries.</p>}
    </div>
    <div className="dsm-credit-record dsm-card-record">
     <div className="dsm-credit-header"><strong>Card transactions</strong><small>Record each card payment; saved transactions join the shift on submission.</small></div>
     <div className="dsm-card-fields">
      <label>Amount (₹)<Num label="Card transaction amount" value={cardAmount} onChange={setCardAmount}/></label>
     </div>
    <button type="button" className="secondary dsm-save-credit" disabled={busy||cardAmountValue<=0} onClick={async()=>{
     const saved=await mutate('saveCard',{entry:{id:crypto.randomUUID(),uid:profile.uid,amount:cardAmountValue,date:today(),createdAt:Date.now()}});
     if(saved)setCardAmount('');
     }}><Plus size={15}/>Save card transaction</button>
    {savedCards.length?<div className="dsm-credit-list">{savedCards.map((entry,index)=><div className="dsm-credit-entry" key={entry.id}><span><strong>Card payment {index+1}</strong><small>Saved until shift submission</small></span><strong>{money(entry.amount)}</strong><button type="button" className="icon-button" aria-label={'Delete card payment '+(index+1)} onClick={()=>void mutate('deleteCard',{id:entry.id})}><Trash2 size={15}/></button></div>)}</div>:<p className="dsm-credit-empty">No saved card transactions.</p>}
    </div>
    </div>
    {error&&<p className="dsm-submit-error" role="alert">{error}</p>}
    <button className="primary dsm-submit" disabled={busy}><Send size={16}/>{busy?'Submitting…':'Submit handover'}</button>
   </section>
  </form>}

  <section className="panel dsm-history" aria-labelledby="history-title">
   <div className="dsm-section-header"><div><h2 id="history-title"><History size={20}/> My handovers</h2><p>Track the verification status of your submitted shifts.</p></div></div>
   {data.shifts.length?<div className="table-scroll"><table><thead><tr><th>Date</th><th>Petrol</th><th>Diesel</th><th>Payments</th><th>Verification</th></tr></thead><tbody>{data.shifts.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt??0)-(a.createdAt??0)).map(s=><tr key={s.id}><th>{displayDate(s.date)}</th>{fuelTotals(s.readings).map((v,i)=><td key={i}>{litres(v)} L</td>)}<td>{money(total(s.payment))}</td><td><span className={'status '+s.status.toLowerCase()}>{s.status}</span></td></tr>)}</tbody></table></div>:<div className="dsm-history-empty"><ClipboardList size={22}/><div><strong>No handovers yet</strong><p>Your submitted shifts will appear here.</p></div></div>}
  </section>

  <dialog className="dsm-cash-dialog" aria-labelledby="cash-title" ref={dialog} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
    <form onSubmit={e=>{e.preventDefault();appliedCounts.current=[...counts];setValues(current=>current.map((value,index)=>index===0?String(cash):value));dialog.current?.close();}}>
    <div className="dialog-heading"><div><h2 id="cash-title">Cash denominations</h2><p>Enter the count first, then apply the total.</p></div><button type="button" className="icon-button" aria-label="Close cash denominations" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
    <table><thead><tr><th>Denomination</th><th>Count</th><th>Subtotal</th></tr></thead><tbody>{denominations.map((denom,i)=><tr key={denom}><th>₹{denom}</th><td><Num label={'₹'+denom+' count'} value={counts[i]} integer onChange={v=>setCounts(current=>current.map((count,j)=>i===j?v:count))}/></td><td>{money(number(counts[i])*denom)}</td></tr>)}</tbody></table>
    <div className="dialog-footer"><div className="dsm-dialog-total"><span>Cash total</span><strong>{money(cash)}</strong></div><button className="primary">Apply cash total</button></div>
   </form>
  </dialog>
 </div>;
}

