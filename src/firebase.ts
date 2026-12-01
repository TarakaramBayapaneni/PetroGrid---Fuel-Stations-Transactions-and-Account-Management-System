import {initializeApp} from 'firebase/app';
import {getAuth, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut} from 'firebase/auth';
import {getFirestore, doc, getDoc, collection, getDocs, query, where} from 'firebase/firestore';
import {getFunctions, httpsCallable} from 'firebase/functions';
import {empty,type Data,type Staff} from './domain';
const config={apiKey:import.meta.env.VITE_FIREBASE_API_KEY,authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID,appId:import.meta.env.VITE_FIREBASE_APP_ID};
const app=config.apiKey&&config.projectId?initializeApp(config):null;
const auth=app?getAuth(app):null;
const db=app?getFirestore(app):null;
export function observe(callback:(profile:Staff|null,error?:string)=>void){
 if(!auth||!db){callback(null);return ()=>{};}
 const database=db;
 return onAuthStateChanged(auth,async user=>{
  if(!user){callback(null);return;}
  try{
   if(!user.emailVerified){callback(null,'Verify your email before opening a station.');return;}
   const profile=await getDoc(doc(database,'profiles',user.uid));
   if(!profile.exists()){callback(null,'This account has no station access. Contact your station owner.');return;}
   callback({...profile.data(),uid:user.uid} as Staff);
  }catch{callback(null,'Station access could not be verified.');}
 });
}
export async function login(email:string,password:string){
 if(!auth)throw Error('Sign-in is unavailable. Contact your station owner.');
 await signInWithEmailAndPassword(auth,email,password);
}
export async function resetPassword(email:string){
 if(!auth)throw Error('Password reset is unavailable.');
 await sendPasswordResetEmail(auth,email);
}
export async function logout(){if(auth)await signOut(auth);}
export async function load(profile:Staff):Promise<Data>{
 if(!db)throw Error('Station data is unavailable.');
 const database=db;
 const base='stations/'+profile.stationId;
 const data=empty();
 data.creditEntries=[];
 const station=await getDoc(doc(database,base));
 if(!station.exists())throw Error('This station is unavailable.');
 data.station=station.data() as Data['station'];
 if(profile.role==='dsm'){
  const [shifts,bay,fleet,credits,cards,upis,expenses,advances,lubes,otp]=await Promise.all([
   getDocs(query(collection(database,base+'/shifts'),where('uid','==',profile.uid))),
   profile.bayId?getDoc(doc(database,base+'/dutyBays/'+profile.bayId)):null,
   getDocs(collection(database,base+'/fleetDirectory')),
   getDocs(query(collection(database,base+'/creditEntries'),where('uid','==',profile.uid))),
   getDocs(query(collection(database,base+'/cardEntries'),where('uid','==',profile.uid))),
   getDocs(query(collection(database,base+'/upiEntries'),where('uid','==',profile.uid))),
   getDocs(query(collection(database,base+'/expenseEntries'),where('uid','==',profile.uid))),
   getDocs(query(collection(database,base+'/advanceEntries'),where('uid','==',profile.uid))),
   getDocs(query(collection(database,base+'/lubesEntries'),where('uid','==',profile.uid))),
   getDocs(query(collection(database,base+'/otpEntries'),where('uid','==',profile.uid)))
  ]);
  data.shifts=shifts.docs.map(d=>({...d.data(),id:d.id} as Data['shifts'][number]));
  data.creditEntries=credits.docs.map(d=>({...d.data(),id:d.id} as Data['creditEntries'][number]));
  data.cardEntries=cards.docs.map(d=>({...d.data(),id:d.id} as Data['cardEntries'][number]));
  data.upiEntries=upis.docs.map(d=>({...d.data(),id:d.id} as Data['upiEntries'][number]));
  data.expenseEntries=expenses.docs.map(d=>({...d.data(),id:d.id} as Data['expenseEntries'][number]));
  data.advanceEntries=advances.docs.map(d=>({...d.data(),id:d.id} as Data['advanceEntries'][number]));
  data.lubesEntries=lubes.docs.map(d=>({...d.data(),id:d.id} as Data['lubesEntries'][number]));
  data.otpEntries=otp.docs.map(d=>({...d.data(),id:d.id} as Data['otpEntries'][number]));
  if(bay?.exists())data.dutyBays=[{...bay.data(),id:bay.id} as Data['dutyBays'][number]];
  data.fleetAccounts=fleet.docs.map(d=>({id:d.id,name:String(d.data().name),amount:0}));
  return data;
 }
 await Promise.all((['shifts','dailyRecords','attendance','tanks','deliveries','fleetAccounts','expenses','dutyBays','staff'] as const).map(async key=>{
  const snapshot=await getDocs(collection(database,base+'/'+key));
  if(key==='dailyRecords'){
   data.dailyRecords=snapshot.docs.map(d=>{
    const record=d.data();
    const stock=record.stock.map((row:string[]|{opening:string;purchases:string;actual:string})=>Array.isArray(row)?row:[row.opening,row.purchases,row.actual]);
    return {...record,id:d.id,stock} as Data['dailyRecords'][number];
   });
   return;
  }
  Object.assign(data,{[key]:snapshot.docs.map(d=>({...d.data(),...(key==='staff'?{uid:d.id}:{id:d.id})}))});
 }));
 return data;
}
export async function change(action:string,payload:Record<string,unknown>){
 if(!app)throw Error('Station data is unavailable.');
 await httpsCallable(getFunctions(app),'stationAction')({action,...payload});
}


