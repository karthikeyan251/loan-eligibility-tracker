# LoanWise

LoanWise tracks recorded cash flow, estimates loan repayments, and organizes applications and private documents. The app uses Next.js, Auth.js, Prisma, and PostgreSQL. Eligibility results are estimates based on confirmed user inputs.

## Local setup

1. Use Node.js 22 or later and start PostgreSQL with a database for LoanWise.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, generate a strong `AUTH_SECRET`, and set `AUTH_URL` to the browser origin you will use.
3. Install dependencies, generate Prisma Client, and apply the migrations.

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run dev
```

Open [LoanWise locally](http://localhost:3000). Use the same hostname and port in the browser and `AUTH_URL`. The dev file store defaults to `.storage/documents`.

## Fictional demo data

Run `npm.cmd run db:seed` against a disposable development database to populate these sample accounts.

| Role | Email | Password |
| --- | --- | --- |
| Applicant | aarav@loanwise.demo | UserDemo123! |
| Applicant | priya@loanwise.demo | UserDemo123! |
| Administrator | admin@loanwise.demo | AdminDemo123! |

Bank Connect uses fictional Account Aggregator transactions. The `samples/` directory contains fictional statement files. The seed account passwords belong to local development and test environments.

## Main routes

| Area | Routes |
| --- | --- |
| Cash flow | `/dashboard`, `/transactions`, `/analytics` |
| Statement import | `/import`, `/import/history`, `/bank-connect` |
| Planning | `/emi-calculator`, `/loan-comparison`, `/eligibility` |
| Applications | `/applications`, `/applications/[id]`, `/documents`, `/notifications` |
| Account | `/profile`, `/settings` |
| Review | `/admin`, `/admin/applications/[id]` |

```mermaid
flowchart LR
  Browser --> Next[Next.js pages]
  Next --> API[Authenticated route handlers]
  API --> Finance[Decimal finance calculations]
  API --> Prisma[Prisma]
  Prisma --> DB[(PostgreSQL)]
  API --> Storage[Private StorageProvider]
  Storage --> Local[Development filesystem]
  Storage --> Cloud[Private Supabase bucket]
```

## Tests

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
```

To run Playwright, start a local instance on a fresh seeded test database, install Chromium with `npx playwright install chromium`, then run:

```powershell
$env:LOANWISE_E2E_URL = 'http://localhost:3000'
npm.cmd run test:e2e
```

The test creates and deletes a fictional account, uploads a sample PDF, and uses the seeded reviewer. Run it on disposable data.

## Windows build fallback

If Turbopack cannot create a Windows junction in your environment, use `npm.cmd run dev -- --webpack` for development or `npm.cmd run build -- --webpack` to compile for production. Both bundlers compile the Tailwind styles. Production builds download the fonts used by `next/font`.

## Vercel configuration

1. Create a hosted PostgreSQL database. For the database release step run `npx prisma migrate deploy --config prisma7.config.ts` with the production database connection.
2. Create a **private** Supabase Storage bucket. Set `STORAGE_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_STORAGE_BUCKET`, and the server-only `SUPABASE_SERVICE_ROLE_KEY`. Use a server-side service-role credential with access to that bucket.
3. Link the project to Vercel and set `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`, and `NEXT_PUBLIC_APP_URL` to the intended deployment settings. The configured build generates Prisma Client before compiling Next.js.
4. Provision the first administrator through a trusted database administration process using a bcrypt password hash. Deploy without seeding development accounts.

The Auth.js signup and login rate limits are per process. A multi-instance deployment needs a shared rate-limit store for a global limit. See [Private Supabase bucket access](https://supabase.com/docs/guides/storage/serving/downloads).
