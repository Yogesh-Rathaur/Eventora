# Eventora — dependency security update

This is the follow-up to Eventora_Corrected.zip. It retains all prior Eventora corrections and includes updated production and development dependency lockfiles. It is a separate new ZIP; the prior archive is unchanged.

## Changes

| Component | Previous locked version | Updated locked version |
|---|---:|---:|
| Mongoose | 8.23.0 | 9.13.6 |
| MongoDB driver (Mongoose dependency) | 6.x | 7.9.1 |
| qs (Express request/query parser dependency) | 6.x vulnerable versions | 6.16.3 (targeted override) |
| Nodemon | 3.1.14 | 3.1.11 (compatible resolution selected by npm audit fix) |
| Vite | 5.4.21 | 8.4.5 |
| @vitejs/plugin-react | 4.7.0 | 6.4.0 |
| React Router DOM | 6.30.3 | 7.18.8 |
| Axios | 1.13.6 | 1.23.0 |
| PostCSS | 8.5.6 | 8.5.35 |

React remains on 18.3.1 and Express on 4.22.1. Additional transitive dependencies were reconciled in both lockfiles. Nodemailer remains removed: the app uses Brevo. The Mongoose schema validation test uses async validate() rather than deprecated validateSync(). No business workflow change was intended in this dependency update.

Node 24 is recommended; tested with Node 24.24.0. Mongoose 9 requires Node 20.19+, and Vite tooling requires Node of the form ^20.19.0 or >=22.12.0. For deployment, configure a compatible supported Node version; use the included package-lock files with npm ci rather than audit fix --force.

## Verification

- Clean npm ci in server and client using the final locks: passed.
- Server automated unit, simulated-controller and HTTP tests: 11/11 passed.
- Client production build: passed.
- npm audit after reinstall: frontend 0 reported vulnerabilities, backend 0 reported vulnerabilities. These are point-in-time results from the npm audit service, not proof of total application security or protection from future vulnerabilities.
- Actual local MongoDB replica-set integration suite: previously blocked by execution environment; remains unverified on a real database.
- No live database credentials, external email, actual payment, browser end-to-end, Render or Vercel deployment tested in this update.

## Install and run

Follow README.md. Use a fresh isolated database, fresh secret values and Razorpay test mode only. Do not copy the old exposed .env or deploy these substantial version/schema changes directly to a live database without reviewing migration and testing in staging.

