# LoanWise specification checklist

| Scope in SPEC.md | Implementation | Status |
| --- | --- | --- |
| §1–3 Framework, layouts, component system | `src/app/`, `src/components/layout/`, `src/components/ui/`, `src/app/globals.css` | Implemented. Keyboard skip navigation, route announcements, and the navigation drawer at a 320 px viewport were reviewed. A full WCAG and cross-page responsive review remains. |
| §4 Database models and seed | `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts` | Implemented. Auth.js uses the application user table and JWT sessions. The Prisma Auth.js adapter is not wired into the credentials flow. |
| §5 EMI and eligibility | `src/lib/finance/`, `src/lib/loans/`, `src/app/api/loans/`, calculator, comparison, and eligibility pages | Implemented and covered by finance fixtures. |
| §6 Auth, account, and profile endpoints | `src/app/api/auth/`, `src/app/api/account/`, `src/app/api/profile/` | Implemented with password confirmation and credential-bound sessions. File deletion spans both the database and storage provider. |
| §6–7 Transactions, statement imports, aggregator demo | `src/app/api/transactions/`, `src/app/api/imports/`, `src/app/api/aggregator/`, `src/lib/import/`, `samples/` | Implemented. Full large-file review performance and the entire sample-format browser matrix remain unverified. |
| §6, §8 Analytics and dashboard | `src/app/api/analytics/`, `src/components/features/analytics/`, dashboard page | Implemented with filters, CSV, chart tables and reconciliation tests. The dashboard shows the latest saved eligibility estimate when available. |
| §6, §8 Applications, documents, and notifications | `src/app/api/applications/`, `src/app/api/documents/`, `src/app/api/notifications/`, application feature components | Implemented. Signed links also require an authorized session. |
| §6, §8 Admin review | `src/app/api/admin/`, `src/lib/admin/`, `src/components/features/admin/` | Implemented with transitions, document review, comments, notifications, and charts. |
| §8 Account settings | `src/app/(app)/settings/`, profile and notifications pages | Implements password change, financial processing consent, export, account deletion, theme, and a default analytics date range stored on the current device. |
| §9 Security | `src/proxy.ts`, `next.config.ts`, `src/lib/auth/`, `src/lib/storage/`, unit and Playwright tests | Includes auth and owner checks, review transitions, same-origin write guard, storage validation, and response headers. Rate limits are per process. CSP permits inline scripts for Next.js. Full input validation and authorization test coverage across every route remains. |
| §10 Quality and deploy | `tests/unit/`, `tests/e2e/`, `playwright.config.ts`, `README.md`, `vercel.json`, `.env.example` | Unit and browser suites are available. A hosted deployment and live private cloud bucket verification require service configuration. |

## API audit

Routes are under `src/app/api`. The table records source review and the scope of automated coverage.

| Route files | Validation and access controls | Verification |
| --- | --- | --- |
| `auth/register`, `auth/[...nextauth]` | Registration and credentials schemas, password hashing, generic login errors, Auth.js CSRF handling, and local rate limiting | Signup, login, and invalidated sessions covered in the browser flow. Shared rate limiting across production instances is pending. |
| `transactions`, `transactions/[id]`, `transactions/bulk-delete` | Session and ownership, bounded list query, create/update validation and validated resource IDs | Browser flow covers creation and cross-user read, update, and delete rejection. Bulk-delete coverage is pending. |
| `imports`, `imports/[id]`, `imports/[id]/mapping`, `imports/[id]/preview`, `imports/[id]/commit`, `imports/presets` | Session and ownership, upload validation, mapping and commit schemas, and a strict delete flag | Browser flow covers CSV upload through commit and rejection of a malformed deletion flag. Unit tests parse all four sample files. Browser coverage for the other sample formats and preset authorization is pending. |
| `profile`, `profile/consent`, `aggregator/providers`, `aggregator/consent`, `aggregator/sync` | Session required; validation for mutation bodies; aggregator data is fictional | Route-specific browser coverage is pending. |
| `loans/[action]`, `analytics/[report]` | Session required, input schemas, and user-scoped calculations and aggregates | Finance and reconciliation unit tests. Eligibility and draft creation covered in the browser flow. |
| `applications/[[...path]]`, `documents/[[...path]]`, `notifications/[[...path]]` | Session and ownership, application and upload schemas, expiry on signed previews, and restricted applicant transitions | Browser workflow covers submission, document access, history, and marking all notifications read. |
| `admin/[...path]` | Requires the current Admin role; validates search, review transitions, and document review | Browser workflow covers the applicant access-denied page, rejection at every admin API endpoint, statistics, transitions, and document preview. |
| `account/[[...action]]` | Session required, export scoped to account, password confirmation for password change and deletion | Browser workflow covers export, password change, and deletion using local storage. Hosted deletion verification is pending. |

## Local verification

The final audit passed TypeScript, ESLint, 47 unit tests, and the extended Chrome workflow on a disposable database. The Webpack production build passed and emitted the compiled Tailwind CSS. The managed Windows environment required retrying transient build-directory writes outside the project configuration. The default Turbopack build could not create its dependency junction there. Hosted deployment and private storage still need verification.

## Production deployment

LoanWise runs at https://loanwise-three.vercel.app. Vercel applies the Prisma migrations, and the Supabase integration supplies the production database and storage settings. The server uses the isolated loanwise database schema and the private loanwise-private bucket.

The live smoke test passed registration, sign-in, dashboard access, applicant role restrictions, draft creation, private PDF upload and download, rejection of anonymous document access, and deletion of the fictional account and its document. A production administrator account still needs to be provisioned.
