import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';

initializeApp();
const db=getFirestore();
const nozzles=['petrol-1','petrol-2','diesel-1','diesel-2'];
const fuels=['petrol','diesel'];
const roles=['admin','manager','dsm'];
const round=value=>Math.round((value+Number.EPSILON)*1000)/1000;
const roundMoney=value=>Math.round((value+Number.EPSILON)*100)/100;
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
function fail(code,message){throw new HttpsError(code,message);}
function requireThat(condition,message,code='invalid-argument'){if(!condition)fail(code,message);}
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
const text=(value,max=200)=>typeof value==='string'&&value.length<=max&&value.trim().length>0;
const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const amount=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e12;
const amountString=value=>typeof value==='string'&&value.length<=24&&(value===''||(/^\d*\.?\d+(?:e[+-]?\d+)?$/i.test(value)&&amount(Number(value))));
const numbers=(values,size)=>Array.isArray(values)&&values.length===size&&values.every(amount);
const strings=(values,size,max)=>Array.isArray(values)&&values.length===size&&values.every(v=>typeof v==='string'&&v.length<=max);
const complete=bay=>bay?.nozzleIds?.join()===nozzles.join()&&[1,2].includes(bay.pump);
function readings(values,size,required){
 requireThat(Array.isArray(values)&&values.length===size,'Supply the expected nozzle readings.');
 return values.map(row=>{
  requireThat(row&&['opening','closing','testing'].every(key=>amountString(row[key])),'Enter valid non-negative readings.');
  const {opening,closing,testing}=row;
  requireThat(!required||(opening!==''&&closing!==''),'Enter opening and closing readings for every nozzle.');
  requireThat(opening===''||closing===''||round(+closing- +opening- +testing)>=0,'Closing must cover opening plus testing.');
  return {opening,closing,testing};
 });
}
function shiftTotals(rows){
 return fuels.map((fuel,index)=>round(rows.slice(index*2,index*2+2).reduce((sum,row)=>sum+round(+row.closing- +row.opening- +row.testing),0)));
}
function rowFields(table,row){
 requireThat(row&&id(row.id)&&text(row.name)&&amount(row.amount),'Enter a valid name and amount.');
 const value={name:row.name.trim(),amount:row.amount};
 if(table==='dutyBays'){
  requireThat(complete(row)&&row.id==='pump-'+row.pump,'Supply all four canonical nozzles for Pump 1 or Pump 2.');
  return {...value,pump:row.pump,nozzleIds:nozzles};
 }
 if(table==='tanks'||table==='deliveries'){
  requireThat(fuels.includes(row.fuel),'Select a valid fuel.');
  if(table==='tanks')requireThat(row.id===row.fuel,'Tank ID must match its fuel.');
  value.fuel=row.fuel;
 }
 if(table==='expenses'||table==='deliveries'){
  requireThat(date(row.date),'Enter a valid date.');
  value.date=row.date;
 }
 return value;
}
function recordFields(record){
 requireThat(record&&date(record.date)&&record.id===record.date,'Daily record ID must match its date.');
 requireThat(typeof record.station==='string'&&record.station.length<=200&&typeof record.staff==='string'&&record.staff.length<=2000&&typeof record.remarks==='string'&&record.remarks.length<=4000,'Station, shift or remarks exceed the allowed length.');
 requireThat(numbers(record.rates,2)&&numbers(record.payment,6)&&amount(record.expenses)&&strings(record.signoffs,3,200),'Supply valid rates, collections, expenses and sign-offs.');
 requireThat(Array.isArray(record.stock)&&record.stock.length===2&&record.stock.every(row=>strings(row,3,24)&&row.every(amountString)),'Supply valid tank readings.');
 requireThat(typeof record.finalized==='boolean'&&(!record.finalized||(text(record.station)&&record.rates.every(rate=>rate>0))),'Enter a station and both fuel rates before finalizing.');
 return {date:record.date,station:record.station,staff:record.staff,rates:record.rates,readings:readings(record.readings,8,false),payment:record.payment,stock:record.stock.map(([opening,purchases,actual])=>({opening,purchases,actual})),expenses:record.expenses,remarks:record.remarks,signoffs:record.signoffs,finalized:record.finalized};
}
function attendanceRecords(records){
 requireThat(Array.isArray(records)&&records.length>0&&records.length<=366,'Supply at least one attendance date.');
 return records.map(record=>{
  requireThat(record&&date(record.id)&&record.id===record.date&&Array.isArray(record.entries),'Supply valid attendance records.');
  requireThat(record.entries.length<=200,'Too many staff entries for one attendance date.');
  const entries=record.entries.map(entry=>{
   requireThat(entry&&id(entry.uid)&&text(entry.employeeId,40)&&text(entry.email,320)&&entry.status==='Present','Supply valid attendance staff.');
   return {uid:entry.uid,employeeId:entry.employeeId.trim(),email:entry.email.trim().toLowerCase(),status:'Present'};
  });
  return {date:record.date,entries};
 });
}
export const stationAction=onCall(async request=>{
 const token=request.auth?.token;
 requireThat(token?.email_verified&&typeof token.email==='string','Verify your email and sign in.','unauthenticated');
 const uid=request.auth.uid;
 const p=request.data;
 requireThat(p&&typeof p.action==='string','Choose an operation.');
 let target;
 if(p.action==='staff'){
  requireThat(typeof p.email==='string'&&text(p.employeeId,40)&&['manager','dsm'].includes(p.role),'Provide a staff email, employee ID and role.');
  // Check ownership before looking up an Authentication account.
  const owner=(await db.doc('profiles/'+uid).get()).data();
  requireThat(owner?.role==='admin'&&owner.email===token.email&&id(owner.stationId),'Owner access required.','permission-denied');
  try{target=await getAuth().getUserByEmail(p.email.trim().toLowerCase());}
  catch(error){if(error.code==='auth/user-not-found')fail('not-found','Create the staff account in Firebase Authentication first.');throw error;}
  requireThat(!target.disabled,'This Authentication account is disabled.');
 }
 return db.runTransaction(async tx=>{
  const actor=(await tx.get(db.doc('profiles/'+uid))).data();
  requireThat(actor&&id(actor.stationId)&&roles.includes(actor.role)&&actor.email===token.email&&text(actor.employeeId,40),'This account has no station access.','permission-denied');
  const station=db.doc('stations/'+actor.stationId);
  const stationSnapshot=await tx.get(station);
  requireThat(stationSnapshot.exists,'This station is unavailable.','not-found');
  const stationData=stationSnapshot.data();
  const ref=(table,key)=>station.collection(table).doc(key);
  if(p.action==='submit'){
   requireThat(actor.role==='dsm'&&id(actor.bayId),'A DSM with an assigned duty bay is required.','permission-denied');
   const shift=p.shift;
   requireThat(shift&&id(shift.id)&&numbers(shift.payment,4),'Supply valid handover payments.');
    const lubesAmount=shift.lubesAmount??0;
    requireThat(amount(lubesAmount)&&lubesAmount===roundMoney(lubesAmount),'Supply a valid lubes amount.');
    const otpAmount=shift.otpAmount??0;
    requireThat(amount(otpAmount)&&otpAmount===roundMoney(otpAmount),'Supply a valid OTP amount.');
    const expenseAmount=shift.expenseAmount??0;
    requireThat(amount(expenseAmount)&&expenseAmount>=0&&typeof (shift.expenseRemark??'')==='string'&&shift.expenseRemark.length<=200,'Supply a valid expense amount and remark.');
   const shiftRef=ref('shifts',shift.id);
   const previous=await tx.get(shiftRef);
   if(previous.exists){requireThat(previous.data().uid===uid,'This handover ID is already used.','already-exists');return {ok:true};}
   const bay=(await tx.get(ref('dutyBays',actor.bayId))).data();
   requireThat(complete(bay),'Your assigned duty bay is incomplete.','failed-precondition');
   const clean=readings(shift.readings,4,true);
   const fleetId=shift.payment[3]>0?shift.fleetId:'';
   const otpDraftIds=Array.isArray(shift.otpEntries)?shift.otpEntries.map(entry=>entry?.id):[];
   requireThat(otpDraftIds.length<=100&&otpDraftIds.every(id)&&new Set(otpDraftIds).size===otpDraftIds.length,'Invalid saved OTP payments.');
   const otpDrafts=await Promise.all(otpDraftIds.map(entryId=>tx.get(ref('otpEntries',entryId))));
   const otpEntries=otpDrafts.map(snapshot=>{const entry=snapshot.data();requireThat(snapshot.exists&&entry.uid===uid&&entry.date===day(),'A saved OTP payment is unavailable.','permission-denied');return {...entry,id:snapshot.id,uid};});
   requireThat(otpAmount===roundMoney(otpEntries.reduce((sum,entry)=>sum+entry.amount,0)),'OTP total does not match saved payments.');
   const lubesDraftIds=Array.isArray(shift.lubesEntries)?shift.lubesEntries.map(entry=>entry?.id):[];
   requireThat(lubesDraftIds.length<=100&&lubesDraftIds.every(id)&&new Set(lubesDraftIds).size===lubesDraftIds.length,'Invalid saved lubes entries.');
   const lubesDrafts=await Promise.all(lubesDraftIds.map(entryId=>tx.get(ref('lubesEntries',entryId))));
   const lubesEntries=lubesDrafts.map(snapshot=>{const entry=snapshot.data();requireThat(snapshot.exists&&entry.uid===uid&&entry.date===day(),'A saved lubes entry is unavailable.','permission-denied');return {...entry,id:snapshot.id,uid};});
   requireThat(lubesAmount===roundMoney(lubesEntries.reduce((sum,entry)=>sum+entry.amount,0)),'Lubes total does not match saved entries.');
   const advanceDraftIds=Array.isArray(shift.advanceEntries)?shift.advanceEntries.map(entry=>entry?.id):[];
   requireThat(advanceDraftIds.length<=100&&advanceDraftIds.every(id)&&new Set(advanceDraftIds).size===advanceDraftIds.length,'Invalid saved advances.');
   const advanceDrafts=await Promise.all(advanceDraftIds.map(entryId=>tx.get(ref('advanceEntries',entryId))));
   const advanceEntries=advanceDrafts.map(snapshot=>{const entry=snapshot.data();requireThat(snapshot.exists&&entry.uid===uid&&entry.date===day(),'A saved advance is unavailable.','permission-denied');return {...entry,id:snapshot.id,uid};});
   const advanceAmount=roundMoney(advanceEntries.reduce((sum,entry)=>sum+entry.amount,0));
   requireThat((shift.advanceAmount??0)===advanceAmount,'Advance total does not match saved entries.');
   const expenseDraftIds=Array.isArray(shift.expenseEntries)?shift.expenseEntries.map(entry=>entry?.id):[];
   requireThat(expenseDraftIds.length<=100&&expenseDraftIds.every(id)&&new Set(expenseDraftIds).size===expenseDraftIds.length,'Invalid saved expenses.');
   const expenseDrafts=await Promise.all(expenseDraftIds.map(entryId=>tx.get(ref('expenseEntries',entryId))));
   const expenseEntries=expenseDrafts.map(snapshot=>{const entry=snapshot.data();requireThat(snapshot.exists&&entry.uid===uid&&entry.date===day(),'A saved expense is unavailable.','permission-denied');return {...entry,id:snapshot.id,uid};});
   requireThat(!expenseEntries.length||expenseAmount===roundMoney(expenseEntries.reduce((sum,entry)=>sum+entry.amount,0)),'Expense total does not match saved entries.');
   const creditDraftIds=Array.isArray(shift.creditEntries)?shift.creditEntries.map(entry=>entry?.id):[];
   const cardDraftIds=Array.isArray(shift.cardEntries)?shift.cardEntries.map(entry=>entry?.id):[];
   const upiDraftIds=Array.isArray(shift.upiEntries)?shift.upiEntries.map(entry=>entry?.id):[];
   requireThat(creditDraftIds.length<=100&&creditDraftIds.every(id)&&new Set(creditDraftIds).size===creditDraftIds.length,'Invalid saved credit entries.');
   requireThat(cardDraftIds.length<=100&&cardDraftIds.every(id)&&new Set(cardDraftIds).size===cardDraftIds.length,'Invalid saved card transactions.');
   requireThat(upiDraftIds.length<=100&&upiDraftIds.every(id)&&new Set(upiDraftIds).size===upiDraftIds.length,'Invalid saved UPI transactions.');
   const creditDrafts=await Promise.all(creditDraftIds.map(entryId=>tx.get(ref('creditEntries',entryId))));
   const cardDrafts=await Promise.all(cardDraftIds.map(entryId=>tx.get(ref('cardEntries',entryId))));
   const upiDrafts=await Promise.all(upiDraftIds.map(entryId=>tx.get(ref('upiEntries',entryId))));
   const creditEntries=creditDrafts.map((snapshot,index)=>{
     const entry=snapshot.data();
     requireThat(snapshot.exists&&entry.uid===uid&&entry.date===day(),'A saved credit entry is unavailable.','permission-denied');
     requireThat(shift.creditEntries[index].uid===uid&&shift.creditEntries[index].amount===entry.amount&&shift.creditEntries[index].fleetId===entry.fleetId,'A saved credit entry was changed.','permission-denied');
     requireThat(['petrol','diesel'].includes(entry.fuel)&&amount(entry.litres)&&entry.litres>0&&amount(entry.rate)&&amount(entry.amount)&&entry.amount===roundMoney(entry.litres*entry.rate),'A saved credit amount does not match its saved fuel rate.');
     return {...entry,id:snapshot.id,uid,creditor:entry.creditor.trim()};
   });
   const cardEntries=cardDrafts.map((snapshot,index)=>{
     const entry=snapshot.data();
     requireThat(snapshot.exists&&entry.uid===uid&&entry.date===day(),'A saved card transaction is unavailable.','permission-denied');
     requireThat(shift.cardEntries[index].uid===uid&&shift.cardEntries[index].amount===entry.amount,'A saved card transaction was changed.','permission-denied');
     return {...entry,id:snapshot.id,uid};
   });
   const upiEntries=upiDrafts.map((snapshot,index)=>{
     const entry=snapshot.data();
     requireThat(snapshot.exists&&entry.uid===uid&&entry.date===day(),'A saved UPI transaction is unavailable.','permission-denied');
     requireThat(shift.upiEntries[index].uid===uid&&shift.upiEntries[index].amount===entry.amount,'A saved UPI transaction was changed.','permission-denied');
     return {...entry,id:snapshot.id,uid};
   });
   for(const entry of creditEntries)requireThat((await tx.get(ref('fleetAccounts',entry.fleetId))).exists,'A saved credit account is unavailable.');
   const creditTotal=roundMoney(creditEntries.reduce((sum,entry)=>sum+entry.amount,0));
   const cardTotal=roundMoney(cardEntries.reduce((sum,entry)=>sum+entry.amount,0));
   const upiTotal=roundMoney(upiEntries.reduce((sum,entry)=>sum+entry.amount,0));
   requireThat(!creditEntries.length||shift.payment[3]===creditTotal,'Credit payment total does not match saved entries.');
   requireThat(!cardEntries.length||shift.payment[2]===cardTotal,'Card payment total does not match saved transactions.');
   requireThat(!upiEntries.length||shift.payment[1]===upiTotal,'UPI payment total does not match saved transactions.');
   if(shift.payment[3]>0&&!creditEntries.length)requireThat(id(fleetId)&&(await tx.get(ref('fleetAccounts',fleetId))).exists,'Select a valid fleet account.');
    tx.create(shiftRef,{uid,email:actor.email,employeeId:actor.employeeId,bayId:actor.bayId,pump:bay.pump,date:day(),createdAt:Date.now(),status:'Pending',readings:clean,nozzleIds:nozzles,payment:[shift.payment[0],upiEntries.length?upiTotal:shift.payment[1],cardEntries.length?cardTotal:shift.payment[2],creditEntries.length?creditTotal:shift.payment[3]],fleetId,amountDue:shift.amountDue,expenseAmount,expenseRemark:shift.expenseRemark.trim(),expenseEntries,advanceEntries,advanceAmount,lubesAmount,lubesEntries,otpAmount,otpEntries,upiEntries,creditEntries,cardEntries});
   otpDraftIds.forEach(entryId=>tx.delete(ref('otpEntries',entryId)));
   lubesDraftIds.forEach(entryId=>tx.delete(ref('lubesEntries',entryId)));
   advanceDraftIds.forEach(entryId=>tx.delete(ref('advanceEntries',entryId)));
   expenseDraftIds.forEach(entryId=>tx.delete(ref('expenseEntries',entryId)));
   creditDraftIds.forEach(entryId=>tx.delete(ref('creditEntries',entryId)));
   cardDraftIds.forEach(entryId=>tx.delete(ref('cardEntries',entryId)));
   upiDraftIds.forEach(entryId=>tx.delete(ref('upiEntries',entryId)));
   return {ok:true};
  }
  if(p.action==='saveExpense'||p.action==='deleteExpense'){
   requireThat(actor.role==='dsm','Only a DSM can manage expenses.','permission-denied');
   if(p.action==='saveExpense'){
    const entry=p.entry;
    requireThat(entry&&id(entry.id)&&text(entry.remark,200)&&amount(entry.amount)&&entry.amount>0&&entry.amount===roundMoney(entry.amount)&&entry.date===day(),'Enter a valid expense remark and amount.');
    tx.create(ref('expenseEntries',entry.id),{uid,remark:entry.remark.trim(),amount:entry.amount,date:day(),createdAt:Date.now()});
   }else{
    requireThat(id(p.id),'Choose an expense entry.');
    const expenseRef=ref('expenseEntries',p.id);
    const entry=(await tx.get(expenseRef)).data();
    requireThat(entry?.uid===uid,'This expense is not available.','permission-denied');
    tx.delete(expenseRef);
   }
   return {ok:true};
  }
  if(p.action==='saveAdvance'||p.action==='deleteAdvance'){
   requireThat(actor.role==='dsm','Only a DSM can manage advances.','permission-denied');
   if(p.action==='saveAdvance'){
    const entry=p.entry;
    requireThat(entry&&id(entry.id)&&text(entry.remark,200)&&amount(entry.amount)&&entry.amount>0&&entry.amount===roundMoney(entry.amount)&&entry.date===day(),'Enter a valid advance remark and amount.');
    tx.create(ref('advanceEntries',entry.id),{uid,remark:entry.remark.trim(),amount:entry.amount,date:day(),createdAt:Date.now()});
   }else{
    requireThat(id(p.id),'Choose an advance entry.');
    const advanceRef=ref('advanceEntries',p.id);
    const entry=(await tx.get(advanceRef)).data();
    requireThat(entry?.uid===uid,'This advance is not available.','permission-denied');
    tx.delete(advanceRef);
   }
   return {ok:true};
  }
  if(p.action==='saveLubes'||p.action==='deleteLubes'){
   requireThat(actor.role==='dsm','Only a DSM can manage lubess.','permission-denied');
   if(p.action==='saveLubes'){
    const entry=p.entry;
    requireThat(entry&&id(entry.id)&&text(entry.remark,200)&&amount(entry.amount)&&entry.amount>0&&entry.amount===roundMoney(entry.amount)&&entry.date===day(),'Enter a valid lubes remark and amount.');
    tx.create(ref('lubesEntries',entry.id),{uid,remark:entry.remark.trim(),amount:entry.amount,date:day(),createdAt:Date.now()});
   }else{
    requireThat(id(p.id),'Choose an lubes entry.');
    const lubesRef=ref('lubesEntries',p.id);
    const entry=(await tx.get(lubesRef)).data();
    requireThat(entry?.uid===uid,'This lubes is not available.','permission-denied');
    tx.delete(lubesRef);
   }
   return {ok:true};
  }
  if(p.action==='saveOtp'||p.action==='deleteOtp'){
   requireThat(actor.role==='dsm','Only a DSM can manage otps.','permission-denied');
   if(p.action==='saveOtp'){
    const entry=p.entry;
    requireThat(entry&&id(entry.id)&&text(entry.remark,200)&&amount(entry.amount)&&entry.amount>0&&entry.amount===roundMoney(entry.amount)&&entry.date===day(),'Enter a valid otp remark and amount.');
    tx.create(ref('otpEntries',entry.id),{uid,remark:entry.remark.trim(),amount:entry.amount,date:day(),createdAt:Date.now()});
   }else{
    requireThat(id(p.id),'Choose an otp entry.');
    const otpRef=ref('otpEntries',p.id);
    const entry=(await tx.get(otpRef)).data();
    requireThat(entry?.uid===uid,'This otp is not available.','permission-denied');
    tx.delete(otpRef);
   }
   return {ok:true};
  }
  if(p.action==='saveCredit'||p.action==='deleteCredit'||p.action==='saveCard'||p.action==='deleteCard'||p.action==='saveUpi'||p.action==='deleteUpi'){
    requireThat(actor.role==='dsm','Only a DSM can manage credit entries.','permission-denied');
     const credit=p.action==='saveCredit';
     const collection=credit?'creditEntries':p.action.includes('Upi')?'upiEntries':'cardEntries';
     if(p.action==='saveCredit'||p.action==='saveCard'||p.action==='saveUpi'){
     const entry=p.entry;
      requireThat(entry&&id(entry.id)&&amount(entry.amount)&&entry.amount>0&&date(entry.date),'Enter valid transaction details.');
      if(credit){
       requireThat(id(entry.fleetId)&&text(entry.creditor)&&['petrol','diesel'].includes(entry.fuel)&&amount(entry.litres)&&entry.litres>0,'Enter valid credit entry details.');
       const rate=stationData.rates?.[entry.fuel==='petrol'?0:1];
       requireThat(amount(rate)&&entry.amount===roundMoney(entry.litres*rate),'Credit amount must match the configured fuel rate.');
       requireThat((await tx.get(ref('fleetAccounts',entry.fleetId))).exists,'Select a valid credit account.');
       tx.create(ref(collection,entry.id),{uid,email:actor.email,employeeId:actor.employeeId,fleetId:entry.fleetId,creditor:entry.creditor.trim(),fuel:entry.fuel,litres:entry.litres,rate,amount:entry.amount,date:entry.date,createdAt:Date.now()});
      }else{
       requireThat(entry.amount===roundMoney(entry.amount),credit?'':'Transaction amount must use up to two decimal places.');
       tx.create(ref(collection,entry.id),{uid,email:actor.email,employeeId:actor.employeeId,amount:entry.amount,date:entry.date,createdAt:Date.now()});
      }
    }else{
     requireThat(id(p.id),'Choose a credit entry.');
     const creditRef=ref(collection,p.id);
     const entry=(await tx.get(creditRef)).data();
     requireThat(entry?.uid===uid,'This credit entry is not available.','permission-denied');
     tx.delete(creditRef);
    }
    return {ok:true};
  }
  requireThat(actor.role==='admin'||actor.role==='manager','Supervisor access required.','permission-denied');
  const admin=actor.role==='admin';
  switch(p.action){
   case 'post': {
    requireThat(id(p.id)&&typeof p.reverse==='boolean','Choose a shift and action.');
    requireThat(!p.reverse||admin,'Owner access required for reversal.','permission-denied');
    const shiftRef=ref('shifts',p.id);
    const shift=(await tx.get(shiftRef)).data();
    requireThat(shift?.status===(p.reverse?'Approved':'Pending'),'This shift has already been posted, reversed or is unavailable.','failed-precondition');
    const amounts=shiftTotals(readings(shift.readings,4,true));
    const tanks=await Promise.all(fuels.map(fuel=>tx.get(ref('tanks',fuel))));
    const creditEntries=Array.isArray(shift.creditEntries)?shift.creditEntries:[];
    const fleetIds=creditEntries.length?creditEntries.map(entry=>entry.fleetId):(shift.payment[3]>0?[shift.fleetId]:[]);
    const fleets=await Promise.all([...new Set(fleetIds)].map(fleetId=>tx.get(ref('fleetAccounts',fleetId))));
    requireThat(tanks.every(t=>t.exists)&&fleets.every(f=>f.exists),'A tank or fleet account is missing.','failed-precondition');
    tanks.forEach((tank,i)=>{
     const stock=round(tank.data().amount+(p.reverse?1:-1)*amounts[i]);
     requireThat(amount(stock),'Insufficient tank stock.','failed-precondition');
     tx.update(tank.ref,{amount:stock});
    });
    if(creditEntries.length){
     fleets.forEach(fleet=>{
      const credit=creditEntries.filter(entry=>entry.fleetId===fleet.id).reduce((sum,entry)=>sum+entry.amount,0);
      if(credit)tx.update(fleet.ref,{amount:round(fleet.data().amount+(p.reverse?-1:1)*credit)});
     });
    }else if(shift.payment[3]>0&&fleets[0])tx.update(fleets[0].ref,{amount:round(fleets[0].data().amount+(p.reverse?-1:1)*shift.payment[3])});
    tx.update(shiftRef,{status:p.reverse?'Reversed':'Approved',verifiedBy:uid,verifiedAt:Date.now()});
    break;
   }
   case 'station':
    requireThat(admin,'Owner access required.','permission-denied');
    requireThat(text(p.station?.name)&&numbers(p.station?.rates,2),'Enter a station name and two rates.');
    tx.update(station,{name:p.station.name.trim(),rates:p.station.rates});
    break;
   case 'row': {
    requireThat(['tanks','deliveries','fleetAccounts','expenses','dutyBays'].includes(p.table),'Choose a valid station register.');
    requireThat(admin||!['tanks','dutyBays'].includes(p.table),'Owner access required.','permission-denied');
    const value=rowFields(p.table,p.row);
    const rowRef=ref(p.table,p.row.id);
    if(p.table==='deliveries'){
     const previous=await tx.get(rowRef);
     if(previous.exists)return {ok:true};
     const tank=await tx.get(ref('tanks',value.fuel));
     requireThat(tank.exists,'Set up the matching tank first.','failed-precondition');
     tx.update(tank.ref,{amount:round(tank.data().amount+value.amount)});
    }
    if(['deliveries','expenses','fleetAccounts'].includes(p.table))tx.create(rowRef,value);
    else tx.set(rowRef,value);
    if(p.table==='fleetAccounts')tx.set(ref('fleetDirectory',p.row.id),{name:value.name});
    break;
   }
   case 'staff': {
    requireThat(admin,'Owner access required.','permission-denied');
    const targetRef=db.doc('profiles/'+target.uid);
    const employeeId=p.employeeId.trim();
    const normalized=employeeId.toLowerCase();
    const employeeRef=ref('employeeIds',Buffer.from(normalized).toString('base64url'));
    const [existing,employee]=await Promise.all([tx.get(targetRef),tx.get(employeeRef)]);
    requireThat(!existing.exists&&!employee.exists&&normalized!==actor.employeeId.toLowerCase(),'Email or employee ID is already assigned.','already-exists');
    const profile={email:target.email,employeeId,role:p.role,stationId:actor.stationId};
    tx.create(targetRef,profile);
    tx.create(ref('staff',target.uid),profile);
    tx.create(employeeRef,{uid:target.uid});
    break;
   }
   case 'assign': {
    requireThat(id(p.uid)&&id(p.bayId),'Select an attendant and a duty bay.');
    const targetRef=db.doc('profiles/'+p.uid);
    const [attendant,bay]=await Promise.all([tx.get(targetRef),tx.get(ref('dutyBays',p.bayId))]);
    const targetProfile=attendant.data();
    requireThat(targetProfile?.stationId===actor.stationId&&targetProfile.role==='dsm'&&complete(bay.data()),'Select an attendant and a complete duty bay from this station.','permission-denied');
    tx.update(targetRef,{bayId:p.bayId});
    tx.set(ref('staff',p.uid),{...targetProfile,bayId:p.bayId});
    break;
   }
   case 'daily': {
    const record=recordFields(p.record);
    const recordRef=ref('dailyRecords',record.date);
    const previous=(await tx.get(recordRef)).data();
    requireThat(!previous?.finalized||admin,'This daily record is already finalized.','permission-denied');
    tx.set(recordRef,record);
    break;
   }
   case 'attendance': {
    const records=attendanceRecords(p.records);
    for(const record of records)tx.set(ref('attendance',record.date),record);
    break;
   }
   case 'deleteDaily':
    requireThat(admin,'Owner access required.','permission-denied');
    requireThat(date(p.id),'Select a valid record.');
    tx.delete(ref('dailyRecords',p.id));
    break;
   default: fail('invalid-argument','Unknown station operation.');
  }
  return {ok:true};
 });
});


