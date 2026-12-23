import React, { useContext, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { messageOf } from '../utils/axios';
export default function AuthForm({ registerMode = false }) {
    const { login, register, verifyOTP } = useContext(AuthContext);
    const navigate = useNavigate();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [challenge, setChallenge] = useState(null);
    const [otp, setOtp] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async e => {
        e.preventDefault(); setBusy(true); setError('');
        try {
            if (challenge) {
                const user = await verifyOTP(challenge.challengeId, challenge.purpose, otp);
                navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
            } else {
                const data = await (registerMode ? register(name, email, password) : login(email, password));
                setChallenge(data); setPassword('');
            }
        } catch (err) { setError(messageOf(err)); }
        finally { setBusy(false); }
    };
    const inputClass = 'w-full px-4 py-3 rounded-lg border border-gray-300 focus:ring-2 focus:ring-gray-700';
    return <div className="max-w-md mx-auto mt-16 bg-white p-8 rounded-xl shadow-lg border border-gray-100">
        <h2 className="text-3xl font-extrabold text-gray-900 mb-2">{registerMode ? 'Create an account' : 'Welcome back'}</h2>
        <p className="text-gray-500 mb-6">{challenge ? 'Enter the emailed 6-digit code within 5 minutes.' : 'Password and email verification are required.'}</p>
        {error && <p role="alert" className="bg-red-50 text-red-700 p-3 rounded mb-4">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
            {!challenge ? <>
                {registerMode && <label className="block text-sm font-semibold">Full name<input className={inputClass} value={name} onChange={e=>setName(e.target.value)} required maxLength={120} autoComplete="name"/></label>}
                <label className="block text-sm font-semibold">Email<input className={inputClass} type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label>
                <label className="block text-sm font-semibold">Password<input className={inputClass} type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={registerMode ? 10 : undefined} autoComplete={registerMode?'new-password':'current-password'}/></label>
            </> : <label className="block text-sm font-semibold">Verification code<input className={inputClass} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,''))} maxLength={6} pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" required/></label>}
            <button disabled={busy} className="w-full bg-gray-900 text-white rounded-lg py-3 font-bold disabled:opacity-50">{busy ? 'Processing…' : challenge ? 'Verify & sign in' : registerMode ? 'Sign up' : 'Send login code'}</button>
            {challenge && <button type="button" disabled={busy} className="text-sm underline" onClick={()=>{setChallenge(null);setOtp('');setError('');}}>Start again / request a new code (60-second cooldown)</button>}
        </form>
        {!challenge && <p className="mt-6 text-sm">{registerMode ? 'Already registered? ' : 'New to Eventora? '}<Link className="font-bold underline" to={registerMode?'/login':'/register'}>{registerMode?'Sign in':'Create account'}</Link></p>}
    </div>;
}
