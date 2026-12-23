import React, { useEffect, useState } from 'react';
import api, { messageOf } from '../utils/axios';
const empty = {title:'',description:'',date:'',location:'',category:'',totalSeats:'',ticketPrice:'',image:''};
const labels = {title:'Event title',description:'Description',date:'Starts at (local time)',location:'Location',category:'Category',totalSeats:'Total seats',ticketPrice:'Price (INR)',image:'HTTPS image URL (optional)'};
function localDate(iso) {
    const d = new Date(iso); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
export default function AdminDashboard() {
    const [events,setEvents] = useState([]);
    const [eventPage,setEventPage]=useState(1);
    const [eventTotal,setEventTotal]=useState(0);
    const [eventPageSize,setEventPageSize]=useState(24);
    const [data,setData] = useState({items:[],total:0,pageSize:30,metrics:{}});
    const [form,setForm] = useState(empty);
    const [editing,setEditing] = useState(null);
    const [showForm,setShowForm] = useState(false);
    const [page,setPage] = useState(1);
    const [refresh,setRefresh] = useState(0);
    const [loading,setLoading] = useState(true);
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    const [notice,setNotice] = useState('');
    useEffect(()=>{
        const c=new AbortController();setLoading(true);setError('');
        Promise.all([api.get('/events/manage',{params:{page:eventPage},signal:c.signal}),api.get('/bookings/my',{params:{page},signal:c.signal})])
        .then(([e,b])=>{if(!c.signal.aborted){setEvents(e.data.items);setEventTotal(e.data.total);setEventPageSize(e.data.pageSize);setData(b.data);}})
        .catch(e=>{if(!c.signal.aborted)setError(messageOf(e));}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
        return ()=>c.abort();
    },[page,eventPage,refresh]);
    const perform = async fn => {
        setBusy(true);setError('');setNotice('');
        try{const result=await fn();setNotice(result?.data?.message||'Saved successfully.');setRefresh(n=>n+1);}
        catch(e){setError(messageOf(e));}finally{setBusy(false);}
    };
    const save = e=>{e.preventDefault();perform(async()=>{
        const payload={...form,date:new Date(form.date).toISOString(),totalSeats:Number(form.totalSeats),ticketPrice:Number(form.ticketPrice)};
        const result=await (editing ? api.put('/events/'+editing,payload):api.post('/events',payload));
        setShowForm(false);setEditing(null);setForm(empty);return result;
    });};
    const edit = event=>{setEditing(event._id);setForm({...Object.fromEntries(Object.keys(empty).map(k=>[k,event[k]??''])),date:localDate(event.date)});setShowForm(true);};
    const stats=[['Verified test revenue','₹'+(data.metrics?.totalRevenue||0).toFixed(2)],['Paid clients',data.metrics?.paidClients||0],['Pending requests',data.metrics?.pendingRequests||0]];
    return <div className="max-w-7xl mx-auto space-y-6">
        <header className="bg-black text-white p-6 rounded-xl flex flex-wrap justify-between gap-4"><div><h1 className="text-3xl font-bold">Admin Dashboard</h1><p className="text-gray-300">Allocate seats, manage events and review verified test payments.</p></div><div className="flex gap-3"><button disabled={busy} onClick={()=>setRefresh(n=>n+1)} className="border py-2 px-4 rounded">Refresh</button><button disabled={busy} onClick={()=>{setEditing(null);setForm(empty);setShowForm(!showForm);}} className="bg-white text-black py-2 px-4 rounded font-bold">{showForm?'Close form':'+ Create event'}</button></div></header>
        {error&&<p role="alert" className="bg-red-50 text-red-700 p-3 rounded">{error}</p>}
        {notice&&<p role="status" className="bg-green-50 text-green-700 p-3 rounded">{notice}</p>}
        <div className="grid md:grid-cols-3 gap-4">{stats.map(([label,value])=><div className="bg-white border rounded-xl p-5" key={label}><p className="text-gray-500 text-sm font-bold">{label}</p><p className="text-3xl font-extrabold">{value}</p></div>)}</div>
        {showForm&&<form onSubmit={save} className="bg-white rounded-xl border p-6 grid md:grid-cols-2 gap-4"><h2 className="text-2xl font-bold md:col-span-2">{editing?'Edit event':'Create event'}</h2>
            {Object.keys(empty).map(k=><label key={k} className="text-sm font-semibold block">{labels[k]}{k==='description'?<textarea required maxLength={4000} rows={4} className="border block p-2 w-full rounded" value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/>:
             <input type={k==='date'?'datetime-local':k==='totalSeats'||k==='ticketPrice'?'number':k==='image'?'url':'text'} required={k!=='image'} min={k==='totalSeats'?1:k==='ticketPrice'?0:undefined} step={k==='ticketPrice'?'0.01':k==='totalSeats'?'1':undefined} className="border block p-2 w-full rounded" value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/>}</label>)}
            <button disabled={busy} className="md:col-span-2 bg-gray-900 text-white rounded p-3 font-bold">Save event</button></form>}
        {loading&&<p>Loading dashboard…</p>}
        <div className="grid lg:grid-cols-2 gap-5">
            <section><h2 className="text-2xl font-bold mb-3">Events</h2><div className="bg-white border rounded-xl divide-y">
                {!events.length&&!loading&&<p className="p-4">No events.</p>}
                {events.map(e=><article key={e._id} className="p-4"><h3 className="font-bold">{e.title}</h3><p className="text-sm text-gray-600">{new Date(e.date).toLocaleString()} · {e.availableSeats}/{e.totalSeats} seats</p><div className="flex gap-3 mt-3"><button disabled={busy} className="border px-3 py-1 rounded" onClick={()=>edit(e)}>Edit</button><button disabled={busy} className="text-red-700 border px-3 py-1 rounded" onClick={()=>window.confirm('Archive event? Active bookings must be resolved first.')&&perform(()=>api.delete('/events/'+e._id))}>Archive</button></div></article>)}
            </div><div className="flex justify-center gap-3 mt-4"><button type="button" disabled={eventPage===1||busy||loading} onClick={()=>setEventPage(p=>p-1)} className="border rounded p-2 disabled:opacity-40">Previous</button><span>Page {eventPage}</span><button type="button" disabled={eventPage*eventPageSize>=eventTotal||busy||loading} onClick={()=>setEventPage(p=>p+1)} className="border rounded p-2 disabled:opacity-40">Next</button></div></section>
            <section><h2 className="text-2xl font-bold mb-3">Booking requests</h2><div className="bg-white border rounded-xl divide-y">
                {!data.items.length&&!loading&&<p className="p-4">No booking requests.</p>}
                {data.items.map(b=><article key={b._id} className="p-4 space-y-2"><h3 className="font-bold">{b.eventId?.title||'Event unavailable'} · {b.userId?.name||'Unknown user'}</h3><p className="text-sm">{b.userId?.email} · ₹{b.amount.toFixed(2)}</p><p className="text-sm text-indigo-700 font-semibold">{b.status.replaceAll('_',' ')} · {b.amount===0?'Free':b.paymentStatus==='paid'?'Verified test payment':'Not paid'}</p>
                    {b.status==='pending'&&<button disabled={busy} className="bg-gray-900 text-white rounded px-3 py-2 mr-2" onClick={()=>perform(()=>api.put('/bookings/'+b._id+'/confirm',{}))}>{b.amount===0?'Approve & confirm':'Reserve seat for payment'}</button>}
                    {b.status!=='cancelled'&&b.paymentStatus!=='paid'&&b.orderState==='not_created'&&<button disabled={busy} className="text-red-700 border rounded px-3 py-2" onClick={()=>window.confirm('Cancel booking?')&&perform(()=>api.delete('/bookings/'+b._id))}>Cancel</button>}
                    {b.status==='confirmed'&&['pending','failed'].includes(b.confirmationEmailStatus)&&<button disabled={busy} className="border rounded px-3 py-2" onClick={()=>perform(()=>api.post('/bookings/'+b._id+'/retry-email'))}>Retry confirmation email</button>}
                    {b.orderState!=='not_created'&&<p className="text-xs text-gray-500">Order: {b.razorpayOrderId||'creating'} · payment: {b.razorpayPaymentId||'not verified'}. Reconcile before cancellation.</p>}
                </article>)}
            </div><div className="flex justify-center gap-4 mt-4"><button disabled={page===1||loading||busy} onClick={()=>setPage(p=>p-1)} className="border rounded p-2 disabled:opacity-40">Previous</button><span>Page {page}</span><button disabled={page*data.pageSize>=data.total||loading||busy} onClick={()=>setPage(p=>p+1)} className="border rounded p-2 disabled:opacity-40">Next</button></div></section>
        </div>
    </div>;
}
