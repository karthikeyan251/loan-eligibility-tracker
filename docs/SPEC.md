# LoanWise: Master Build Prompt (for Antigravity)

> **How to use this file**
> 1. Paste **PART A (Master Prompt)** first. It sets the architecture, rules, design system and every feature. Ask the agent to produce an **implementation plan only** and wait for your approval.
> 2. Then paste the **Phase Prompts in PART B** one at a time. Do not move on until the previous phase passes its checklist.
> 3. Keep this file in the repo as `/docs/SPEC.md` so the agent can re-read it at any time.

---

# PART A: MASTER PROMPT

## 0. Role and operating rules

You are a senior full-stack engineer and product designer. Build **LoanWise**, a production-quality personal finance, loan eligibility and loan application tracking platform for Indian users (currency ₹ INR).

**Non-negotiable rules**
1. First produce a complete **architecture + implementation plan** (folder structure, data model, API list, page list, component list). Wait for approval before coding.
2. Build in the **8 phases** defined in PART B. After each phase: run `tsc --noEmit`, `eslint`, tests, and a manual verification checklist, then report.
3. **No fake UI.** Every button, form, chart and number must be wired to a real API route and the real database. No hardcoded financial figures. Anything demo-only must carry a visible **"Demo"** badge and a code comment `// DEMO-ONLY`.
4. **All money math happens server-side or in shared pure functions** in `/src/lib/finance/*` with unit tests. Use `Decimal` (Prisma Decimal / `decimal.js`), never JS floats, for stored money and calculations.
5. Every API route: authenticate → authorize (ownership/role) → validate with Zod → execute → return typed JSON `{ data } | { error: { code, message, fieldErrors? } }`.
6. Use **fictional seed data only**. Never collect UPI PINs, bank passwords, OTPs or any banking credentials. Never claim live Google Pay / PhonePe / bank connectivity.
7. Never claim guaranteed loan approval. Eligibility is an **estimate**. Show the disclaimer wherever eligibility appears.
8. Write clean, typed, reusable code. No `any`. Co-locate feature code. Handle loading, empty, error and success states everywhere.

## 1. Tech stack (fixed)

| Layer | Choice |
|---|---|
| Framework | Next.js (latest stable, App Router), React, TypeScript (strict) |
| Styling/UI | Tailwind CSS, shadcn/ui, lucide-react icons, `next-themes` (light default, dark supported) |
| Charts | Recharts |
| Forms | react-hook-form + `@hookform/resolvers/zod` |
| Server state | TanStack Query (client fetching/mutations) + Server Components where read-only |
| Backend | Next.js Route Handlers (REST), Zod validation |
| DB | PostgreSQL + Prisma ORM |
| Auth | Auth.js (NextAuth v5) Credentials provider, **bcrypt/argon2** hashing, JWT session strategy carrying `id` and `role`, Prisma adapter for user tables |
| File parsing | PapaParse (CSV), SheetJS `xlsx` (Excel), `pdfjs-dist` (PDF text extraction, server-side) |
| Dates/Money | `date-fns`, `decimal.js`, `Intl.NumberFormat('en-IN', { style:'currency', currency:'INR' })` |
| File storage | Private storage with **signed, short-lived URLs** (Vercel Blob private / S3 / Supabase Storage private bucket). Local disk only in dev behind an interface `StorageProvider`. |
| Testing | Vitest (unit), Playwright (a few E2E smoke tests) |
| Deploy | Vercel + hosted Postgres (Neon/Supabase). Provide `.env.example`. |

## 2. Folder structure

```
/prisma
  schema.prisma
  seed.ts
/src
  /app
    (marketing)/page.tsx                 # Landing
    (auth)/login/page.tsx
    (auth)/register/page.tsx
    (app)/layout.tsx                     # Sidebar + Topbar shell (auth required)
    (app)/dashboard/page.tsx
    (app)/transactions/page.tsx
    (app)/import/page.tsx
    (app)/import/history/page.tsx
    (app)/analytics/page.tsx
    (app)/eligibility/page.tsx
    (app)/emi-calculator/page.tsx
    (app)/loan-comparison/page.tsx
    (app)/applications/page.tsx
    (app)/applications/[id]/page.tsx
    (app)/documents/page.tsx
    (app)/profile/page.tsx
    (app)/settings/page.tsx
    (app)/bank-connect/page.tsx          # Account Aggregator DEMO
    (admin)/admin/page.tsx
    (admin)/admin/applications/[id]/page.tsx
    api/...                              # route handlers (see §6)
  /components
    /ui                                  # shadcn primitives
    /layout                              # Sidebar, Topbar, MobileNav, PageHeader
    /shared                              # MoneyText, StatCard, EmptyState, ConfirmDialog, DataTable, DateRangePicker
    /charts                              # wrapped Recharts components
    /features/{transactions,import,analytics,eligibility,emi,applications,documents,admin}
  /lib
    /auth  /db  /storage  /validators
    /finance  (emi.ts, amortization.ts, affordability.ts, analytics.ts)
    /import   (parsers/{csv,xlsx,pdf}.ts, normalize.ts, categorize.ts, dedupe.ts, presets.ts)
    /aggregator (types.ts, mock-provider.ts)   # future AA integration seam
  /hooks  /types  /config (eligibility-rules.ts, categories.ts, nav.ts)
/tests
```

## 3. Design system (follow exactly)

**Look and feel:** premium, calm, trustworthy fintech. Think Stripe/Razorpay dashboard: lots of whitespace, soft borders, subtle shadows, crisp numbers.

### 3.1 Color tokens (define as CSS variables in `globals.css`, map in `tailwind.config`)

| Token | Light | Use |
|---|---|---|
| `--background` | `#F8FAFC` (slate-50) | App background |
| `--card` | `#FFFFFF` | Cards, popovers |
| `--foreground` | `#0F172A` (slate-900) | Primary text |
| `--muted-foreground` | `#64748B` (slate-500) | Secondary text |
| `--border` | `#E2E8F0` (slate-200) | Borders/dividers |
| `--primary` | `#4F46E5` (indigo-600) | Primary buttons, active nav, links |
| `--primary-soft` | `#EEF2FF` (indigo-50) | Active nav bg, soft badges |
| `--success` | `#059669` (emerald-600) | Income, Approved, Comfortable |
| `--warning` | `#D97706` (amber-600) | Moderate, Under Review |
| `--danger` | `#E11D48` (rose-600) | Expense, Rejected, High burden |
| `--info` | `#0284C7` (sky-600) | Submitted, info alerts |
| Sidebar bg | `#0B1220` (deep navy) with text `#CBD5E1`, active item bg `rgba(79,70,229,.18)` + left 3px primary bar | Sidebar |

Dark mode: background `#0B1220`, card `#111827`, border `#1F2937`, same accent hues lightened one step. Contrast must meet **WCAG AA**.

**Chart palette (colour-blind safe, in order):** `#4F46E5, #059669, #F59E0B, #0EA5E9, #E11D48, #8B5CF6, #14B8A6, #F97316, #64748B`. Income is always emerald, expense always rose, across the whole app.

### 3.2 Typography
- Font: **Inter** via `next/font` (fallback system-ui). Mono for reference IDs: `JetBrains Mono`.
- All currency/number displays use `font-variant-numeric: tabular-nums` and are **right-aligned in tables**.
- Scale: Page title `text-2xl font-semibold tracking-tight`; section title `text-lg font-semibold`; card label `text-sm text-muted-foreground`; KPI value `text-3xl font-semibold`; body `text-sm` (14px); helper/error `text-xs`.
- Currency format: `₹1,25,000.00` (Indian grouping). Compact in charts: `₹1.2L`, `₹3.5Cr`.

### 3.3 Spacing, radius, elevation
- 4px base grid. Use only: 4, 8, 12, 16, 24, 32, 48.
- Card: `rounded-xl border bg-card shadow-sm`, padding `p-5` (mobile `p-4`). Hover on clickable cards: `shadow-md` + `border-primary/30`, `transition 150ms`.
- Buttons/inputs: height **40px** (`h-10`), radius `rounded-lg`. Small: 32px. Large CTA: 48px.
- Focus ring: `ring-2 ring-primary/40 ring-offset-2` on all interactive elements. Minimum touch target 44px on mobile.

### 3.4 App shell and alignment
- **Desktop (≥1024px):** fixed left sidebar **264px** (collapsible to **72px** icon-only, state persisted), sticky top bar **64px** (page breadcrumb left; right side: global "Add transaction" button, notification bell with unread badge, theme toggle, user avatar menu).
- **Tablet (768–1023px):** sidebar collapsed to icon rail.
- **Mobile (<768px):** sidebar becomes a slide-in `Sheet` drawer opened by a hamburger; add a **bottom tab bar** (Dashboard, Transactions, Add (+ center FAB), Loans, More).
- Content container: `max-w-[1280px] mx-auto`, horizontal padding `px-4 md:px-6 lg:px-8`, vertical `py-6`.
- Page structure: `PageHeader` (title + one-line description left, primary actions right, wraps on mobile) → filters bar → content.
- Grids: KPI cards `grid gap-4 sm:grid-cols-2 xl:grid-cols-4`; chart rows `grid gap-6 lg:grid-cols-3` (main chart spans 2, side chart spans 1). All cards in a row share equal height (`h-full`).
- Tables: sticky header, zebra off, row hover `bg-slate-50`, numeric columns right-aligned, actions in a trailing `⋯` dropdown; on mobile tables collapse into **stacked card rows**. Pagination (25/page) with server-side sorting and filtering.
- Forms: single column on mobile, two columns on `md+`; labels above inputs; required marker; inline error text under field in danger colour with icon; submit button bottom-right, disabled + spinner while submitting.
- Every list page needs a **meaningful empty state** (icon, headline, one-line help, primary CTA) and **skeleton loaders** (never blank flashes). Destructive actions use `ConfirmDialog`. Success/failure feedback via toasts (sonner).

### 3.5 Component conventions
- `StatCard`: label, big value, delta chip (▲ emerald / ▼ rose) vs previous period, optional icon in a 40px tinted circle.
- `StatusBadge`: pill with dot. Mapping: Draft=slate, Submitted=sky, Under Review=amber, Additional Documents Required=orange, Approved=emerald, Rejected=rose, Closed=slate-dark.
- `MoneyText`: income `+₹…` emerald, expense `-₹…` rose, neutral default.
- `EligibilityMeter`: horizontal segmented gauge (green/amber/red) with marker at user's EMI-to-income ratio.
- Charts: rounded bars (radius 4), no heavy gridlines (horizontal dashed only), custom tooltip card matching app card style, legend below on mobile, `ResponsiveContainer` always, accessible `aria-label` + a "View as table" toggle.
- Animations: subtle only (150–250ms fade/slide). Respect `prefers-reduced-motion`.

## 4. Database (Prisma + PostgreSQL)

All money fields `Decimal @db.Decimal(14,2)`; rates `Decimal(5,2)`. Add `@@index` on every foreign key and on common filters. Use `onDelete: Cascade` from User to owned data. Use `$transaction` for multi-step writes (import commit, status change + history + notification).

```prisma
enum Role { USER ADMIN }
enum EmploymentType { SALARIED SELF_EMPLOYED BUSINESS FREELANCER STUDENT RETIRED OTHER }
enum TransactionType { INCOME EXPENSE }
enum PaymentMethod { CASH UPI CARD BANK_TRANSFER OTHER }
enum TransactionSource { MANUAL IMPORT AGGREGATOR_DEMO }
enum Category { FOOD SHOPPING TRAVEL RENT ELECTRICITY_BILLS EDUCATION MEDICAL EMI SALARY BUSINESS_INCOME FREELANCE_INCOME OTHER }
enum ImportStatus { UPLOADED PARSED REVIEWING COMPLETED FAILED CANCELLED }
enum LoanType { PERSONAL HOME EDUCATION VEHICLE OTHER }
enum ApplicationStatus { DRAFT SUBMITTED UNDER_REVIEW ADDITIONAL_DOCUMENTS_REQUIRED APPROVED REJECTED CLOSED }
enum DocumentType { IDENTITY_PROOF ADDRESS_PROOF SALARY_SLIP BANK_STATEMENT EMPLOYMENT_PROOF OTHER }
enum DocumentStatus { PENDING UPLOADED VERIFIED REJECTED }

model User {
  id String @id @default(cuid())
  name String
  email String @unique
  passwordHash String
  role Role @default(USER)
  emailVerified DateTime?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  profile UserProfile?
  transactions Transaction[]
  imports TransactionImport[]
  applications LoanApplication[]
  calculations LoanCalculation[]
  notifications Notification[]
  importPresets ImportMappingPreset[]
}

model UserProfile {
  id String @id @default(cuid())
  userId String @unique
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  phone String?
  dateOfBirth DateTime?
  city String?
  employmentType EmploymentType?
  employerName String?
  monthlyIncome Decimal? @db.Decimal(14,2)
  existingMonthlyEmi Decimal @default(0) @db.Decimal(14,2)
  otherMonthlyObligations Decimal @default(0) @db.Decimal(14,2)
  consentFinancialProcessing Boolean @default(false)
  consentAcceptedAt DateTime?
  updatedAt DateTime @updatedAt
}

model Transaction {
  id String @id @default(cuid())
  userId String
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  amount Decimal @db.Decimal(14,2)            // always positive; direction via transactionType
  transactionType TransactionType
  category Category
  paymentMethod PaymentMethod
  source TransactionSource @default(MANUAL)
  description String
  transactionDate DateTime
  isOwnAccountTransfer Boolean @default(false) // excluded from analytics
  fingerprint String?                          // hash for duplicate detection
  possibleDuplicateOfId String?                // soft link when fuzzy-matched
  importId String?
  import TransactionImport? @relation(fields:[importId], references:[id], onDelete: SetNull)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@index([userId, transactionDate])
  @@index([userId, category])
  @@index([userId, transactionType])
  @@index([importId])
  @@unique([userId, fingerprint])
}

model TransactionImport {
  id String @id @default(cuid())
  userId String
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  fileName String
  fileType String                // csv | xlsx | pdf
  sourcePlatform String          // GOOGLE_PAY | PHONEPE | BHIM | PAYTM | BANK | OTHER
  status ImportStatus @default(UPLOADED)
  columnMapping Json?
  totalRows Int @default(0)
  importedRows Int @default(0)
  skippedDuplicates Int @default(0)
  skippedTransfers Int @default(0)
  failedRows Int @default(0)
  errorReport Json?              // [{row, reason}]
  createdAt DateTime @default(now())
  completedAt DateTime?
  transactions Transaction[]
  @@index([userId, createdAt])
}

model ImportMappingPreset {        // saved column mappings per platform
  id String @id @default(cuid())
  userId String
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  name String
  sourcePlatform String
  mapping Json
  createdAt DateTime @default(now())
  @@index([userId])
}

model LoanCalculation {
  id String @id @default(cuid())
  userId String
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  kind String                       // EMI | ELIGIBILITY | COMPARISON
  label String?
  inputs Json
  results Json
  createdAt DateTime @default(now())
  @@index([userId, createdAt])
}

model LoanApplication {
  id String @id @default(cuid())
  userId String
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  loanType LoanType
  lenderName String
  requestedAmount Decimal @db.Decimal(14,2)
  interestRate Decimal @db.Decimal(5,2)
  tenureMonths Int
  applicationDate DateTime?
  applicationReference String?
  status ApplicationStatus @default(DRAFT)
  reviewComment String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  documents Document[]
  history ApplicationStatusHistory[]
  @@index([userId, status])
  @@index([status])
}

model Document {
  id String @id @default(cuid())
  applicationId String
  application LoanApplication @relation(fields:[applicationId], references:[id], onDelete: Cascade)
  userId String
  documentType DocumentType
  status DocumentStatus @default(PENDING)
  fileName String?
  storageKey String?              // private key, never a public URL
  mimeType String?
  sizeBytes Int?
  uploadedAt DateTime?
  createdAt DateTime @default(now())
  @@index([applicationId])
  @@unique([applicationId, documentType]) // one active slot per type (replace = overwrite)
}

model ApplicationStatusHistory {
  id String @id @default(cuid())
  applicationId String
  application LoanApplication @relation(fields:[applicationId], references:[id], onDelete: Cascade)
  fromStatus ApplicationStatus?
  toStatus ApplicationStatus
  changedById String
  changedByRole Role
  comment String?
  createdAt DateTime @default(now())
  @@index([applicationId, createdAt])
}

model Notification {
  id String @id @default(cuid())
  userId String
  user User @relation(fields:[userId], references:[id], onDelete: Cascade)
  title String
  message String
  link String?
  readAt DateTime?
  createdAt DateTime @default(now())
  @@index([userId, readAt])
}
```

Seed: 1 admin (`admin@loanwise.demo`), 2 demo users, ~200 fictional transactions over 6 months, 3 applications in different statuses. Print demo credentials in the README.

## 5. Core business logic (pure, tested functions)

### 5.1 EMI (`/lib/finance/emi.ts`)
- `EMI = P·r·(1+r)^n / ((1+r)^n − 1)`, `r = annualRate / 12 / 100`.
- If `annualRate === 0`: `EMI = P / n`.
- Validate `P > 0`, `n ∈ [1, 480]`, `rate ∈ [0, 50]`.
- Return `{ emi, totalInterest, totalPayment, interestPercentOfTotal }`. Round to 2 decimals using ROUND_HALF_UP on the displayed value only.
- `amortization.ts`: per-month `{ month, date, opening, emi, principalPaid, interestPaid, closing }`; last instalment adjusts for rounding so closing = 0. Also yearly roll-up.
- Unit tests: known values (e.g. ₹10,00,000 @ 10% for 60 months), 0% rate, 1-month tenure, rounding closure.

### 5.2 Affordability (`affordability.ts`) with configurable rules in `/config/eligibility-rules.ts`
```
totalExistingEmi = confirmedExistingEmi + otherObligations
totalEmi = totalExistingEmi + newEmi
emiToIncomeRatio = totalEmi / monthlyIncome * 100
remainingIncome = monthlyIncome - totalEmi
```
Default thresholds (editable constants + shown in UI "How we estimate" panel):
- **Comfortable:** ratio ≤ 40%
- **Moderate:** 40% < ratio ≤ 55%
- **High repayment burden:** ratio > 55%
Also warn if `remainingIncome` < a configurable minimum living buffer (default 25% of income). Optionally compute **maximum affordable loan** for a target ratio (inverse EMI formula) for given rate/tenure. Output human-readable explanation bullets ("Your total EMIs would be 47% of income, which is above the comfortable 40% level…").
Disclaimer text (always visible): *"This is an estimate based on the information you provided. Actual loan approval depends on each lender's policies, credit score/history, and document verification. LoanWise does not guarantee approval."*

### 5.3 Income/EMI confirmation flow
Transaction data is **supporting evidence only**. On the Eligibility page show:
1. "Suggested income from your data": median of last 3 months' income-type credits categorized Salary/Business/Freelance, shown with a "based on N transactions" note.
2. "Detected possible EMIs": recurring debits categorized EMI or with repeating amount+merchant pattern.
3. User **must edit/confirm** both numbers (editable inputs, pre-filled, with "Use suggestion" buttons) before calculation runs. Profile values are the fallback. Never auto-assume credits are salary.

## 6. API (REST Route Handlers, all Zod-validated)

Auth/user: `POST /api/auth/register`, Auth.js handlers at `/api/auth/[...nextauth]`, `GET|PATCH /api/profile`, `POST /api/profile/consent`, `POST /api/account/export` (JSON download), `DELETE /api/account` (full data deletion with password re-confirm, also deletes stored files).

Transactions: `GET /api/transactions` (filters: from, to, preset daily/weekly/monthly, category, paymentMethod, type, search, page, sort), `POST`, `GET|PATCH|DELETE /api/transactions/[id]` (edit/delete allowed for MANUAL; for IMPORT allow category edit and delete only), `POST /api/transactions/bulk-delete`.

Import: `POST /api/imports` (upload + validate + parse → returns importId, detected columns, preview, suggested mapping), `PATCH /api/imports/[id]/mapping`, `GET /api/imports/[id]/preview` (normalized rows with suggested category, duplicate flags, transfer flags, row errors), `POST /api/imports/[id]/commit` (accepts user-corrected rows; single DB transaction), `GET /api/imports` (history), `GET /api/imports/[id]` (details + error report), `DELETE /api/imports/[id]` (optionally remove its transactions), `GET|POST|DELETE /api/imports/presets`.

Aggregator demo: `GET /api/aggregator/providers`, `POST /api/aggregator/consent` (mock), `POST /api/aggregator/sync` (returns fictional mock transactions through the same normalization/dedupe pipeline, source `AGGREGATOR_DEMO`).

Analytics: `GET /api/analytics/summary`, `/category`, `/trend`, `/payment-methods`, `/income-vs-expense` (all accept the same filters as transactions; exclude `isOwnAccountTransfer`).

Loans: `POST /api/loans/emi`, `POST /api/loans/eligibility`, `POST /api/loans/compare`, `GET|POST|DELETE /api/loans/calculations` (saved calculations).

Applications: `GET|POST /api/applications`, `GET|PATCH|DELETE /api/applications/[id]` (users can edit fields only in DRAFT or ADDITIONAL_DOCUMENTS_REQUIRED; they can move DRAFT→SUBMITTED but **cannot** set review statuses), `GET /api/applications/[id]/history`.

Documents: `GET /api/applications/[id]/documents`, `POST` (multipart upload), `PUT /api/documents/[id]` (replace), `DELETE /api/documents/[id]`, `GET /api/documents/[id]/download` (authorizes, then returns a short-lived signed URL or streams the file).

Notifications: `GET /api/notifications`, `PATCH /api/notifications/[id]/read`, `POST /api/notifications/read-all`.

Admin (role=ADMIN enforced in **both** middleware and handler): `GET /api/admin/applications` (filters/search/pagination), `GET /api/admin/applications/[id]`, `PATCH /api/admin/applications/[id]/status` (status + comment; writes history + creates user notification in one DB transaction; validate allowed transitions), `GET /api/admin/stats`.

## 7. Statement import engine (details)

Pipeline: **upload → validate → detect/parse → map columns → normalize → categorize → transfer detection → duplicate detection → review UI → confirm → commit → history**.

- **Validation:** allowed `.csv .xlsx .pdf`; max 10 MB; verify MIME **and** magic bytes; reject macros/odd types; reject files > 20,000 rows with a clear message. Never trust file names.
- **Parsers:** CSV via PapaParse (auto-detect delimiter, header row, skip preamble lines). XLSX via SheetJS (sheet selector if multiple sheets; detect header row). PDF via `pdfjs-dist` text extraction with line/table reconstruction; if the structure is unrecognised, show "This PDF layout isn't supported yet, try CSV/XLSX or map columns manually" rather than failing silently. PDF support is "best effort" and labelled so.
- **Configurable platform presets** in `/lib/import/presets.ts` (Google Pay, PhonePe, BHIM, Paytm, Generic Bank) containing header aliases (e.g. Date/Txn Date/Value Date; Details/Narration/Description; Debit/Withdrawal; Credit/Deposit; Amount + Dr/Cr; Status). **Do not assume any platform provides CSV.** The **column-mapping UI** must always be available: dropdown per target field (date, description, amount, debit, credit, type, status), date-format picker (DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD, DD-MMM-YYYY), amount style (single signed column / separate debit & credit / amount + Dr/Cr column), and "Save as preset".
- **Normalize** to `{ date, description, amount (positive Decimal), type, paymentMethod (UPI for UPI platforms), rawRow, rowNumber }`. Skip rows with failed/pending status from payment apps. Strip ₹, commas, Dr/Cr suffixes, parenthesised negatives.
- **Categorize** (rule engine in `categorize.ts`, keyword → category map, user-correctable): e.g. swiggy/zomato/restaurant→Food, amazon/flipkart→Shopping, uber/ola/irctc/fuel→Travel, rent→Rent, electricity/bescom/tneb/recharge/broadband→Electricity & Bills, school/college/course→Education, pharmacy/hospital/apollo→Medical, "emi"/"loan repayment"/NACH→EMI, salary/payroll→Salary. Unknown → Other. Show a "confidence" dot; low-confidence rows highlighted for review.
- **Own-account transfer detection:** description patterns ("self", "own account", "to savings", user's own name, "credit card payment", "wallet top-up") + matched equal-amount debit/credit pair within 2 days. Mark `isOwnAccountTransfer = true`, show in review with a toggle, **excluded from expenses/income by default**.
- **Duplicate detection:** `fingerprint = sha256(userId|date(YYYY-MM-DD)|amount|type|normalizedDescription)`. (1) Exact fingerprint match against DB or within the file → skip as duplicate. (2) **Fuzzy match against MANUAL entries**: same amount + type, date ±1 day, description similarity ≥ 0.6 (token overlap) → flag "Possible duplicate of your manual entry" with side-by-side compare; user chooses **Skip import / Keep both / Merge (keep manual, link source)**. This guarantees no double counting.
- **Review screen:** virtualized table, inline category dropdown, row checkboxes, bulk category set, filters (All / Needs review / Duplicates / Transfers / Errors), summary strip (found, importable, duplicates, transfers, errors, total credit, total debit). Confirmation dialog before commit. Commit runs in a single DB transaction; update the import record counts and `errorReport`.
- **Import history page:** list with platform, file, date, counts, status, "View report" (downloadable failed/skipped rows CSV), "Undo import" (deletes that import's transactions after confirmation).
- Show consent checkbox before first import: *"I consent to LoanWise processing my uploaded financial data to provide analytics."* Store in profile.

## 8. Page specifications

1. **Landing:** sticky nav (logo, Features, How it works, Login, Get started), hero (headline, subtext, CTA, product mock screenshot built with real components + seed data labelled "Sample"), 6-feature grid, 3-step "how it works", trust/security section, disclaimer footer. Fully responsive.
2. **Register:** name, email, password (strength meter), confirm password, terms + financial-data consent checkbox. Split layout on desktop (form left, brand panel right), single column mobile.
3. **Login:** email/password, show/hide password, error handling, rate limiting (5 attempts / 15 min), redirect to `callbackUrl`.
4. **Dashboard:** greeting; month selector; 4 KPI cards (Income, Expenses, Existing EMI, Remaining cash flow) with delta vs last month; "Calculated cash flow, not your bank balance" info tooltip; income-vs-expense area chart; category donut; recent 8 transactions; active loan applications summary; quick actions (Add transaction, Import statement, Check eligibility, Calculate EMI); eligibility snapshot card; unread notifications.
5. **Transactions:** filter bar (date presets + custom range, category, payment method, type, source, search), summary chips, table, add/edit modal (react-hook-form + Zod), delete confirm, bulk delete, CSV export of filtered results. Source badge (Manual / Imported / Demo). Imported rows: edit category only.
6. **Add Transaction:** modal opened from topbar button and page; fields exactly per spec (type toggle Income/Expense, amount with ₹ prefix, category (filtered by type), payment method, description, date default today, no future date beyond +0 days unless allowed).
7. **Import Statements:** stepper (1 Upload → 2 Map columns → 3 Review → 4 Confirm → 5 Done), platform selector with help text on how to export from each app/bank, drag-and-drop zone, "Account Aggregator (coming soon / demo)" card linking to Bank Connect demo.
8. **Financial Analytics:** global filters; KPI row; income vs expense (grouped bar by day/week/month); monthly spending trend (line); category breakdown (donut + ranked list); payment-method breakdown (bar); top 5 merchants/descriptions; table toggle for each chart; export.
9. **Loan Eligibility:** left form (income [confirm], employment, existing EMIs [confirm], other obligations, desired amount, rate, tenure) with suggestion chips from transaction data; right results panel (EMI, total EMI, ratio, remaining income, status badge + `EligibilityMeter`, explanation bullets, max affordable loan, "Save calculation", "Start application with these values"); disclaimer always visible.
10. **EMI Calculator:** sliders + numeric inputs (amount ₹1L–₹10Cr, rate 0–30%, tenure 1–40 yrs toggle months/years), live results, principal-vs-interest donut, amortization table (monthly/yearly toggle, CSV download), "Add to comparison", "Save".
11. **Loan Comparison:** up to 4 scenarios as columns/cards, editable inline, comparison table (EMI, total interest, total payment, interest %), grouped bar chart + balance-over-time line chart, "Best" badges (lowest EMI / lowest total interest), save comparison.
12. **Loan Applications:** status tabs with counts, cards/table, create via multi-field form (all fields in spec), search, filters.
13. **Application Details:** header with status badge and actions; details card (editable when allowed); **vertical timeline** (status history with dates, who changed, comments); document checklist panel with per-document upload/replace/delete/download and progress bar (X of N uploaded); admin review comment shown read-only; submit button (validates required docs warning).
14. **Documents:** all documents across applications grouped by application, filter by type/status, upload dialog (select application + type), file preview via signed URL, replace/delete.
15. **Profile & Settings:** Profile tab (personal + financial profile: monthly income, employment, existing EMI, other obligations), Security tab (change password), Privacy tab (consent toggle, **export my data**, **delete my account and all data** with typed confirmation), Preferences tab (theme, default date range), Notifications list.
16. **Admin Dashboard:** stats cards (total, submitted, under review, approved, rejected, avg processing time), status distribution chart, applications-over-time chart, filterable table, detail page with applicant info, loan details, document checklist (view via signed URL, mark verified/rejected), status update form with required comment, full history timeline.
17. **Bank Connect (DEMO):** clearly labelled demo banner. Flow: choose institution (mock list) → consent screen explaining data scope/duration/purpose (as in RBI Account Aggregator framework) → mock approval → mock data sync through the real pipeline → results. Include a text note that real integration requires an RBI-licensed Account Aggregator / FIU registration. Implement behind an `AggregatorProvider` interface so a real provider can replace `mock-provider.ts`.
18. Also build: 404, 403 (forbidden), error boundary, loading skeletons per route.

## 9. Security checklist (implement and test)
- Next.js middleware protects `(app)` and `(admin)` routes; handlers re-check session + ownership (`where: { id, userId }`) + role. Return 404 (not 403) for other users' resources.
- Password hashing (argon2/bcrypt, cost ≥ 12), password policy, login rate limiting, generic error messages.
- Secure cookies (`httpOnly`, `sameSite=lax`, `secure` in prod), CSRF-safe patterns, security headers (CSP, X-Frame-Options, Referrer-Policy, HSTS in prod).
- Zod validation on every input including query params; limit pagination sizes.
- Prisma only (no raw string-built SQL).
- Uploads: allowed types `pdf, jpg, jpeg, png` for documents (max 5 MB); randomised storage keys; private bucket; signed URLs expire in ≤ 5 min; authorise before signing; never log file content; sanitise filenames.
- Data deletion deletes DB rows and stored files. Do not log sensitive financial data.
- Audit: status history is append-only.
- Add automated tests proving: user A cannot read/modify user B's transactions/applications/documents; normal user gets 403 on all `/api/admin/*`; users cannot set review statuses.

## 10. Quality bar
- Strict TypeScript, ESLint + Prettier, Husky pre-commit optional.
- Vitest unit tests for finance, parsers, categorizer, dedupe, transfer detection, authorization helpers.
- Playwright smoke: register → add transaction → import sample CSV → run eligibility → create application → upload document → admin updates status → user sees timeline update.
- Accessibility: semantic HTML, labels, `aria-live` for toasts and calculation results, keyboard navigable dialogs and menus, colour is never the only status indicator (icon + text too).
- README with setup, env vars, seed, demo credentials, architecture diagram (mermaid), demo-only features list, and Vercel deployment steps.
- Provide sample files in `/samples`: `gpay-sample.csv`, `phonepe-sample.csv`, `bank-sample.xlsx`, `bank-sample.pdf` (all fictional).

## 11. Expected deliverable
A fully working app where every module in the spec runs against the real database, the layout matches §3, and all demo-only parts are labelled.

---

# PART B: PHASE PROMPTS

### Phase 1: Setup, Auth, Dashboard shell
"Implement Phase 1 of `/docs/SPEC.md`: scaffold Next.js + TS + Tailwind + shadcn/ui; install all dependencies; set up design tokens (§3), Inter font, theme provider; build the full app shell (sidebar 264px/72px collapsible, topbar, mobile drawer + bottom tab bar, breadcrumbs); Auth.js credentials auth with registration, login, logout, middleware route protection, role in session; landing, login, register pages; dashboard page skeleton using `StatCard`, `EmptyState` and skeleton loaders (data wired in later phases, but no fake numbers; show empty states). Provide `.env.example`. Done when: I can register, log in, see a responsive shell, and unauthenticated users are redirected."

### Phase 2: Database and Prisma
"Implement Phase 2: write the Prisma schema exactly as in §4, create migrations, seed script with fictional data, Prisma client singleton, profile API (`GET/PATCH /api/profile`), consent endpoint, and the Profile page (personal + financial profile) fully wired. Add Zod validators in `/lib/validators`. Done when: migrations run clean, seed works, profile saves to DB, tests for validators pass."

### Phase 3: Manual transactions
"Implement Phase 3: transactions CRUD API with filters/pagination/sorting, Transactions page, Add/Edit modal, delete + bulk delete with confirmation, CSV export, category/payment-method/type/date filters, source badges. Enforce ownership and the rule that imported rows can only change category. Wire the dashboard Recent Transactions card. Done when: all CRUD works against Postgres and authorization tests pass."

### Phase 4: Statement import
"Implement Phase 4 per §7: validation, CSV/XLSX/PDF parsers, platform presets, column-mapping UI with saved presets, normalization, categorizer, own-account transfer detection, exact + fuzzy duplicate detection (including against manual entries), review screen, confirmation, atomic commit, import history with failed/skipped report and undo, consent gate, sample files, and the Account Aggregator DEMO flow through the same pipeline. Include unit tests for parsers, categorizer, dedupe and transfer detection. Done when: all sample files import correctly and re-importing the same file creates zero duplicates."

### Phase 5: Analytics
"Implement Phase 5: analytics API endpoints and the Financial Analytics page + full Dashboard wiring (KPIs with period deltas, income vs expense, monthly trend, category donut, payment-method bar, top merchants), all filters (daily/weekly/monthly/custom, category, payment method, type), chart table-view toggles, 'calculated cash flow ≠ bank balance' note. Exclude own-account transfers. Done when: totals on every chart reconcile with the transactions table for the same filters (add a test for that)."

### Phase 6: EMI and Eligibility
"Implement Phase 6 per §5: finance library with unit tests, EMI Calculator page (sliders, amortization monthly/yearly, CSV download, donut), Loan Comparison page (up to 4 scenarios, table + charts, best badges), Loan Eligibility page with the income/EMI confirmation flow, configurable rules, explanation bullets, max affordable loan, EligibilityMeter, disclaimer, save calculations, and 'Start application from this calculation'. Done when: calculations match the unit-test fixtures and the UI numbers equal API numbers."

### Phase 7: Applications and Documents
"Implement Phase 7: LoanApplication CRUD with the user-permission rules in §6, Applications list/detail pages, status timeline from history, document checklist per application, upload/replace/delete/download with private storage via `StorageProvider`, validation (type, size, magic bytes), signed URLs, Documents page, notifications (bell + list). Done when: a user can create → upload docs → submit, and cannot access another user's files; direct file URLs are never public."

### Phase 8: Admin, security hardening, deployment
"Implement Phase 8: admin dashboard + application review page + allowed-status-transition rules + comments + document verification + stats charts; RBAC in middleware and handlers; account export and full deletion; security headers, rate limiting, audit of all routes against §9; Playwright E2E smoke test; README; Vercel deployment config and env docs; final pass on responsiveness, empty/loading/error states and accessibility against §3 and §10. Report a checklist mapping every requirement in `/docs/SPEC.md` to its implemented file/route and mark anything not complete."

---

# PART C: FINAL AUDIT PROMPT

"Audit the whole repository against `/docs/SPEC.md`. For every module, page, API route, model and security requirement, list: ✅ implemented and verified / ⚠️ partial / ❌ missing, with file paths. Search the codebase for hardcoded financial numbers, placeholder buttons with no handlers, `TODO`, `any`, `console.log`, and unlabelled demo features. Fix everything marked ⚠️ or ❌, re-run typecheck, lint and tests, and show the final report."

