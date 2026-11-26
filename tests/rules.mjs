import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {collection,doc,getDoc,getDocs,query,setDoc,where} from 'firebase/firestore';
const env=await initializeTestEnvironment({projectId:'demo-petrogrid',firestore:{rules:await readFile(new URL('../firestore.rules',import.meta.url),'utf8')}});
const staff=[
 ['owner-a','admin','a'],['manager-a','manager','a'],['dsm-a','dsm','a'],['other-a','dsm','a'],['manager-b','manager','b']
];
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  await Promise.all([
   ...staff.map(([uid,role,stationId])=>setDoc(doc(db,'profiles',uid),{role,stationId,email:uid+'@example.test',employeeId:uid,bayId:'pump-1'})),
   ...['a','b'].map(id=>setDoc(doc(db,'stations',id),{name:id,rates:[100,90]})),
   setDoc(doc(db,'stations/a/tanks/petrol'),{amount:500}),
   setDoc(doc(db,'stations/a/dutyBays/pump-1'),{pump:1}),
   setDoc(doc(db,'stations/a/dutyBays/pump-2'),{pump:2}),
   setDoc(doc(db,'stations/a/shifts/own'),{uid:'dsm-a'}),
   setDoc(doc(db,'stations/a/shifts/other'),{uid:'other-a'}),
   setDoc(doc(db,'stations/a/dailyRecords/record'),{finalized:true})
  ]);
 });
 const user=(uid,verified=true)=>env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:verified}).firestore();
 const owner=user('owner-a');const manager=user('manager-a');const dsm=user('dsm-a');const otherStation=user('manager-b');
 await assertSucceeds(getDoc(doc(owner,'stations/a')));
 await assertSucceeds(getDoc(doc(manager,'stations/a/tanks/petrol')));
 await assertFails(getDoc(doc(manager,'stations/b')));
 await assertFails(getDoc(doc(otherStation,'stations/a/tanks/petrol')));
 await assertFails(getDoc(doc(user('manager-a',false),'stations/a')));
 await assertFails(getDoc(doc(user('unassigned'),'stations/a')));
 await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),'stations/a')));
 await assertSucceeds(getDoc(doc(dsm,'stations/a/dutyBays/pump-1')));
 await assertFails(getDoc(doc(dsm,'stations/a/dutyBays/pump-2')));
 await assertSucceeds(getDoc(doc(dsm,'stations/a/shifts/own')));
 await assertFails(getDoc(doc(dsm,'stations/a/shifts/other')));
 await assertFails(getDocs(collection(dsm,'stations/a/shifts')));
 const history=await assertSucceeds(getDocs(query(collection(dsm,'stations/a/shifts'),where('uid','==','dsm-a'))));
 assert.equal(history.size,1);
 await assertFails(getDoc(doc(dsm,'stations/a/tanks/petrol')));
 await assertFails(setDoc(doc(dsm,'stations/a/shifts/forged'),{uid:'dsm-a'}));
 await assertFails(setDoc(doc(manager,'stations/a/dailyRecords/record'),{finalized:false}));
 await assertFails(setDoc(doc(owner,'stations/a/tanks/petrol'),{amount:100000}));
 console.log('Station membership, DSM scoping and direct-write denials passed.');
}finally{await env.cleanup();}

