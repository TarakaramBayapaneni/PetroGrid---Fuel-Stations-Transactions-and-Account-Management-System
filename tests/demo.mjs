import assert from 'node:assert/strict';
import {build} from 'esbuild';
const result=await build({stdin:{contents:`
 export * from './src/demo';
 export * from './src/domain';
`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const app=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
function storage(){const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};}
globalThis.localStorage=storage();
globalThis.sessionStorage=storage();
const roles={admin:'/station',manager:'/daily',dsm:'/duty'};
for(const [role,path] of Object.entries(roles)){
 const staff=app.signInDemo(role+'@petrogrid.test','PetroGrid123!');
 assert.equal(staff.role,role);
 assert.equal(app.destinations[staff.role],path);
 assert.equal(app.sessionDemo().role,role);
}
const superOwner=app.signInDemo('superadmin@petrogrid.test','PetroGrid123!');
assert.equal(superOwner.role,'admin');
assert.equal(superOwner.employeeId,'PG-100');
assert.equal(app.destinations[superOwner.role],'/station');
assert.throws(()=>app.signInDemo('manager@petrogrid.test','bad'),/Invalid/);
assert.throws(()=>app.signInDemo('nobody@petrogrid.test','PetroGrid123!'),/Invalid/);
assert.equal(app.allowed('/station','manager'),false);
assert.equal(app.allowed('/daily','dsm'),false);
const readings=[
 {opening:'1000',closing:'1025',testing:'2'},
 {opening:'100',closing:'118',testing:''},
 {opening:'500',closing:'510.5',testing:'.5'},
 {opening:'200',closing:'207',testing:''}
];
assert.equal(app.net({opening:'',closing:'10',testing:''}),null);
assert.equal(app.net({opening:'100',closing:'101',testing:'2'}),-1);
assert.deepEqual(app.fuelTotals(readings),[41,17]);
const cash=app.total(app.denominations.map((denomination,i)=>denomination*({0:2,1:1,8:4}[i]??0)));
assert.equal(cash,1204);
const dsm=app.signInDemo('dsm@petrogrid.test','PetroGrid123!');
const manager=app.signInDemo('manager@petrogrid.test','PetroGrid123!');
const admin=app.signInDemo('admin@petrogrid.test','PetroGrid123!');
await app.changeDemo(dsm,'saveCredit',{entry:{id:'credit-draft',uid:dsm.uid,fleetId:'metro',creditor:'Metro Logistics',fuel:'diesel',litres:20,amount:1882,date:'2026-11-25',createdAt:Date.now()}});
assert.equal(app.readDemo().creditEntries.length,1);
assert.equal(app.readDemo().shifts.length,0);
await assert.rejects(app.changeDemo(dsm,'saveCredit',{entry:{id:'bad-credit',uid:dsm.uid,fleetId:'metro',creditor:'Metro Logistics',fuel:'diesel',litres:20,amount:1800,date:'2026-11-25',createdAt:Date.now()}}),/configured fuel rate/);
await app.changeDemo(dsm,'deleteCredit',{id:'credit-draft'});
await app.changeDemo(dsm,'saveCard',{entry:{id:'card-draft',uid:dsm.uid,amount:65,date:'2026-11-25',createdAt:Date.now()}});
assert.equal(app.readDemo().cardEntries.length,1);
assert.equal(app.readDemo().shifts.length,0);
await app.changeDemo(dsm,'deleteCard',{id:'card-draft'});
await assert.rejects(app.changeDemo({...dsm,stationId:'different'},'submit',{}),/Station access denied/);
await app.changeDemo(dsm,'saveCredit',{entry:{id:'credit-shift',uid:dsm.uid,fleetId:'metro',creditor:'Metro Logistics',fuel:'diesel',litres:20,amount:1882,date:'2026-11-25',createdAt:Date.now()}});
await app.changeDemo(dsm,'saveCard',{entry:{id:'card-shift',uid:dsm.uid,amount:65,date:'2026-11-25',createdAt:Date.now()}});
await app.changeDemo(dsm,'submit',{shift:{id:'test',readings,payment:[cash,25,20,40],fleetId:'metro',employeeId:'forged',email:'forged',date:'2026-11-25'}});
assert.equal(app.readDemo().shifts[0].employeeId,dsm.employeeId);
assert.equal(app.readDemo().shifts[0].email,dsm.email);
assert.equal(app.readDemo().shifts[0].payment[2],65);
assert.equal(app.readDemo().shifts[0].payment[3],1882);
assert.equal(app.readDemo().shifts[0].cardEntries.length,1);
assert.equal(app.readDemo().shifts[0].creditEntries.length,1);
assert.equal(app.readDemo().cardEntries.length,0);
assert.equal(app.readDemo().creditEntries.length,0);
await app.changeDemo(manager,'post',{id:'test',reverse:false});
assert.deepEqual(app.readDemo().tanks.map(t=>t.amount),[12459,18383]);
assert.equal(app.readDemo().fleetAccounts[0].amount,1882);
await assert.rejects(app.changeDemo(manager,'post',{id:'test',reverse:false}),/cannot be posted/);
await assert.rejects(app.changeDemo(manager,'post',{id:'test',reverse:true}),/cannot be posted/);
await app.changeDemo(admin,'post',{id:'test',reverse:true});
assert.deepEqual(app.readDemo().tanks.map(t=>t.amount),[12500,18400]);
assert.equal(app.readDemo().fleetAccounts[0].amount,0);
const record={...app.blankDaily(app.readDemo().station),id:'test',finalized:true};
await app.changeDemo(manager,'daily',{record});
await assert.rejects(app.changeDemo(manager,'daily',{record:{...record,finalized:false}}),/finalized/);
await app.changeDemo(admin,'deleteDaily',{id:record.id});
assert.equal(app.readDemo().dailyRecords.length,0);
console.log('Demo roles, rejected credentials, arithmetic, station restrictions, posting, reversal and finalization passed.');

