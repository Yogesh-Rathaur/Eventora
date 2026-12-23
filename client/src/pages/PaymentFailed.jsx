import React from 'react';
import { Link } from 'react-router-dom';
export default function PaymentFailed() { return <div className="text-center py-20"><h1 className="text-3xl font-bold">Payment status</h1><p className="mt-4">Review your booking and reconcile your payment before trying again.</p><Link to="/dashboard" className="underline font-bold">Open your bookings</Link></div>; }
