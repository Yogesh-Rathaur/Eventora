# Eventora — corrections and changelog

**Dependency-updated release:** See DEPENDENCY_UPDATE.md for the latest dependency versions, repeatable install verification and audit results. The implementation corrections below remain in this package.

**Status:** corrected learning/test source, not a claim of complete production readiness. Original archive untouched. This revision contains no original Git history, live credentials, node_modules, or generated build files. These fixes were authored for you, not evidence of your independently authored changes.

## Original issue → correction

| Original problem | Corrected behaviour | Files |
|---|---|---|
| Tracked .env, Git history, node_modules | Removed credentials/history from clean distribution; .gitignore and env templates. Owner must rotate real credentials separately. | .gitignore, .env.example |
| Wrong bundled dependency versions, missing Razorpay, stale Nodemailer | Clean npm installs with lockfiles; unused email dependency removed; unusable lint script removed instead of claiming lint passes | package.json / lockfiles |
| Broken alternate entry and duplicate OTP schema | Removed server/index.js and controllers/OTP.js | server.js/app.js |
| Verified users/admins skipped OTP | Password followed by email OTP for EVERY login | authController, AuthForm |
| Plaintext weak OTP, no limits or explicit expiry | Secure random OTP, HMAC digest, separate secret, opaque challenge, five atomically reserved attempts, expiry check, 60s resend cooldown, transaction-bound consumption, event/purpose/user binding | services/otp, models/OTP, utils/crypto |
| JWT 30 days/no revocation | 1h HS256 issuer/audience verified token, server session TTL and logout revocation; current user loaded from DB | services/session, models/Session, middleware/auth |
| Stale stored role | Token-only sessionStorage, /auth/me hydration, Axios session-expired handling, protected frontend page wrapper | AuthContext, axios, ProtectedRoute |
| Password hash exposed | select:false, JSON transform, explicit +password only for comparison, safe populated fields | User model / controllers |
| Invalid types/IDs, regex search, raw errors | Validated input strings, ObjectIds, e-mail, numbers, dates, literal escaped regex, sanitized errors and JSON size limits | utils/validation, utils/http, app |
| Negative seats/price / inconsistent availability | Integer capacity >0, nonnegative price paise precision, future date, HTTPS image, controlled seat accounting | Event/Booking, eventController |
| UI subtracts seat too early | No optimistic decrement on pending; periodic server refresh and focus refresh | EventDetail |
| Overbooking / partial changes | Conditional atomic decrement WHERE seats >0 + guarded booking update within MongoDB transaction; guarded release once in cancellation transaction | bookingController |
| Duplicate bookings | Unique partial index on userId/eventId for active:true; cancelled rows no longer active | Booking, bookingController |
| Cancelled booking reapproval | Pending-only approval and owner/admin cancel checks | bookingController |
| Unsafe edit/delete | Validated event updates preserve allocated seats; archive requires no active bookings; real edit form | eventController, AdminDashboard |
| Search race, no upcoming constraint or paging | Debounce/abort Axios requests, future/unarchived public list, server sort and 24-event/30-booking pagination | Home, controllers |
| Broken image | Shared image error/category fallback | EventImage |
| Payment trusted browser callback | Admin ALLOCATES seat first; persisted test order tied to owner booking; exact INR amount + signature + captured payment validation; unique order/payment IDs and idempotent update | paymentController, Booking, services/payments |
| Manual paid marking inflated analytics | Removed unsafe manual paid flag; free bookings separately marked; verified test payments only counted in paid metrics | AdminDashboard, bookingController |
| Missed callback | Signed raw capture webhook (optional) and authenticated provider reconciliation | app, paymentController |
| Misleading static success page | No false confirmation; dashboard displays stored status | PaymentSuccess/Failed, UserDashboard |
| Cancelled paid bookings without refund | Cancel only before any payment order issued; reconciliation required after order issuance or payment; explicit test-only limitation | bookingController, UI |
| Email success despite failure | Brevo timeout and escaped HTML; OTP provider failure propagated, booking email tracked separately, manual retry | email, confirmationEmail |
| Broad CORS / startup before DB | Explicit origin allowlist, required config, DB connection and index initialization before listener, replica-set requirement, readiness endpoint, basic security response headers | app, server.js |
| Browser-only unbounded analytics | Backend aggregate metrics across all confirmed captured test payments and unique paying clients; pending count across pages | bookingController, AdminDashboard |
| Destructive default demo seed | Non-destructive, explicitly enabled admin creation with user-provided credentials | seed.js |
| Misleading marketing/empty error state | Honest approval flow and test checkout descriptions; explicit error states | Home, EventDetail, dashboards |
| Missing tests/docs | Regression tests; optional MongoDB test; setup guide/dev compose | tests, README, compose.yaml |

## Revised booking state machine

| Transition | Seat count | Condition |
|---|---|---|
| new to pending | unchanged | valid OTP, no active duplicate |
| pending to confirmed (free) | -1 | admin, future event with seat |
| pending to awaiting_payment | -1 | admin, paid event seat reserved |
| awaiting_payment to confirmed | unchanged | verified captured Razorpay test payment |
| pending to cancelled | unchanged | owner/admin, before order |
| awaiting_payment or free confirmed to cancelled | +1 | owner/admin, unpaid, no issued order |
| issued-order/paid to cancelled | refused | administrator reconciliation needed |

**Intentional behaviour change:** Paid-before-approval changed to seat approval first; manual paid/not-paid override removed to avoid false payment evidence. Pending bookings have price snapshot, capacity is reserved at approval, zero price means free, paid event price must be at least INR 1.

## API contract

Base /api, JSON requests/responses. Protected operations require bearer.

Public:
- POST /auth/register {name,email,password} → 201 challengeId,purpose,expiresAt,needsVerification (no JWT).
- POST /auth/login {email,password} → 200 challenge for user/admin (no JWT).
- POST /auth/verify-otp {challengeId,purpose:"register"|"login",otp} → user fields + token.
- GET /events?search=&category=&page=1 → {items,total,page,pageSize}, future & unarchived.
- GET /events/:id → event.
- GET /health → readiness.
- POST /payments/webhook → signed raw test capture event, not user bearer.

Protected:
- GET /auth/me, POST /auth/logout.
- GET /events/manage?page=1 admin (all unarchived events including past).
- POST /events admin; PUT /events/:id admin (full validated fields); DELETE /events/:id admin archive.
- POST /bookings/send-otp {eventId}, regular user.
- POST /bookings {eventId,challengeId,otp}, regular user.
- GET /bookings/my?page=1 → {items,total,page,pageSize,metrics?}; own bookings or admin all.
- PUT /bookings/:id/confirm admin (no payment override).
- DELETE /bookings/:id owner/admin safe cancellation only.
- POST /bookings/:id/retry-email admin.
- POST /payments/create-order {bookingId}, owner user, awaiting_payment.
- POST /payments/verify {bookingId,razorpay_order_id,razorpay_payment_id,razorpay_signature}, owner user.
- POST /payments/reconcile {bookingId}, owner user.

## Verified in audit environment

- Clean npm dependency installations with the updated lockfiles: PASS. Frontend and backend npm audit: 0 reported vulnerabilities at packaging time.
- Express 4.22.1, updated Mongoose 9.13.6, Razorpay SDK available and app loads: PASS.
- Updated Vite 8.4.5 production frontend build: PASS.
- 11 automated tests: PASS. Covers schema, validation, protected HTTP requests, password serialization, crypto and mocked last-seat contention.
- Actual MongoDB replica-set launch tried on two versions; environment prevented startup. Optional real MongoDB integration test included; skipped without local TEST_MONGO_URI. No actual database transaction test run, no live credentials, email or payments exercised.
- No live deployment or frontend browser end-to-end performed.

## Remaining limitations / next steps

1. Fresh isolated DB required; legacy migration is not applied. Rotate original credentials and address original Git history separately.
2. Test-mode payments only. Automatic refunds, reservation expiry after checkout issued, complex financial reconciliation, late/refund webhooks and a recovery UI for order state creating aren't implemented. A crash during order creation may require manual reconciliation. No release of issued-order seat until safely reconciled. Never enable real funds.
3. Confirmation emails are best effort, with tracked status and manual retry. They are not guaranteed exactly once; process crashes may require retry or duplicate notifications.
4. Per-process rate limiter needs shared durable store for multi-instance usage. SessionStorage still accessible to injected JS; production needs reviewed CSP/session architecture. Email OTP is not phishing-resistant.
5. Seat poll is periodic, not WebSocket; admin approval is not FIFO. Ticket PDFs/QR not implemented.
6. Configured-replica-set, browser, provider and hosting tests plus dependency/security review still required before real-world deployment.

Technical references: MongoDB transactions https://www.mongodb.com/docs/manual/core/transactions/ ; Razorpay standard integration https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps
