import {useRef,useState,type FormEvent} from 'react';
import {CalendarDays,Check,ClipboardList,Download,Droplet,Fuel,History,IdCard,MapPin,Plus,Send,Trash2,X} from 'lucide-react';
import {blankReadings,denominations,fuelTotals,litres,money,net,nozzles,nozzleLabels,number,currencyAmount,today,total,type Data,type Staff,type Reading,type Shift} from './domain';
import {Num} from './ui';
import './dsm.css';

const displayDate=(date:string)=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
const csvCell=(value:string|number)=>`"${String(value).replace(/"/g,'""')}"`;
const downloadCsv=(filename:string,rows:string[][])=>{
 const csv=rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
 const link=document.createElement('a');link.href=url;link.download=filename;link.click();URL.revokeObjectURL(url);
};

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
 const [upiAmount,setUpiAmount]=useState('');
 const [expenseAmount,setExpenseAmount]=useState('');
 const [expenseRemark,setExpenseRemark]=useState('');
 const [advanceAmount,setAdvanceAmount]=useState('');
 const [advanceRemark,setAdvanceRemark]=useState('');
 const [lubesAmount,setLubesAmount]=useState('');
 const [lubesRemark,setLubesRemark]=useState('');
 const [otpAmount,setOtpAmount]=useState('');
 const [summaryMonth,setSummaryMonth]=useState(today().slice(0,7));
 const [showDownloads,setShowDownloads]=useState(false);
 const otpDialog=useRef<HTMLDialogElement>(null);
 const creditDialog=useRef<HTMLDialogElement>(null);
 const cardDialog=useRef<HTMLDialogElement>(null);
 const upiDialog=useRef<HTMLDialogElement>(null);
 const expenseDialog=useRef<HTMLDialogElement>(null);
 const advanceDialog=useRef<HTMLDialogElement>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const appliedCounts=useRef<string[]>([]);
 const shiftId=useRef<string|null>(null);
 const bay=data.dutyBays.find(b=>b.id===profile.bayId&&b.nozzleIds?.join()===nozzles.join());
 const cash=total(counts.map((count,i)=>number(count)*denominations[i]));
 const savedCredits=(data.creditEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const savedCards=(data.cardEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const savedUpis=(data.upiEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const savedExpenses=(data.expenseEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const savedAdvances=(data.advanceEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const savedLubes=(data.lubesEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const savedOtp=(data.otpEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===today());
 const submittedToday=data.shifts.find(shift=>shift.uid===profile.uid&&shift.date===today());
 const advanceValue=currencyAmount(total(savedAdvances.map(entry=>entry.amount)));
 const creditTotal=currencyAmount(total(savedCredits.map(entry=>entry.amount)));
 const cardTotal=currencyAmount(total(savedCards.map(entry=>entry.amount)));
 const upiTotal=currencyAmount(total(savedUpis.map(entry=>entry.amount)));
 const cardAmountValue=currencyAmount(number(cardAmount));
 const upiAmountValue=currencyAmount(number(upiAmount));
 const payment=values.map(number);
 payment[1]=upiTotal||payment[1];
 payment[2]=cardTotal||payment[2];
 payment[3]=creditTotal||payment[3];
 const creditAmount=Math.round((number(creditLitres)*data.station.rates[creditFuel==='petrol'?0:1]+Number.EPSILON)*100)/100;
 const advanceInputValue=currencyAmount(number(advanceAmount));
 const expenseInputValue=currencyAmount(number(expenseAmount));
 const expenseValue=currencyAmount(total(savedExpenses.map(entry=>entry.amount)));
 const [petrol,diesel]=fuelTotals(rows);
 const sales=rows.map(net);
 const lubesValue=currencyAmount(total(savedLubes.map(entry=>entry.amount)));
 const otpValue=currencyAmount(total(savedOtp.map(entry=>entry.amount)));
 const amountDue=currencyAmount(petrol*data.station.rates[0]+diesel*data.station.rates[1]+lubesValue);
 const collectionTotal=total(payment)+advanceValue+otpValue;
 const shortage=currencyAmount(collectionTotal-amountDue);
 const ready=sales.filter(sale=>sale!==null&&sale>=0).length;
 const summaryMonths=Array.from(new Set([today().slice(0,7),...data.shifts.map(shift=>shift.date.slice(0,7))])).sort().reverse();
 const summaryRows=(shifts:Shift[])=>[
  ['Shift date','Approval status','Petrol litres','Diesel litres','Cash','UPI','Cards','Credit','Advances','OTP','Total collection','Amount to be received','Shortage amount','Expenses','Lubes'],
  ...shifts.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(shift=>{
   const [shiftPetrol,shiftDiesel]=fuelTotals(shift.readings);
   const received=total(shift.payment)+(shift.advanceAmount??0)+(shift.otpAmount??0);
   const due=shift.amountDue??currencyAmount(shiftPetrol*data.station.rates[0]+shiftDiesel*data.station.rates[1]+(shift.lubesAmount??0));
   return [displayDate(shift.date),shift.status,litres(shiftPetrol),litres(shiftDiesel),money(shift.payment[0]??0),money(shift.payment[1]??0),money(shift.payment[2]??0),money(shift.payment[3]??0),money(shift.advanceAmount??0),money(shift.otpAmount??0),money(received),money(due),money(currencyAmount(received-due)),money(shift.expenseAmount??0),money(shift.lubesAmount??0)];
  })
 ];
 const downloadSummary=(month?:string)=>{
  const shifts=month?data.shifts.filter(shift=>shift.date.startsWith(month)):data.shifts;
  downloadCsv(month?`duty-summary-${month}.csv`:'duty-summary-all.csv',summaryRows(shifts));
 };
 const update=(index:number,key:keyof Reading,value:string)=>setRows(current=>current.map((r,i)=>i===index?{...r,[key]:value}:r));

 async function submit(e:FormEvent){
  e.preventDefault();
  setError('');
  if(number(otpAmount)>0){setError('Save or clear the OTP payment before submitting.');return;}
  if(lubesRemark.trim()||number(lubesAmount)>0){setError('Save or clear the lubes entry before submitting.');return;}
  if(advanceRemark.trim()||number(advanceAmount)>0){setError('Save or clear the advance entry before submitting.');return;}
  if(expenseRemark.trim()||number(expenseAmount)>0){setError('Save or clear the expense entry before submitting.');return;}
  if(!bay||ready!==nozzles.length){setError('Complete all four nozzles. Closing must cover opening plus testing.');return;}
  if(payment[3]>0&&!savedCredits.length&&!fleetId){setError('Select the fleet account for this credit sale.');return;}
  const shift:Shift={id:shiftId.current??=crypto.randomUUID(),uid:profile.uid,email:profile.email,employeeId:profile.employeeId,bayId:bay.id,date:today(),status:'Pending',readings:rows,payment,fleetId:payment[3]>0?fleetId:'',amountDue,expenseAmount:expenseValue,expenseRemark:savedExpenses.map(entry=>entry.remark).join('; ').slice(0,200),expenseEntries:savedExpenses.map(entry=>({...entry})),advanceAmount:advanceValue,lubesAmount:lubesValue,lubesEntries:savedLubes.map(entry=>({...entry})),otpAmount:otpValue,otpEntries:savedOtp.map(entry=>({...entry})),upiEntries:savedUpis.map(entry=>({...entry})),advanceEntries:savedAdvances.map(entry=>({...entry})),creditEntries:savedCredits.map(entry=>({...entry})),cardEntries:savedCards.map(entry=>({...entry}))};
  setBusy(true);
  if(await mutate('submit',{shift})){
   setRows(blankReadings(4));setValues(['','','','']);setFleetId('');setExpenseAmount('');setExpenseRemark('');setAdvanceAmount('');setAdvanceRemark('');setLubesAmount('');setLubesRemark('');setOtpAmount('');setUpiAmount('');appliedCounts.current=[];shiftId.current=null;
  }
  setBusy(false);
 }

 return <div className="dsm">
  <section className="dsm-intro" aria-labelledby="dsm-title">
   <div className="dsm-intro-top">
    <div><h1 id="dsm-title">Duty Bay</h1><p>Record your nozzle readings and hand over shift collections.</p></div>
    <div className="dsm-download-actions">
     <button type="button" className="secondary" aria-expanded={showDownloads} aria-controls="dsm-download-options" onClick={()=>setShowDownloads(current=>!current)}><Download size={15}/>Download report</button>
    </div>
    <time dateTime={today()}><CalendarDays size={16}/>{displayDate(today())}</time>
   </div>
   <dl className="dsm-assignment">
    <div><MapPin size={19}/><span><dt>Station</dt><dd>{data.station.name}</dd></span></div>
    <div><IdCard size={19}/><span><dt>Employee name</dt><dd>{profile.name??profile.email}</dd></span></div>
    <div><IdCard size={19}/><span><dt>Employee ID</dt><dd className="numeric">{profile.employeeId}</dd></span></div>
    <div><Fuel size={19}/><span><dt>Assigned pump</dt><dd>{bay?.name??'Unassigned'}</dd></span></div>
   </dl>
  </section>
  {showDownloads&&<section id="dsm-download-options" className="dsm-report-page" aria-label="Download reports">
   <div className="dsm-report-page-card">
    <div className="dsm-report-page-heading"><div><span className="eyebrow">Duty Bay reports</span><h2>Download report</h2><p>Choose the duty summary you want to download.</p></div><button type="button" className="icon-button" aria-label="Close download reports" onClick={()=>setShowDownloads(false)}>×</button></div>
    <div className="dsm-report-options">
     <button type="button" className="secondary" onClick={()=>downloadSummary()}><Download size={16}/><span><strong>Download all duty summaries</strong><small>Complete detailed history</small></span></button>
     <div className="dsm-report-month"><label>Choose month<select aria-label="Summary month" value={summaryMonth} onChange={e=>setSummaryMonth(e.target.value)}>{summaryMonths.map(month=><option key={month} value={month}>{month}</option>)}</select></label><button type="button" className="secondary" onClick={()=>downloadSummary(summaryMonth)}><Download size={16}/><span><strong>Download monthly summary</strong><small>Detailed report for the selected month</small></span></button></div>
    </div>
   </div>
  </section>}

  {!bay?<div className="notice">Your account needs a complete duty bay assignment. Contact your manager.</div>:submittedToday?<section className="notice dsm-submitted-lock" aria-live="polite"><Check size={20}/><div><strong>Today’s handover has been submitted</strong><p>Your record is locked and has been sent to the manager for verification. You can track its status below.</p><span className={'status '+submittedToday.status.toLowerCase()}>{submittedToday.status}</span></div></section>:<form onSubmit={submit} className="dsm-form">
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

   <section className="panel dsm-receivable" aria-labelledby="receivable-title">
     <div className="dsm-section-header"><h2 id="receivable-title">Amount to be received</h2></div>
     <div className="dsm-receivable-columns">
      <div><span>Petrol</span><small>{litres(petrol)} L at {money(data.station.rates[0])} / L</small><strong>{money(currencyAmount(petrol*data.station.rates[0]))}</strong></div>
      <div><span>Diesel</span><small>{litres(diesel)} L at {money(data.station.rates[1])} / L</small><strong>{money(currencyAmount(diesel*data.station.rates[1]))}</strong></div>
      <div><span>Lubes</span><strong>{money(lubesValue)}</strong></div>
     </div>
     <div className="dsm-lubes-entry">
      <label>Lubes description<input value={lubesRemark} onChange={e=>setLubesRemark(e.target.value)} maxLength={200}/></label>
      <label>Amount<Num label="Lubes entry amount" value={lubesAmount} onChange={setLubesAmount}/></label>
      <button type="button" className="secondary" disabled={busy||!lubesRemark.trim()||number(lubesAmount)<=0} onClick={async()=>{const saved=await mutate('saveLubes',{entry:{id:crypto.randomUUID(),remark:lubesRemark.trim(),amount:currencyAmount(number(lubesAmount)),date:today()}});if(saved){setLubesRemark('');setLubesAmount('');}}}><Plus size={15}/>Save lubes entry</button>
     </div>
     {savedLubes.length>0&&<div className="dsm-credit-list">{savedLubes.map(entry=><div className="dsm-credit-entry" key={entry.id}><span><strong>{entry.remark}</strong></span><strong>{money(entry.amount)}</strong><button type="button" className="icon-button" aria-label={'Delete lubes entry for '+entry.remark} onClick={()=>void mutate('deleteLubes',{id:entry.id})}><Trash2 size={15}/></button></div>)}</div>}
     <div className="dsm-receivable-total"><span>Total amount to be received</span><strong>{money(amountDue)}</strong></div>
   </section>

   <section className="panel dsm-reconciliation" aria-labelledby="reconciliation-title">
    <div className="dsm-section-header"><div><h2 id="reconciliation-title">Collection reconciliation</h2><p>Compare the expected amount with the current collection.</p></div></div>
    <div className="dsm-reconciliation-list">
     <div><span>Amount to be received</span><strong>{money(amountDue)}</strong></div>
     <div><span>Total collection</span><strong>{money(collectionTotal)}</strong></div>
     <div className={shortage>0?'shortage':''}><span>Shortage</span><strong>{money(shortage)}</strong></div>
    </div>
    {error&&<p className="dsm-submit-error" role="alert">{error}</p>}
    <button className="primary dsm-submit" disabled={busy}><Send size={16}/>{busy?'Submitting…':'Submit handover'}</button>
   </section>

   <section className="panel dsm-payment-summary" aria-labelledby="payment-summary-title">
    <div className="dsm-section-header"><div><h2 id="payment-summary-title">Collection totals</h2><p>Current totals for this handover.</p></div></div>
    <div className="dsm-summary-totals">
     <button type="button" className="dsm-summary-total cash" aria-label="Open cash denominations" onClick={()=>{setCounts(denominations.map((_,index)=>appliedCounts.current[index]??''));dialog.current?.showModal();}}><span>Cash</span><strong>{money(payment[0])}</strong></button>
     <button type="button" className="dsm-summary-total" aria-label="Open UPI transactions" onClick={()=>upiDialog.current?.showModal()}><span>UPI</span><strong>{money(payment[1])}</strong></button>
     <button type="button" className="dsm-summary-total" aria-label="Open card transactions" onClick={()=>cardDialog.current?.showModal()}><span>Cards</span><strong>{money(payment[2])}</strong></button>
     <button type="button" className="dsm-summary-total" aria-label="Open creditor fuel sales" onClick={()=>creditDialog.current?.showModal()}><span>Credit</span><strong>{money(payment[3])}</strong></button>
     <button type="button" className="dsm-summary-total" aria-label="Open advances" onClick={()=>advanceDialog.current?.showModal()}><span>Advance</span><strong>{money(advanceValue)}</strong></button>
     <button type="button" className="dsm-summary-total" aria-label="Open expenses" onClick={()=>expenseDialog.current?.showModal()}><span>Expenses</span><strong>{money(expenseValue)}</strong></button>
     <button type="button" className="dsm-summary-total" onClick={()=>otpDialog.current?.showModal()}><span>OTP</span><strong>{money(otpValue)}</strong></button>
     <div className="all"><span>Total</span><strong>{money(collectionTotal+expenseValue)}</strong></div>
    </div>
   </section>

   <section className="panel dsm-payments dsm-payment-entry" aria-labelledby="payments-title">
    <div className="dsm-section-header"><div><h2 id="payments-title">Payment handover</h2><p>Enter the combined collections for this pump.</p></div></div>
    <div className="dsm-collected"><span>Total collected</span><strong>{money(collectionTotal)}</strong></div>
    {error&&<p className="dsm-submit-error" role="alert">{error}</p>}
    <button className="primary dsm-submit" disabled={busy}><Send size={16}/>{busy?'Submitting…':'Submit handover'}</button>
   </section>
  </form>}

  <section className="panel dsm-history" aria-labelledby="history-title">
   <div className="dsm-section-header"><div><h2 id="history-title"><History size={20}/> My handovers</h2><p>Track the verification status of your submitted shifts.</p></div></div>
   {data.shifts.length?<div className="table-scroll"><table><thead><tr><th>Shift date</th><th>Petrol</th><th>Diesel</th><th>Payments</th><th>Shortage amount</th><th>Approval status</th></tr></thead><tbody>{data.shifts.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt??0)-(a.createdAt??0)).map(s=>{const received=total(s.payment)+(s.advanceAmount??0)+(s.otpAmount??0);const [shiftPetrol,shiftDiesel]=fuelTotals(s.readings);const due=s.amountDue??currencyAmount(shiftPetrol*data.station.rates[0]+shiftDiesel*data.station.rates[1]+(s.lubesAmount??0));return <tr key={s.id}><th>{displayDate(s.date)}</th><td>{litres(shiftPetrol)} L</td><td>{litres(shiftDiesel)} L</td><td>{money(received)}</td><td>{money(currencyAmount(received-due))}</td><td><span className={'status '+s.status.toLowerCase()}>{s.status}</span></td></tr>})}</tbody></table></div>:<div className="dsm-history-empty"><ClipboardList size={22}/><div><strong>No handovers yet</strong><p>Your submitted shifts will appear here.</p></div></div>}
  </section>

  <dialog className="dsm-cash-dialog" aria-labelledby="expense-title" ref={expenseDialog} onClick={e=>{if(e.target===e.currentTarget)expenseDialog.current?.close();}}>
   <div className="dialog-heading"><h2 id="expense-title">Expenses</h2><button type="button" className="icon-button" aria-label="Close expenses" onClick={()=>expenseDialog.current?.close()}><X size={20}/></button></div>
    <div className="dsm-credit-record dsm-expense-record">
     <div className="dsm-credit-header"><strong>Expenses</strong><small>Save each expense deducted from this handover.</small></div>
     <div className="dsm-expense-fields">
      <label>Remark<input value={expenseRemark} onChange={e=>setExpenseRemark(e.target.value)} placeholder="Expense remark" maxLength={200}/></label>
      <label>Amount (₹)<Num label="Expense amount" value={expenseAmount} onChange={setExpenseAmount}/></label>
     </div>
     <button type="button" className="secondary dsm-save-credit" disabled={busy||!expenseRemark.trim()||expenseInputValue<=0} onClick={async()=>{
      const saved=await mutate('saveExpense',{entry:{id:crypto.randomUUID(),uid:profile.uid,remark:expenseRemark.trim(),amount:expenseInputValue,date:today(),createdAt:Date.now()}});
      if(saved){setExpenseRemark('');setExpenseAmount('');}
     }}><Plus size={15}/>Save expense entry</button>
     {savedExpenses.length?<div className="dsm-credit-list">{savedExpenses.map(entry=><div className="dsm-credit-entry" key={entry.id}><span><strong>{entry.remark}</strong><small>Saved until shift submission</small></span><strong>{money(entry.amount)}</strong><button type="button" className="icon-button" aria-label={'Delete expense entry for '+entry.remark} onClick={()=>void mutate('deleteExpense',{id:entry.id})}><Trash2 size={15}/></button></div>)}</div>:<p className="dsm-credit-empty">No saved expense entries.</p>}
    </div>
   <div className="dialog-footer"><strong>Total: {money(expenseValue)}</strong><button type="button" className="primary" onClick={()=>expenseDialog.current?.close()}>Done</button></div>
  </dialog>

  <dialog className="dsm-cash-dialog" aria-labelledby="advance-title" ref={advanceDialog} onClick={e=>{if(e.target===e.currentTarget)advanceDialog.current?.close();}}>
   <div className="dialog-heading"><h2 id="advance-title">Advances</h2><button type="button" className="icon-button" aria-label="Close advances" onClick={()=>advanceDialog.current?.close()}><X size={20}/></button></div>
    <div className="dsm-credit-record dsm-expense-record">
     <div className="dsm-credit-header"><strong>Advances</strong><small>Save each advance collected for this handover.</small></div>
     <div className="dsm-expense-fields">
      <label>Remark<input value={advanceRemark} onChange={e=>setAdvanceRemark(e.target.value)} placeholder="Advance remark" maxLength={200}/></label>
      <label>Amount (₹)<Num label="Advance amount" value={advanceAmount} onChange={setAdvanceAmount}/></label>
     </div>
     <button type="button" className="secondary dsm-save-credit" disabled={busy||!advanceRemark.trim()||advanceInputValue<=0} onClick={async()=>{
      const saved=await mutate('saveAdvance',{entry:{id:crypto.randomUUID(),uid:profile.uid,remark:advanceRemark.trim(),amount:advanceInputValue,date:today(),createdAt:Date.now()}});
      if(saved){setAdvanceRemark('');setAdvanceAmount('');}
     }}><Plus size={15}/>Save advance entry</button>
     {savedAdvances.length?<div className="dsm-credit-list">{savedAdvances.map(entry=><div className="dsm-credit-entry" key={entry.id}><span><strong>{entry.remark}</strong><small>Saved until shift submission</small></span><strong>{money(entry.amount)}</strong><button type="button" className="icon-button" aria-label={'Delete advance entry for '+entry.remark} onClick={()=>void mutate('deleteAdvance',{id:entry.id})}><Trash2 size={15}/></button></div>)}</div>:<p className="dsm-credit-empty">No saved advance entries.</p>}
    </div>
   <div className="dialog-footer"><strong>Total: {money(advanceValue)}</strong><button type="button" className="primary" onClick={()=>advanceDialog.current?.close()}>Done</button></div>
  </dialog>

  <dialog className="dsm-cash-dialog" aria-labelledby="card-title" ref={cardDialog} onClick={e=>{if(e.target===e.currentTarget)cardDialog.current?.close();}}>
   <div className="dialog-heading"><h2 id="card-title">Card transactions</h2><button type="button" className="icon-button" aria-label="Close card transactions" onClick={()=>cardDialog.current?.close()}><X size={20}/></button></div>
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
   <div className="dialog-footer"><strong>Total: {money(cardTotal)}</strong><button type="button" className="primary" onClick={()=>cardDialog.current?.close()}>Done</button></div>
  </dialog>

  <dialog className="dsm-cash-dialog" aria-labelledby="upi-title" ref={upiDialog} onClick={e=>{if(e.target===e.currentTarget)upiDialog.current?.close();}}>
   <div className="dialog-heading"><h2 id="upi-title">UPI transactions</h2><button type="button" className="icon-button" aria-label="Close UPI transactions" onClick={()=>upiDialog.current?.close()}><X size={20}/></button></div>
    <div className="dsm-credit-record dsm-card-record">
     <div className="dsm-credit-header"><strong>UPI transactions</strong><small>Record each UPI payment; saved transactions join the shift on submission.</small></div>
     <div className="dsm-card-fields">
      <label>Amount (₹)<Num label="UPI transaction amount" value={upiAmount} onChange={setUpiAmount}/></label>
     </div>
    <button type="button" className="secondary dsm-save-credit" disabled={busy||upiAmountValue<=0} onClick={async()=>{
     const saved=await mutate('saveUpi',{entry:{id:crypto.randomUUID(),uid:profile.uid,amount:upiAmountValue,date:today(),createdAt:Date.now()}});
     if(saved)setUpiAmount('');
     }}><Plus size={15}/>Save UPI transaction</button>
    {savedUpis.length?<div className="dsm-credit-list">{savedUpis.map((entry,index)=><div className="dsm-credit-entry" key={entry.id}><span><strong>UPI payment {index+1}</strong><small>Saved until shift submission</small></span><strong>{money(entry.amount)}</strong><button type="button" className="icon-button" aria-label={'Delete UPI payment '+(index+1)} onClick={()=>void mutate('deleteUpi',{id:entry.id})}><Trash2 size={15}/></button></div>)}</div>:<p className="dsm-credit-empty">No saved UPI transactions.</p>}
    </div>
   <div className="dialog-footer"><strong>Total: {money(upiTotal)}</strong><button type="button" className="primary" onClick={()=>upiDialog.current?.close()}>Done</button></div>
  </dialog>

  <dialog className="dsm-cash-dialog" aria-labelledby="credit-title" ref={creditDialog} onClick={e=>{if(e.target===e.currentTarget)creditDialog.current?.close();}}>
   <div className="dialog-heading"><h2 id="credit-title">Creditor fuel sales</h2><button type="button" className="icon-button" aria-label="Close creditor fuel sales" onClick={()=>creditDialog.current?.close()}><X size={20}/></button></div>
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
   <div className="dialog-footer"><strong>Total: {money(creditTotal)}</strong><button type="button" className="primary" onClick={()=>creditDialog.current?.close()}>Done</button></div>
  </dialog>

  <dialog className="dsm-cash-dialog" aria-labelledby="otp-title" ref={otpDialog} onClick={e=>{if(e.target===e.currentTarget)otpDialog.current?.close();}}>
   <div className="dialog-heading"><div><h2 id="otp-title">OTP payments</h2><p>Save each OTP payment separately.</p></div><button type="button" className="icon-button" aria-label="Close OTP payments" onClick={()=>otpDialog.current?.close()}><X size={20}/></button></div>
   <label>Amount<Num label="OTP payment amount" value={otpAmount} onChange={setOtpAmount}/></label>
   <button type="button" className="secondary dsm-save-credit" disabled={busy||number(otpAmount)<=0} onClick={async()=>{const saved=await mutate('saveOtp',{entry:{id:crypto.randomUUID(),remark:'OTP payment',amount:currencyAmount(number(otpAmount)),date:today()}});if(saved)setOtpAmount('');}}><Plus size={15}/>Save OTP payment</button>
   {savedOtp.length?<div className="dsm-credit-list">{savedOtp.map((entry,index)=><div className="dsm-credit-entry" key={entry.id}><span><strong>OTP payment {index+1}</strong></span><strong>{money(entry.amount)}</strong><button type="button" className="icon-button" aria-label={'Delete OTP payment '+(index+1)} onClick={()=>void mutate('deleteOtp',{id:entry.id})}><Trash2 size={15}/></button></div>)}</div>:<p className="dsm-credit-empty">No saved OTP payments.</p>}
   <div className="dialog-footer"><strong>Total: {money(otpValue)}</strong><button type="button" className="primary" onClick={()=>otpDialog.current?.close()}>Done</button></div>
  </dialog>

  <dialog className="dsm-cash-dialog" aria-labelledby="cash-title" ref={dialog} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
    <form onSubmit={e=>{e.preventDefault();appliedCounts.current=[...counts];setValues(current=>current.map((value,index)=>index===0?String(cash):value));dialog.current?.close();}}>
    <div className="dialog-heading"><div><h2 id="cash-title">Cash denominations</h2><p>Enter the count first, then apply the total.</p></div><button type="button" className="icon-button" aria-label="Close cash denominations" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
    <table><thead><tr><th>Denomination</th><th>Count</th><th>Subtotal</th></tr></thead><tbody>{denominations.map((denom,i)=><tr key={denom}><th>₹{denom}</th><td><Num label={'₹'+denom+' count'} value={counts[i]} integer onChange={v=>setCounts(current=>current.map((count,j)=>i===j?v:count))}/></td><td>{money(number(counts[i])*denom)}</td></tr>)}</tbody></table>
    <div className="dialog-footer"><div className="dsm-dialog-total"><span>Cash total</span><strong>{money(cash)}</strong></div><button className="primary">Apply cash total</button></div>
   </form>
  </dialog>
 </div>;
}

