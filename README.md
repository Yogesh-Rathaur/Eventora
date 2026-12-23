# Eventora — corrected & dependency-updated MERN project (learning and test environment)

This is the dependency-updated revision of the separate, sanitized source code based on the supplied Eventora.zip. See DEPENDENCY_UPDATE.md for the new lockfile versions and audit results. The original archive is unchanged. See CHANGES.md for the audit-to-fix mapping, API contracts and remaining limitations.

## 1. Before running anything

- Do not copy the old server/.env, old node_modules, or original Git history into this folder. Rotate/revoke real credentials that were present in the original archive or repository history.
- Use a NEW, isolated development database. The revised model introduces new booking states, indexes, OTP and session collections. Startup deliberately rejects legacy bookings missing the active flag; existing data requires a separately reviewed migration and reconciliation.
- MongoDB must support multi-document transactions (replica set or sharded cluster). Do not use standalone mongod.
- Use Node.js 24 (tested with 24.24.0). The updated Vite tooling requires Node 20.19+ within the Node 20 series, or 22.12+; Node 24 is recommended. Install from the included updated lockfiles using npm ci.
- Only Razorpay TEST mode is supported. Real payments, automatic refunds and expiry of issued-order seat holds are not implemented.
- Use your own Brevo test account, verified sender and inbox. No credentials are included.

## 2. Database

Use a new MongoDB Atlas development database (dedicated user, restrictive network access) or a local replica set. If you have Docker Desktop, from this directory:

    docker compose up -d
    docker compose exec mongo mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
    docker compose exec mongo mongosh --eval 'rs.status()'

Wait for PRIMARY. This local database has no authentication and binds only to 127.0.0.1; use it ONLY on your own test computer. Do not deploy the compose file. If port 27017 is occupied, use another isolated replica-set configuration or Atlas. Compose was not run in the audit environment.

## 3. Server setup (Windows PowerShell)

    cd server
    Copy-Item .env.example .env
    npm ci

Privately edit server/.env:

- MONGO_URI: new isolated transaction-capable test DB URI. Default template shows the local replica set.
- JWT_SECRET and OTP_SECRET: two independently generated random secrets. Generate each separately with the command below; never share the output or commit it.
- BREVO_API_KEY and BREVO_SENDER_EMAIL: your test credentials and verified sender.
- FRONTEND_ORIGINS: exact allowed frontend origins, comma-separated.
- RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET: optional test keys if demonstrating paid events. The key ID must start with rzp_test_.
- RAZORPAY_WEBHOOK_SECRET: optional separate test webhook signing secret.
- TRUST_PROXY: 0 locally; set 1 only if exactly one trusted reverse proxy is confirmed.

    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

Start the server:

    npm run dev

Check http://localhost:5000/api/health; ready must be true.

Create an admin safely. In a separate PowerShell terminal in server/, enter your admin email and unique strong password when prompted (never commit or share them):

    $env:ALLOW_CREATE_ADMIN = "yes"
    $env:ADMIN_EMAIL = Read-Host "Enter admin email"
    $env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "Enter admin password" -AsSecureString)).Password
    npm run seed
    Remove-Item Env:ALLOW_CREATE_ADMIN
    Remove-Item Env:ADMIN_EMAIL
    Remove-Item Env:ADMIN_PASSWORD

This now means create one admin only. It never deletes records and rejects an existing account. Admin login requires email OTP.

## 4. Frontend setup

In another terminal at client/:

    Copy-Item .env.example .env.local
    npm ci
    npm run dev

Open the local Vite URL (normally http://localhost:5173). Adjust FRONTEND_ORIGINS if the port differs. VITE_API_URL must end in /api and is configured BEFORE a production build. Never put secrets in VITE_ variables.

## 5. Corrected workflow

1. Register and verify emailed OTP. Every future user AND admin login also requires password followed by email OTP. This is additional verification, not phishing-resistant MFA.
2. Admin creates event. Backend validates price, capacity and date.
3. User requests booking OTP tied to that event, then submits a pending booking.
4. Admin approves and atomically allocates a seat. Free bookings become confirmed; paid bookings become awaiting_payment.
5. For paid events, the dashboard offers Razorpay TEST checkout. Server creates/reuses order for that booking and verifies signature, captured status, amount and matching order. If callback is missed, Check payment status reconciles.
6. Confirmation email status recorded; admin can retry failed/pending email.
7. Cancel before payment order is issued. Reserved free/unpaid seat restored once. For paid/issued-order records, app refuses automatic cancellation; administrator reconciliation needed. No automatic refunds or abandoned-order expiry. Do not use real money.

## 6. Tests

From server/:

    npm test

Offline/server HTTP tests and simulated controller concurrency checks do not connect to live services.

Real MongoDB integration test (local test replica set ONLY):

    $env:TEST_MONGO_URI = "mongodb://127.0.0.1:27017/?replicaSet=rs0"
    npm run test:integration
    Remove-Item Env:TEST_MONGO_URI

It creates a temporary random database, mocks Brevo/Razorpay and drops only that database during cleanup. Without TEST_MONGO_URI it skips. The actual replica set could not be started in the audit environment; this integration test is included but unexecuted there.

From client/:

    npm run build

Both updated clean dependency installations succeeded, frontend production build succeeded, and 11 offline/server HTTP plus simulated-controller tests passed. Both npm audits reported zero known vulnerabilities at packaging time; future advisories can change this result. Actual MongoDB transactions, browser end-to-end, Brevo delivery, Razorpay checkout and deployment require test-environment verification.

## 7. Deployment checklist (test only initially)

- Render: root server, build npm ci, start npm start, required test environment variables, transaction-capable isolated DB, HTTPS, strict allowed origins and verified proxy setting.
- Vercel: root client, Vite build npm run build, output dist, VITE_API_URL set to test API. SPA rewrite included; verify route refresh.
- Test webhook: configure separate secret, signed raw capture data and test auto-capture. Never enable live keys.
- Run integration and security/dependency review, backup and reviewed migration before considering real data. Tokens are short-lived and revoked on logout, but sessionStorage is accessible to injected JS. Production needs reviewed session architecture/CSP, shared rate limiter, refund/reconciliation, monitoring and durable email delivery.
