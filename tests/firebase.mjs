import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {initializeApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInWithEmailAndPassword,signOut} from 'firebase/auth';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';

const projectId='demo-petrogrid';
assert.ok(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST,'Run under the Firebase emulators.');
const require=createRequire(new URL('../functions/package.json',import.meta.url));
require('firebase-admin/app').initializeApp({projectId});
const authAdmin=require('firebase-admin/auth').getAuth();
const db=require('firebase-admin/firestore').getFirestore();
const app=initializeApp({projectId,apiKey:'demo-key',appId:'demo-app'});
const auth=getAuth(app);
connectAuthEmulator(auth,'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true});
const functions=getFunctions(app);
connectFunctionsEmulator(functions,'127.0.0.1',5001);
const action=httpsCallable(functions,'stationAction');
const password='TestOnly123!';
const profiles={owner:['admin','a'],manager:['manager','a'],dsm:['dsm','a'],outsider:['manager','b'],newstaff:null,duplicate:null};
const station=db.doc('stations/a');
const at=(table,id)=>station.collection(table).doc(id);
const pump={name:'Pump 1',pump:1,nozzleIds:['petrol-1','petrol-2','diesel-1','diesel-2']};
for(const [uid,details] of Object.entries(profiles)){
 const email=uid+'@example.test';
 await authAdmin.createUser({uid,email,password,emailVerified:true});
 if(details){
  const [role,stationId]=details;
  await db.doc('profiles/'+uid).set({role,stationId,email,employeeId:uid,...(uid==='dsm'?{bayId:'pump-1'}:{})});
 }
}
await Promise.all([
 station.set({name:'Station A',rates:[100,90]}),
 db.doc('stations/b').set({name:'Station B',rates:[100,90]}),
 at('dutyBays','pump-1').set(pump),
 at('tanks','petrol').set({name:'Petrol',amount:1000,fuel:'petrol'}),
 at('tanks','diesel').set({name:'Diesel',amount:1000,fuel:'diesel'}),
 at('fleetAccounts','fleet').set({name:'Test Fleet',amount:0})
]);
async function login(uid){await signOut(auth);await signInWithEmailAndPassword(auth,uid+'@example.test',password);}
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date());
const creditEntry={id:'credit-one',uid:'dsm',fleetId:'fleet',creditor:'Test Fleet',fuel:'diesel',litres:2,amount:180,date:today};
const cardEntry={id:'card-one',uid:'dsm',amount:75,date:today};
const shift={id:'one',stationId:'b',employeeId:'forged',email:'forged',bayId:'other',readings:Array.from({length:4},()=>({opening:'100',closing:'120',testing:'2'})),payment:[500,10,75,180],fleetId:'fleet',creditEntries:[creditEntry],cardEntries:[cardEntry]};
await assert.rejects(signInWithEmailAndPassword(auth,'dsm@example.test','wrong'));
await login('dsm');
await assert.rejects(action({action:'submit',shift:{...shift,readings:shift.readings.map(r=>({...r,testing:'21'}))}}),/Closing must cover/);
await assert.rejects(action({action:'saveCredit',entry:{...creditEntry,id:'bad-credit',amount:1}}),/configured fuel rate/);
await action({action:'saveCredit',entry:creditEntry});
await action({action:'saveCard',entry:cardEntry});
assert.equal((await at('shifts','one').get()).exists,false);
assert.equal((await at('creditEntries','credit-one').get()).exists,true);
assert.equal((await at('cardEntries','card-one').get()).exists,true);
await action({action:'submit',shift});
await action({action:'submit',shift});
const saved=(await at('shifts','one').get()).data();
assert.equal(saved.uid,'dsm');
assert.equal(saved.employeeId,'dsm');
assert.equal(saved.email,'dsm@example.test');
assert.equal(saved.bayId,'pump-1');
assert.equal(saved.payment[2],75);
assert.equal(saved.payment[3],180);
assert.equal(saved.cardEntries[0].amount,75);
assert.equal(saved.creditEntries[0].amount,180);
assert.equal((await at('creditEntries','credit-one').get()).exists,false);
assert.equal((await at('cardEntries','card-one').get()).exists,false);
await assert.rejects(action({action:'post',id:'one',reverse:false}),/Supervisor access/);
await login('outsider');
await assert.rejects(action({action:'post',id:'one',reverse:false}),/unavailable/);
await assert.rejects(action({action:'assign',uid:'dsm',bayId:'pump-1'}),/from this station/);
await login('manager');
const attempts=await Promise.allSettled([action({action:'post',id:'one',reverse:false}),action({action:'post',id:'one',reverse:false})]);
assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
assert.equal((await at('tanks','petrol').get()).data().amount,964);
assert.equal((await at('tanks','diesel').get()).data().amount,964);
assert.equal((await at('fleetAccounts','fleet').get()).data().amount,180);
await assert.rejects(action({action:'post',id:'one',reverse:true}),/Owner access/);
const date='2026-11-25';
const record={id:date,date,station:'Station A',staff:'dsm',rates:[100,90],readings:[...shift.readings,...shift.readings],payment:[0,0,0,0,0,0],stock:[['','',''],['','','']],expenses:0,remarks:'',signoffs:['','',''],finalized:true};
await action({action:'daily',record});
await assert.rejects(action({action:'daily',record:{...record,finalized:false}}),/already finalized/);
await login('owner');
await action({action:'post',id:'one',reverse:true});
assert.equal((await at('tanks','petrol').get()).data().amount,1000);
assert.equal((await at('tanks','diesel').get()).data().amount,1000);
assert.equal((await at('fleetAccounts','fleet').get()).data().amount,0);
await action({action:'staff',email:'newstaff@example.test',employeeId:'TEST-123',role:'dsm'});
await assert.rejects(action({action:'staff',email:'duplicate@example.test',employeeId:'test-123',role:'dsm'}),/already assigned/);
await action({action:'assign',uid:'newstaff',bayId:'pump-1'});
assert.equal((await db.doc('profiles/newstaff').get()).data().bayId,'pump-1');
await action({action:'deleteDaily',id:date});
assert.equal((await at('dailyRecords',date).get()).exists,false);
console.log('Firebase Auth, verified roles, station isolation, atomic approval, duplicate prevention, reversal, staff provisioning and finalization passed.');
await db.terminate();
await signOut(auth);

