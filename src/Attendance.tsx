import {useState} from 'react';
import {Check,Save} from 'lucide-react';
import {today,type AttendanceRecord,type Data,type Staff} from './domain';
import {Heading,Panel} from './ui';

function datesBetween(start:string,end:string){
 const dates:string[]=[];
 const cursor=new Date(start+'T00:00:00Z');
 const last=new Date(end+'T00:00:00Z');
 while(cursor<=last&&dates.length<366){dates.push(cursor.toISOString().slice(0,10));cursor.setUTCDate(cursor.getUTCDate()+1);}
 return dates;
}

export default function Attendance({data,mutate}:{data:Data;mutate:(action:string,payload:Record<string,unknown>)=>Promise<boolean>}){
 const [startDate,setStartDate]=useState(today());
 const [endDate,setEndDate]=useState(today());
 const [selected,setSelected]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const staff=data.staff.filter(member=>member.role!=='admin');
 const range=startDate&&endDate&&startDate<=endDate?datesBetween(startDate,endDate):[];
 function toggle(uid:string){setSelected(current=>current.includes(uid)?current.filter(id=>id!==uid):[...current,uid]);}
 async function save(){
  setMessage('');
  if(!range.length||!selected.length){setMessage('Choose a valid date range and at least one staff member.');return;}
  const records:AttendanceRecord[]=range.map(date=>({id:date,date,entries:selected.map(uid=>{
   const member=staff.find(item=>item.uid===uid) as Staff;
   return {uid:member.uid,employeeId:member.employeeId,email:member.email,status:'Present' as const};
  })}));
  setBusy(true);
  if(await mutate('attendance',{records}))setMessage(`Attendance saved for ${records.length} day${records.length===1?'':'s'}.`);
  setBusy(false);
 }
 return <><Heading title="Attendance" description="Mark selected station staff present across a date range."/>
  <Panel title="Attendance setup"><div className="fields two">
   <label>Start date<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label>
   <label>End date<input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)}/></label>
  </div>
  <div className="attendance-staff"><h3>Staff</h3>{staff.length?staff.map(member=><label className="attendance-person" key={member.uid}><input type="checkbox" checked={selected.includes(member.uid)} onChange={()=>toggle(member.uid)}/><span><strong>{member.employeeId}</strong><small>{member.email}</small></span></label>):<p className="empty">No staff members are registered.</p>}</div>
  <div className="panel-actions"><button className="primary" disabled={busy} onClick={save}><Save size={16}/>Save attendance</button></div>
  {message&&<p className="notice" role="status">{message}</p>}
  </Panel>
  <Panel title="Saved attendance"><div className="table-scroll"><table><thead><tr><th>Date</th><th>Staff marked present</th></tr></thead><tbody>{data.attendance.length?data.attendance.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(record=><tr key={record.id}><th>{record.date}</th><td>{record.entries.map(entry=><span className="attendance-chip" key={entry.uid}><Check size={13}/>{entry.employeeId}</span>)}</td></tr>):<tr><td colSpan={2} className="empty">No attendance saved yet.</td></tr>}</tbody></table></div></Panel>
 </>;
}
