import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import api, { messageOf } from '../utils/axios';
import EventImage from '../components/EventImage';

function Detail({ id }) {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();
    const [event, setEvent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [challenge, setChallenge] = useState(null);
    const [otp, setOtp] = useState('');
    const [error, setError] = useState('');
    const [submitted, setSubmitted] = useState(false);
    useEffect(() => {
        const c = new AbortController();
        api.get('/events/' + id, { signal: c.signal }).then(({data})=>{if(!c.signal.aborted)setEvent(data);})
        .catch(err=>{if(!c.signal.aborted)setError(messageOf(err));})
        .finally(()=>{if(!c.signal.aborted)setLoading(false);});
        return ()=>c.abort();
    }, [id]);
    // Current DB seat count is refreshed periodically and on focus, not optimistically changed.
    useEffect(() => {
        if (!event) return;
        const c = new AbortController();
        const refresh = async () => {
            try { const {data} = await api.get('/events/' + id, {signal:c.signal}); if (!c.signal.aborted) setEvent(data); }
            catch (err) { if(!c.signal.aborted && err.response?.status === 404) {setEvent(null);setError('This event is no longer available.');} }
        };
        const timer = setInterval(refresh, 20000);
        window.addEventListener('focus', refresh);
        return ()=>{c.abort();clearInterval(timer);window.removeEventListener('focus',refresh);};
    }, [id, Boolean(event)]);
    const submit = async e => {
        e.preventDefault();
        if (!user) return navigate('/login');
        if (user.role !== 'user') return setError('Use a regular user account to book.');
        setBusy(true); setError('');
        try {
            if (challenge) {
                await api.post('/bookings', { eventId: id, challengeId: challenge.challengeId, otp });
                setSubmitted(true); setChallenge(null);
            } else {
                const {data} = await api.post('/bookings/send-otp',{eventId:id});
                setChallenge(data); setOtp('');
            }
        } catch (err) { setError(messageOf(err)); }
        finally { setBusy(false); }
    };
    if (loading) return <p className="text-center py-20">Loading event…</p>;
    if (!event) return <p role="alert" className="text-center text-red-700 py-20">{error || 'Event unavailable.'}</p>;
    const soldOut = event.availableSeats <= 0 || new Date(event.date) <= new Date();
    return <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden mt-8">
        <div className="h-72"><EventImage event={event}/></div>
        <div className="p-8 grid md:grid-cols-2 gap-8">
            <div><p className="text-sm font-bold text-indigo-700 uppercase">{event.category}</p>
                <h1 className="text-4xl font-bold my-3">{event.title}</h1><p className="text-gray-600 whitespace-pre-wrap">{event.description}</p>
                <p className="mt-4">{new Date(event.date).toLocaleString()} · {event.location}</p></div>
            <div className="bg-gray-50 border rounded-xl p-6">
                <h2 className="text-xl font-bold">Booking details</h2>
                <p className="mt-3">Price: <strong>{event.ticketPrice === 0 ? 'Free' : '₹' + event.ticketPrice}</strong></p>
                <p className="my-3">{event.availableSeats} / {event.totalSeats} seats available</p>
                <p className="text-sm text-gray-600 mb-5">Submit an OTP-verified request. Seats are allocated at admin approval. Paid events use Razorpay test checkout only after approval.</p>
                {submitted ? <div className="bg-green-50 p-4 rounded text-green-800">Request submitted; no seat has been allocated yet. <Link to="/dashboard" className="underline font-bold">View status</Link></div> :
                <form onSubmit={submit} className="space-y-3">
                    {challenge && <label className="block">Email verification code<input value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,''))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className="w-full border px-3 py-2 rounded"/></label>}
                    <button className="w-full rounded-lg bg-gray-900 text-white py-3 font-bold disabled:opacity-50" disabled={busy || soldOut}>{busy?'Processing…':soldOut?'Unavailable':challenge?'Verify & submit request':'Request booking'}</button>
                    {challenge && <button type="button" disabled={busy} className="underline text-sm" onClick={()=>{setChallenge(null);setOtp('');}}>Request another code (60-second cooldown)</button>}
                </form>}
                {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
            </div>
        </div>
    </div>;
}
export default function EventDetail() { const {id}=useParams(); return <Detail key={id} id={id}/>; }
