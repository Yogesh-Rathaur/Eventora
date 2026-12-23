import React, { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { messageOf } from '../utils/axios';
import { AuthContext } from '../context/AuthContext';
import { payForBooking } from '../utils/checkout';
const labels = { pending: 'Pending approval', awaiting_payment: 'Seat reserved · awaiting payment', confirmed: 'Confirmed', cancelled: 'Cancelled' };
export default function UserDashboard() {
    const {user} = useContext(AuthContext);
    const [data,setData] = useState({items:[],total:0,pageSize:30});
    const [loading,setLoading] = useState(true);
    const [error,setError] = useState('');
    const [notice,setNotice] = useState('');
    const [busy,setBusy] = useState('');
    const [page,setPage] = useState(1);
    const [refresh,setRefresh] = useState(0);
    useEffect(()=>{
        const c = new AbortController();
        setLoading(true);setError('');
        api.get('/bookings/my',{params:{page},signal:c.signal}).then(r=>{if(!c.signal.aborted)setData(r.data);})
        .catch(e=>{if(!c.signal.aborted)setError(messageOf(e));}).finally(()=>{if(!c.signal.aborted)setLoading(false);});
        return ()=>c.abort();
    },[page,refresh]);
    const action = async (booking,type) => {
        if(type==='cancel' && !window.confirm('Cancel this booking?'))return;
        setBusy(booking._id);setError('');setNotice('');
        try {
            if(type==='pay') setNotice((await payForBooking(booking,user)).message);
            else if(type==='reconcile') setNotice((await api.post('/payments/reconcile',{bookingId:booking._id})).data.message);
            else setNotice((await api.delete('/bookings/'+booking._id)).data.message);
            setRefresh(n=>n+1);
        } catch(e){setError(messageOf(e));}
        finally{setBusy('');}
    };
    return <div className="max-w-6xl mx-auto">
        <div className="bg-white rounded-xl p-6 mb-6 border flex justify-between items-center"><div><h1 className="text-3xl font-bold">Welcome, {user?.name}</h1><p className="text-gray-600">Your booking requests</p></div><button disabled={!!busy} className="border rounded px-4 py-2" onClick={()=>setRefresh(n=>n+1)}>Refresh</button></div>
        {error && <p role="alert" className="bg-red-50 text-red-700 rounded p-3 mb-4">{error}</p>}
        {notice && <p role="status" className="bg-green-50 text-green-700 rounded p-3 mb-4">{notice}</p>}
        {loading ? <p className="py-12">Loading bookings…</p>: !data.items.length && !error ? <div className="bg-white p-10 rounded-xl text-center">No bookings yet. <Link to="/" className="underline">Browse events</Link></div>:
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {data.items.map(b=><article key={b._id} className="bg-white border rounded-xl p-5 flex flex-col gap-3">
            <h2 className="text-xl font-bold">{b.eventId?.title || 'Event unavailable'}</h2>
            <span className="text-sm font-semibold text-indigo-700">{labels[b.status]||b.status}</span>
            <p>{b.amount===0?'Free':'₹'+b.amount.toFixed(2)} · {b.amount===0?'No payment required':b.paymentStatus==='paid'?'Test payment verified':'Not paid'}</p>
            {b.eventId?.date&&<p className="text-gray-500 text-sm">{new Date(b.eventId.date).toLocaleString()}</p>}
            {b.status==='pending'&&<p className="text-sm">Wait for admin approval. No seat is allocated yet.</p>}
            {b.status==='awaiting_payment'&&<><p className="text-sm">Your seat is reserved. Only test-mode checkout is enabled.</p>
                <button disabled={!!busy} className="bg-gray-900 text-white rounded p-2 disabled:opacity-50" onClick={()=>action(b,'pay')}>{busy===b._id?'Processing…':'Pay with Razorpay test mode'}</button>
                {<button disabled={!!busy} className="border rounded p-2" onClick={()=>action(b,'reconcile')}>Check payment status</button>}</>}
            {b.status==='confirmed'&&<p className="text-xs text-gray-500">Email: {b.confirmationEmailStatus}</p>}
            {b.status!=='cancelled'&&b.paymentStatus!=='paid'&&b.orderState==='not_created'&&<button disabled={!!busy} onClick={()=>action(b,'cancel')} className="text-red-700 border rounded p-2">Cancel booking</button>}
            {b.status!=='cancelled'&&(b.paymentStatus==='paid'||b.orderState!=='not_created')&&<p className="text-xs text-gray-600">Payment/order issued: contact the administrator for cancellation or reconciliation.</p>}
        </article>)}
        </div>}
        <div className="flex justify-center gap-4 mt-8"><button className="border px-4 py-2 rounded disabled:opacity-40" disabled={page===1||loading||!!busy} onClick={()=>setPage(p=>p-1)}>Previous</button><span className="py-2">Page {page}</span><button className="border px-4 py-2 rounded disabled:opacity-40" disabled={page*data.pageSize>=data.total||loading||!!busy} onClick={()=>setPage(p=>p+1)}>Next</button></div>
    </div>;
}
