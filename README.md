# ParkFlow Backend

ParkFlow is a REST API for managing parking facilities, vehicles, sessions, payments, reports and audit activity.

## Tech stack

Node.js 20, Express 4, PostgreSQL/Supabase, `pg`, bcryptjs, JSON Web Tokens, Zod, Helmet, CORS, express-rate-limit and Morgan. Jest and Supertest are used for tests.

## PostgreSQL and Supabase

PostgreSQL was chosen because the system is highly relational and needs foreign keys, unique constraints, enum-like statuses, conditional unique sessions/payments and atomic transactions. Supabase provides a managed PostgreSQL database and a secure connection string.

1. Create a Supabase project.
2. Open **SQL Editor**.
3. Paste the contents of `database/schema.sql` and run it once.
4. Copy the PostgreSQL connection string from Supabase project database settings.
5. Put the connection string in `DATABASE_URL` in `.env`.

The application never creates or alters database tables.

## Setup

Use Node.js 20 or newer.

```bash
npm install
cp .env.example .env
npm run dev
```

Set all required values in `.env`. Use `DATABASE_SSL=true` for Supabase. In production `DATABASE_URL` is required and `JWT_SECRET` must contain at least 32 characters.

## Commands

```bash
npm start
npm run dev
npm test
```

## Demo accounts

All demo accounts use `Park@123`.

| Role | Email |
|---|---|
| OWNER | owner@parkflow.rw |
| MANAGER | manager@parkflow.rw |
| ATTENDANT | eric@citylot.rw |
| CASHIER | cashier@parkflow.rw |

## Role permissions

| Action | OWNER | MANAGER | ATTENDANT | CASHIER |
|---|---|---|---|---|
| View facilities, slots, sessions, pricing | Yes | Yes | Yes | Yes |
| Register vehicle entry | Yes | Yes | Yes | No |
| Checkout and view/create payments and receipts | Yes | Yes | No | Yes |
| Void payments | Yes | Yes | No | No |
| Dashboard summary | Yes | Yes | Yes | Yes |
| Reports | Yes | Yes | No | Yes |
| Audit logs | Yes | Yes | No | No |
| Create and list users | Yes | Yes | No | No |

## Endpoint list

- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/users`
- `GET /api/users`
- `GET /api/facilities`
- `GET /api/facilities/:facilityId/slots`
- `GET /api/pricing-rules`
- `POST /api/sessions`
- `GET /api/sessions`
- `GET /api/sessions/:id`
- `POST /api/sessions/:id/checkout`
- `POST /api/payments`
- `POST /api/payments/:id/simulate-mobile-money`
- `POST /api/payments/:id/void`
- `GET /api/payments`
- `GET /api/payments/:id/receipt`
- `GET /api/dashboard/summary`
- `GET /api/reports/sessions`
- `GET /api/reports/revenue`
- `GET /api/audit-logs`
- `GET /health`

Full request and response details are in `docs/API.md`.

## Security

Passwords are hashed with bcryptjs. JWTs are required for protected routes and are revalidated against the active database user. Role and facility access checks are applied. SQL uses parameterized values. Helmet, CORS allowlists, a 10 KB JSON limit, login/general rate limiting and centralized validation/error handling are enabled. Audit details never contain passwords or tokens.

Fee calculation is intentionally server-side. Checkout and payment completion use PostgreSQL transactions and session/slot locks.

## Render deployment

1. Create a Render Web Service from this repository.
2. Set the build command to `npm install`.
3. Set the start command to `npm start`.
4. Add `NODE_ENV=production`, `PORT=3000`, `DATABASE_URL`, `DATABASE_SSL=true`, `JWT_SECRET`, `JWT_EXPIRES_IN=8h`, `BCRYPT_ROUNDS=10`, `CORS_ORIGINS=https://your-frontend.example`, and `RATE_LIMIT_MAX=100`.
5. Set the health check path to `/health`.

Render injects its own `PORT` environment variable, so the server uses `PORT` from the environment.

## Live deployment
- Application: https://YOUR-SITE.netlify.app
- API health check: https://parkflow-api-c05n.onrender.com/health
- The free server sleeps, so the first request can take up to a minute.
