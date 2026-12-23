import React from 'react';
import { Link } from 'react-router-dom';
export default function PaymentSuccess() { return <div className="text-center py-20"><h1 className="text-3xl font-bold">Check booking status</h1><p className="mt-4">This URL is not proof of a payment or confirmation.</p><Link to="/dashboard" className="underline font-bold">Open your bookings</Link></div>; }
