import {empty,nozzles,fuels,fuelTotals,currencyAmount,today, type Staff,type Data,type Role,type Shift,type Table,type Row,type Daily,type Station,type CreditEntry,type CardEntry,type ExpenseEntry} from './domain';
const stationId='demo-central';
const roles:Role[]=['admin','manager','dsm'];
const superOwner:Staff={uid:'superadmin',role:'admin',email:'superadmin@petrogrid.test',stationId,employeeId:'PG-100'};
const staff:Staff[]=[superOwner,...roles.map((role,i)=>({uid:role,role,email:role+'@petrogrid.test',stationId,employeeId:'PG-'+(101+i),...(role==='dsm'?{bayId:'pump-1'}:{})}))];
const seed:Data={...empty(),station:{name:'PetroGrid Central',rates:[106.2,94.1]},staff,tanks:[{id:'petrol',name:'Petrol tank',fuel:'petrol',amount:12500},{id:'diesel',name:'Diesel tank',fuel:'diesel',amount:18400}],dutyBays:[1,2].map(pump=>({id:'pump-'+pump,name:'Pump '+pump,pump,amount:0,nozzleIds:[...nozzles]})),fleetAccounts:[{id:'metro',name:'Metro Logistics',amount:0}]};
export function signInDemo(email:string,password:string) {
 const account=readDemo().staff.find(s=>s.email===email && (s.role==='admin'||roles.includes(s.uid as Role)));
 if(!account || password!=='PetroGrid123!') throw Error('Invalid email or password.');
 sessionStorage.setItem('petrogrid-demo-session',account.uid);
 return account;
}
export function sessionDemo(){return readDemo().staff.find(s=>s.uid===sessionStorage.getItem('petrogrid-demo-session'))??null;}
export function readDemo(){
 const raw=localStorage.getItem('petrogrid-demo-v1');
 const data=raw?JSON.parse(raw) as Data:structuredClone(seed);
 if(!Array.isArray(data.attendance))data.attendance=[];
 if(!Array.isArray(data.creditEntries))data.creditEntries=[];
 if(!Array.isArray(data.cardEntries))data.cardEntries=[];
 if(!Array.isArray(data.upiEntries))data.upiEntries=[];
 if(!Array.isArray(data.expenseEntries))data.expenseEntries=[];
 if(!Array.isArray(data.advanceEntries))data.advanceEntries=[];
 if(!Array.isArray(data.lubesEntries))data.lubesEntries=[];
 if(!Array.isArray(data.otpEntries))data.otpEntries=[];
 if(!data.staff.some(s=>s.uid===superOwner.uid)){
  data.staff=[superOwner,...data.staff];
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
 }
 return data;
}
export async function changeDemo(actor:Staff,action:string,p:Record<string,unknown>){
 const data=readDemo();
 if(data.creditEntries===undefined)data.creditEntries=[];
 const profile=data.staff.find(s=>s.uid===actor.uid && s.stationId===actor.stationId && s.stationId===stationId);
 if(!profile) throw Error('Station access denied.');
 if(action==='saveCredit'){
  if(profile.role!=='dsm')throw Error('Only a DSM can save credit entries.');
  const entry=p.entry as CreditEntry;
  if(!entry?.fleetId||!entry.creditor||!['petrol','diesel'].includes(entry.fuel)||entry.amount<=0||entry.litres<=0)throw Error('Enter a creditor, fuel, litres and amount.');
  if(!data.fleetAccounts.some(f=>f.id===entry.fleetId))throw Error('Select a valid credit account.');
  const rate=data.station.rates[entry.fuel==='petrol'?0:1];
  const expected=currencyAmount(entry.litres*rate);
  if(entry.amount!==expected)throw Error('Credit amount must match the configured fuel rate.');
  data.creditEntries.push({...entry,rate,id:entry.id||crypto.randomUUID(),uid:profile.uid,date:entry.date||today(),createdAt:Date.now(),creditor:entry.creditor.trim()});
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
  return;
 }
 if(action==='deleteCredit'){
  if(profile.role!=='dsm')throw Error('Only a DSM can delete credit entries.');
  data.creditEntries=data.creditEntries.filter(entry=>!(entry.uid===profile.uid&&entry.id===p.id));
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
  return;
 }
 if(action==='saveCard'){
  if(profile.role!=='dsm')throw Error('Only a DSM can save card transactions.');
  const entry=p.entry as CardEntry;
  if(!entry||entry.amount<=0||entry.amount!==currencyAmount(entry.amount))throw Error('Enter a card transaction amount to two decimal places.');
  data.cardEntries.push({...entry,id:entry.id||crypto.randomUUID(),uid:profile.uid,date:entry.date||today(),createdAt:Date.now()});
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
  return;
 }
 if(action==='deleteCard'){
  if(profile.role!=='dsm')throw Error('Only a DSM can delete card transactions.');
  data.cardEntries=data.cardEntries.filter(entry=>!(entry.uid===profile.uid&&entry.id===p.id));
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
  return;
 }
 if(action==='saveUpi'){
  if(profile.role!=='dsm')throw Error('Only a DSM can save UPI transactions.');
  const entry=p.entry as CardEntry;
  if(!entry||entry.amount<=0||entry.amount!==currencyAmount(entry.amount))throw Error('Enter a UPI transaction amount to two decimal places.');
  data.upiEntries.push({...entry,id:entry.id||crypto.randomUUID(),uid:profile.uid,date:entry.date||today(),createdAt:Date.now()});
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
  return;
 }
 if(action==='deleteUpi'){
  if(profile.role!=='dsm')throw Error('Only a DSM can delete UPI transactions.');
  data.upiEntries=data.upiEntries.filter(entry=>!(entry.uid===profile.uid&&entry.id===p.id));
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
  return;
 }
 if(action==='saveExpense'){
  if(profile.role!=='dsm')throw Error('Only a DSM can save expenses.');
  const entry=p.entry as ExpenseEntry;
  if(!entry?.remark?.trim()||entry.remark.trim().length>200||!Number.isFinite(entry.amount)||entry.amount<=0||entry.amount!==currencyAmount(entry.amount))throw Error('Enter a valid expense remark and amount.');
  data.expenseEntries.push({...entry,remark:entry.remark.trim(),uid:profile.uid,date:today(),createdAt:Date.now()});
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='deleteExpense'){
  if(profile.role!=='dsm')throw Error('Only a DSM can delete expenses.');
  data.expenseEntries=data.expenseEntries.filter(entry=>!(entry.uid===profile.uid&&entry.id===p.id));
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='saveAdvance'){
  if(profile.role!=='dsm')throw Error('Only a DSM can save advances.');
  const entry=p.entry as ExpenseEntry;
  if(!entry?.remark?.trim()||entry.remark.trim().length>200||!Number.isFinite(entry.amount)||entry.amount<=0||entry.amount!==currencyAmount(entry.amount))throw Error('Enter a valid advance remark and amount.');
  data.advanceEntries.push({...entry,remark:entry.remark.trim(),uid:profile.uid,date:today(),createdAt:Date.now()});
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='deleteAdvance'){
  if(profile.role!=='dsm')throw Error('Only a DSM can delete advances.');
  data.advanceEntries=data.advanceEntries.filter(entry=>!(entry.uid===profile.uid&&entry.id===p.id));
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='saveLubes'){
  if(profile.role!=='dsm')throw Error('Only a DSM can save lubess.');
  const entry=p.entry as ExpenseEntry;
  if(!entry?.remark?.trim()||entry.remark.trim().length>200||!Number.isFinite(entry.amount)||entry.amount<=0||entry.amount!==currencyAmount(entry.amount))throw Error('Enter a valid lubes remark and amount.');
  data.lubesEntries.push({...entry,remark:entry.remark.trim(),uid:profile.uid,date:today(),createdAt:Date.now()});
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='deleteLubes'){
  if(profile.role!=='dsm')throw Error('Only a DSM can delete lubess.');
  data.lubesEntries=data.lubesEntries.filter(entry=>!(entry.uid===profile.uid&&entry.id===p.id));
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='saveOtp'){
  if(profile.role!=='dsm')throw Error('Only a DSM can save otps.');
  const entry=p.entry as ExpenseEntry;
  if(!entry?.remark?.trim()||entry.remark.trim().length>200||!Number.isFinite(entry.amount)||entry.amount<=0||entry.amount!==currencyAmount(entry.amount))throw Error('Enter a valid otp remark and amount.');
  data.otpEntries.push({...entry,remark:entry.remark.trim(),uid:profile.uid,date:today(),createdAt:Date.now()});
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='deleteOtp'){
  if(profile.role!=='dsm')throw Error('Only a DSM can delete otps.');
  data.otpEntries=data.otpEntries.filter(entry=>!(entry.uid===profile.uid&&entry.id===p.id));
  localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));return;
 }
 if(action==='submit'){
  if(profile.role!=='dsm'||!data.dutyBays.some(b=>b.id===profile.bayId&&b.nozzleIds?.join()===nozzles.join()))throw Error('No complete duty bay assigned.');
  const shift=p.shift as Shift;
  if(data.shifts.some(s=>s.id===shift.id&&s.uid===profile.uid))return;
  const creditEntries=(data.creditEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===shift.date);
  const cardEntries=(data.cardEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===shift.date);
  const upiEntries=(data.upiEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===shift.date);
  const otpEntries=(data.otpEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===shift.date);
  shift.otpEntries=otpEntries.map(entry=>({...entry}));
  shift.otpAmount=currencyAmount(otpEntries.reduce((sum,entry)=>sum+entry.amount,0));
  const lubesEntries=(data.lubesEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===shift.date);
  shift.lubesEntries=lubesEntries.map(entry=>({...entry}));
  shift.lubesAmount=currencyAmount(lubesEntries.reduce((sum,entry)=>sum+entry.amount,0));
  const advanceEntries=(data.advanceEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===shift.date);
  shift.advanceEntries=advanceEntries.map(entry=>({...entry}));
  shift.advanceAmount=currencyAmount(advanceEntries.reduce((sum,entry)=>sum+entry.amount,0));
  const expenseEntries=(data.expenseEntries??[]).filter(entry=>entry.uid===profile.uid&&entry.date===shift.date);
  shift.expenseEntries=expenseEntries.map(entry=>({...entry}));
  shift.expenseAmount=currencyAmount(expenseEntries.reduce((sum,entry)=>sum+entry.amount,0));
  shift.expenseRemark=expenseEntries.map(entry=>entry.remark).join('; ').slice(0,200);
  const creditTotal=currencyAmount(creditEntries.reduce((sum,entry)=>sum+entry.amount,0));
  const cardTotal=currencyAmount(cardEntries.reduce((sum,entry)=>sum+entry.amount,0));
  const upiTotal=currencyAmount(upiEntries.reduce((sum,entry)=>sum+entry.amount,0));
  if(creditEntries.length){
   shift.payment[3]=creditTotal;
   shift.creditEntries=creditEntries.map(entry=>({...entry}));
  }
  if(cardEntries.length){
   shift.payment[2]=cardTotal;
   shift.cardEntries=cardEntries.map(entry=>({...entry}));
  }
  if(upiEntries.length){
   shift.payment[1]=upiTotal;
   shift.upiEntries=upiEntries.map(entry=>({...entry}));
  }
  if(creditEntries.length&&!creditEntries.every(entry=>data.fleetAccounts.some(f=>f.id===entry.fleetId)))throw Error('A saved credit account is unavailable.');
  if(shift.payment[3]>0&&!creditEntries.length&&!data.fleetAccounts.some(f=>f.id===shift.fleetId))throw Error('Select a fleet account.');
  data.shifts.unshift({...shift,uid:profile.uid,email:profile.email,employeeId:profile.employeeId,bayId:profile.bayId!,status:'Pending',createdAt:Date.now(),nozzleIds:[...nozzles]});
  data.creditEntries=(data.creditEntries??[]).filter(entry=>entry.uid!==profile.uid||entry.date!==shift.date);
  data.cardEntries=(data.cardEntries??[]).filter(entry=>entry.uid!==profile.uid||entry.date!==shift.date);
  data.upiEntries=(data.upiEntries??[]).filter(entry=>entry.uid!==profile.uid||entry.date!==shift.date);
  data.expenseEntries=(data.expenseEntries??[]).filter(entry=>entry.uid!==profile.uid||entry.date!==shift.date);
  data.advanceEntries=(data.advanceEntries??[]).filter(entry=>entry.uid!==profile.uid||entry.date!==shift.date);
  data.lubesEntries=(data.lubesEntries??[]).filter(entry=>entry.uid!==profile.uid||entry.date!==shift.date);
  data.otpEntries=(data.otpEntries??[]).filter(entry=>entry.uid!==profile.uid||entry.date!==shift.date);
 } else {
  if(profile.role==='dsm')throw Error('Station access denied.');
  if(['station','staff'].includes(action)&&profile.role!=='admin')throw Error('Owner access required.');
  if(action==='post'){
   const shift=data.shifts.find(s=>s.id===p.id);
   const reverse=p.reverse===true;
   if(!shift||(reverse?(profile.role!=='admin'||shift.status!=='Approved'):shift.status!=='Pending')) throw Error('This shift cannot be posted.');
   const amounts=fuelTotals(shift.readings);
   fuels.forEach((fuel,i)=>{
    const tank=data.tanks.find(t=>t.id===fuel);
    if(!tank)throw Error('Set up both tanks before posting.');
    tank.amount+=(reverse?1:-1)*amounts[i];
    if(tank.amount<0)throw Error('Insufficient tank stock.');
   });
   if(shift.creditEntries?.length){
    for(const entry of shift.creditEntries){
     const fleet=data.fleetAccounts.find(f=>f.id===entry.fleetId);
     if(!fleet)throw Error('Fleet account unavailable.');
     fleet.amount+=(reverse?-1:1)*entry.amount;
    }
   }else if(shift.payment[3]>0){
    const fleet=data.fleetAccounts.find(f=>f.id===shift.fleetId);
    if(!fleet)throw Error('Fleet account unavailable.');
    fleet.amount+=(reverse?-1:1)*shift.payment[3];
   }
   shift.status=reverse?'Reversed':'Approved';
  }
  if(action==='station')data.station=p.station as Station;
  if(action==='row'){
   const table=p.table as Table;const row=p.row as Row;
   if((table==='tanks'||table==='dutyBays')&&profile.role!=='admin')throw Error('Owner access required.');
   const old=data[table].find(r=>r.id===row.id);
   if(old&&table==='deliveries')return;
   if(old)Object.assign(old,row);else data[table].push(row);
   if(table==='deliveries'){
    const tank=data.tanks.find(t=>t.id===row.fuel);
    if(!tank)throw Error('Set up the matching tank first.');
    tank.amount+=row.amount;
   }
  }
  if(action==='daily'){
   const record=p.record as Daily;
   const previous=data.dailyRecords.find(r=>r.id===record.id);
   if(previous?.finalized&&profile.role!=='admin')throw Error('This record is finalized.');
   if(previous)Object.assign(previous,record);else data.dailyRecords.unshift(record);
  }
  if(action==='attendance'){
   for(const record of (p.records as Data['attendance'])){
    const previous=data.attendance.find(r=>r.id===record.id);
    if(previous)Object.assign(previous,record);else data.attendance.unshift(record);
   }
  }
  if(action==='deleteDaily'){
   if(profile.role!=='admin')throw Error('Owner access required.');
   data.dailyRecords=data.dailyRecords.filter(r=>r.id!==p.id);
  }
  if(action==='staff'){
   const {role}=p as {role:Role};
   const email=String(p.email).trim().toLowerCase();
   const employeeId=String(p.employeeId).trim();
   if(!employeeId||!['manager','dsm'].includes(role))throw Error('Provide an employee ID and staff role.');
   if(data.staff.some(s=>s.email===email||s.employeeId.toLowerCase()===employeeId.toLowerCase()))throw Error('Email or employee ID is already assigned.');
   data.staff.push({uid:crypto.randomUUID(),email,employeeId,role,stationId});
  }
  if(action==='assign'){
   const employee=data.staff.find(s=>s.uid===p.uid&&s.role==='dsm');
   if(!employee||!data.dutyBays.some(b=>b.id===p.bayId&&b.nozzleIds?.join()===nozzles.join()))throw Error('Select an attendant and a complete duty bay.');
   employee.bayId=p.bayId as string;
  }
 }
 localStorage.setItem('petrogrid-demo-v1',JSON.stringify(data));
}



