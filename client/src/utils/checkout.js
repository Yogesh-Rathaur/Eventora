import api from './axios';
let scriptPromise;
function loadCheckout() {
    if (window.Razorpay) return Promise.resolve();
    if (!scriptPromise) scriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => window.Razorpay ? resolve() : reject(new Error('Checkout unavailable.'));
        script.onerror = () => { script.remove(); reject(new Error('Unable to load test checkout.')); };
        document.head.appendChild(script);
    }).catch(err => { scriptPromise = undefined; throw err; });
    return scriptPromise;
}
export async function payForBooking(booking, user) {
    await loadCheckout();
    const { data: order } = await api.post('/payments/create-order', { bookingId: booking._id });
    return new Promise((resolve, reject) => {
        let verifying = false, settled = false, failure;
        const settle = (fn, value) => { if (!settled) { settled = true; fn(value); } };
        const checkout = new window.Razorpay({
            key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
            name: 'Eventora (Test Mode)', description: booking.eventId?.title,
            prefill: { name:user.name, email:user.email },
            handler: async result => {
                verifying = true;
                try { const { data } = await api.post('/payments/verify', { bookingId: booking._id, ...result }); settle(resolve, data); }
                catch (err) { settle(reject, err); }
            },
            modal: { ondismiss: () => { if (!verifying) settle(reject, new Error(failure || 'Checkout closed. If already paid, use Check payment status.')); } }
        });
        checkout.on('payment.failed', () => { failure = 'Test payment failed. If payment was captured, check payment status.'; });
        checkout.open();
    });
}
