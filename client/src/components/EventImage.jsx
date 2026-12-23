import React, { useEffect, useState } from 'react';
export default function EventImage({ event, className = 'w-full h-full object-cover' }) {
    const [failed, setFailed] = useState(false);
    useEffect(()=>setFailed(false), [event.image]);
    return event.image && !failed ? <img src={event.image} onError={()=>setFailed(true)} alt={event.title} loading="lazy" className={className}/> : <div className="w-full h-full min-h-40 flex items-center justify-center bg-gray-200 font-bold text-gray-600">{event.category || 'Event'}</div>;
}
