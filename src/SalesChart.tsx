import {BarChart,Bar,ResponsiveContainer,XAxis,YAxis,Tooltip,CartesianGrid} from 'recharts';
type Sales={date:string;Petrol:number;Diesel:number};
export default function SalesChart({data}:{data:Sales[]}){
 return <div className="chart"><ResponsiveContainer><BarChart data={data}>
  <CartesianGrid stroke="#e2e8f0" vertical={false}/><XAxis dataKey="date"/><YAxis/><Tooltip/>
  <Bar dataKey="Petrol" fill="#e79b29"/><Bar dataKey="Diesel" fill="#375773"/>
 </BarChart></ResponsiveContainer></div>;
}

