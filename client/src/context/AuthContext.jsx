import React, { createContext, useEffect, useState } from 'react';
import api, { tokenKey } from '../utils/axios';
export const AuthContext = createContext();
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        const controller = new AbortController();
        localStorage.removeItem('userInfo');
        localStorage.removeItem('token');
        const expired = () => setUser(null);
        window.addEventListener('eventora-session-expired', expired);
        async function restore() {
            try {
                if (sessionStorage.getItem(tokenKey)) {
                    const { data } = await api.get('/auth/me', { signal: controller.signal });
                    if (!controller.signal.aborted) setUser(data);
                }
            } catch {
                if (!controller.signal.aborted) sessionStorage.removeItem(tokenKey);
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        restore();
        return () => { controller.abort(); window.removeEventListener('eventora-session-expired', expired); };
    }, []);
    const login = async (email, password) => (await api.post('/auth/login', { email, password })).data;
    const register = async (name, email, password) => (await api.post('/auth/register', { name, email, password })).data;
    const verifyOTP = async (challengeId, purpose, otp) => {
        const { data } = await api.post('/auth/verify-otp', { challengeId, purpose, otp });
        const { token, ...profile } = data;
        sessionStorage.setItem(tokenKey, token);
        setUser(profile);
        return profile;
    };
    const logout = async () => {
        let revoked = true;
        try { if (sessionStorage.getItem(tokenKey)) await api.post('/auth/logout'); }
        catch { revoked = false; }
        finally { sessionStorage.removeItem(tokenKey); setUser(null); }
        return revoked;
    };
    return <AuthContext.Provider value={{ user, login, register, verifyOTP, logout, loading }}>
        {loading ? <div className="text-center py-16">Checking session…</div> : children}
    </AuthContext.Provider>;
}
