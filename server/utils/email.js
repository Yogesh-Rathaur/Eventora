const { fail } = require('./http');
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function sendViaBrevo(email, subject, htmlContent) {
  if (!process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL) fail(503, 'Email service is not configured.');
  let response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Eventora', email: process.env.BREVO_SENDER_EMAIL }, to: [{ email }], subject, htmlContent })
    });
  } catch { fail(503, 'Email delivery unavailable. Please try again.'); }
  if (!response.ok) fail(503, 'Email delivery unavailable. Please try again.');
}
const sendOTPEmail = (email, code, purpose) => sendViaBrevo(email, 'Eventora verification code',
  '<p>Your ' + escapeHTML(purpose) + ' code is <strong>' + escapeHTML(code) + '</strong>. It expires in 5 minutes. Never share it.</p>');
const sendBookingEmail = (email, name, title) => sendViaBrevo(email, 'Eventora booking confirmed',
  '<p>Hi ' + escapeHTML(name) + ', your booking for <strong>' + escapeHTML(title) + '</strong> is confirmed.</p>');
module.exports = { sendOTPEmail, sendBookingEmail };
