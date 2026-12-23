import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';

const Navbar = () => {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleLogout = async () => {
        const revoked = await logout();
        if (!revoked) window.alert('Signed out of this browser. Server revocation could not be confirmed. The session expires within one hour.');
        navigate('/login');
    };

    return (
        <nav className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 shadow-lg">
            <div className="container mx-auto px-4">
                <div className="flex flex-col md:flex-row justify-between items-center py-3.5 gap-4">
                    {/* Custom Eventora Logo */}
                    <Link to="/" className="flex items-center gap-2.5 group select-none">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-md shadow-indigo-500/25 group-hover:scale-105 transition-transform">
                            <svg
                                className="w-5 h-5 text-white"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
                                <path d="m9 12 2 2 4-4" />
                            </svg>
                        </div>
                        <span className="text-2xl font-extrabold tracking-tight text-white">
                            Event<span className="text-indigo-400">ora</span>
                        </span>
                    </Link>

                    {/* Navigation Links */}
                    <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
                        <Link
                            to="/"
                            className="text-slate-300 hover:text-white font-medium text-sm transition-colors"
                        >
                            Events
                        </Link>
                        {user ? (
                            <>
                                <Link
                                    to={user.role === 'admin' ? '/admin' : '/dashboard'}
                                    className="text-slate-300 hover:text-white font-medium text-sm transition-colors"
                                >
                                    Dashboard
                                </Link>
                                <button
                                    onClick={handleLogout}
                                    className="bg-slate-800 hover:bg-red-600/90 text-slate-200 hover:text-white border border-slate-700 hover:border-red-500/50 px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer"
                                >
                                    Logout
                                </button>
                            </>
                        ) : (
                            <>
                                <Link
                                    to="/login"
                                    className="text-slate-300 hover:text-white font-medium text-sm transition-colors"
                                >
                                    Login
                                </Link>
                                <Link
                                    to="/register"
                                    className="bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white px-5 py-2 rounded-lg text-sm font-semibold shadow-md shadow-indigo-500/20 transition-all"
                                >
                                    Sign Up
                                </Link>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
