# School ERP — Brighton Academy

Single-school management workspace built with Next.js App Router, TypeScript, React and MongoDB.

## Frontend
The admin UI contains Dashboard, Students, Admissions, Examinations & Results, Fees & Manual Payments, Staff, Notices, Reports, Certificates, Hostel, Users & Permissions, and Settings. Existing module records remain illustrative local UI state until their APIs are connected.

## Backend foundation
- MongoDB through Mongoose with a reusable connection cache.
- Auth.js credentials provider using email and bcrypt password hashes.
- Eight-hour JWT session lifetime; inactive accounts cannot authenticate.
- User model with five school roles and module-level permission overrides.
- Server-side requirePermission and requireRole guards.
- Generic health endpoint at /api/health; no connection details are exposed.
- One-time initial administrator bootstrap; existing accounts are never overwritten.

## Setup
1. Run npm install.
2. Copy .env.example to .env.local.
3. Set a private MongoDB Atlas connection string in MONGODB_URI.
4. Generate AUTH_SECRET with a secure random generator (for example, openssl rand -base64 32).
5. Set AUTH_URL=http://localhost:3000 for local development.
6. Set ADMIN_NAME, ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 12 characters.
7. Run npm run create-admin once, then remove ADMIN_PASSWORD from the environment.
8. Start with npm run dev and check /api/health.

Never commit .env.local or share database credentials. Use a least-privilege MongoDB database user, HTTPS in production, hosting-provider environment variables and regular backups.

## Authentication and authorization
Auth.js handlers are available at /api/auth/*. The configured sign-in page is /login; the login screen and sign-out UI are the next authentication milestone. Every protected API handler must call requirePermission("module") or requireRole([...]) before accessing protected data. Hiding navigation items is not access control.

## Product boundaries
Single school only. No SaaS tenancy, payment gateway, attendance, timetable, parent/student portal, transport, SMS/WhatsApp, payroll or AI. Payments are entered manually. Sensitive records require audit trails and authorization on every read, write, export and download.

## Current status
This is the backend foundation only. Production data APIs, password reset, rate limiting and lockout policy, audit event store, file storage, and persistent module integration are not implemented yet. Run lint, typecheck and production build after installing dependencies and configuring environment variables before deployment.


## Phase 2 — School setup APIs

Initial MongoDB-backed setup endpoints are now available:

| Endpoint | Methods | Permission |
|---|---|---|
| `/api/school-profile` | GET, PUT | Settings |
| `/api/academic-years` | GET, POST | Settings |
| `/api/academic-years/:id` | PATCH | Settings |
| `/api/classes` | GET | Students |
| `/api/classes` | POST | Settings |
| `/api/classes/:id` | PATCH, DELETE (archive) | Settings |

These endpoints validate incoming data, check the signed-in user's module permissions on the server, and write audit events for successful changes. Class deletion is a soft archive to avoid immediately destroying class history. Academic-year activation deactivates the other years.

The school profile is stored as a single school record. Class sections are currently embedded in each class document; this keeps the initial setup API simple. A dedicated enrollment/section allocation model can be introduced with student admissions when required.

All module screens still need to be connected to these APIs. No live MongoDB connection or application build has been run from this repository session.

## Phase 2B — Student and admissions APIs

Student and admission records are now backed by MongoDB:

| Endpoint | Methods | Permission |
|---|---|---|
| `/api/students` | GET, POST | Students |
| `/api/students/:id` | GET, PATCH | Students |
| `/api/admissions` | GET, POST | Admissions |
| `/api/admissions/:id` | GET, PATCH | Admissions |
| `/api/admissions/:id/convert` | POST | Admissions + Students |

Student and application lists support pagination and search; student lists also support class, academic-year and status filters. Admission and student numbers are allocated using atomic MongoDB counters. Class sections and academic years are checked against the setup records before creating an application or student. Applications support pending, under-review, approved, rejected and waitlisted states; terminal approved/rejected states cannot be reopened through the current transition API. An approved application can be converted to a student, and the conversion endpoint returns the existing student on repeat calls rather than intentionally creating a second record. Conversion uses a MongoDB transaction, so the configured Atlas deployment must support transactions (replica set or sharded cluster).

Student/admission endpoints require authenticated module permissions and write audit events for create, update and conversion actions. These APIs are not public admission forms. Before production, add operational rate limiting, validate behavior against a live Atlas database, and run lint/typecheck/build; those checks have not been executed in this repository session.

## Phase 2C — Fees and manual payments APIs

The fee module now includes MongoDB-backed fee structures, student invoices and payment receipts:

| Endpoint | Methods | Permission |
|---|---|---|
| `/api/fee-structures` | GET, POST | Fees |
| `/api/fee-structures/:id` | PATCH | Fees |
| `/api/fee-invoices` | GET, POST | Fees |
| `/api/fee-invoices/:id` | GET | Fees |
| `/api/fee-invoices/:id/payments` | POST | Fees |
| `/api/fee-payments` | GET | Fees |

Fee structures contain itemized charges linked to a class and academic year. Invoices snapshot the fee items and student/class details at issuance. The API checks that the selected fee structure matches the student's class and academic year, and prevents duplicate invoices for the same student and fee structure. Payments support cash, cheque, UPI and bank transfer; non-cash methods require a transaction or cheque reference. Partial payments update the invoice balance, and receipt numbers are generated from atomic counters. Invoice balance updates and payment creation use a MongoDB transaction to keep both records consistent.

All fee endpoints require the signed-in user's Fees permission and successful writes are audited. The transaction endpoints require a MongoDB Atlas replica set or sharded cluster. No payment gateway or online checkout is included. Before production, test against a live database and run lint, typecheck and production build; these checks have not been executed in this repository session.

## Phase 2D — Examination and results APIs

Examination setup, marks entry, publication, rankings and report-card data are now backed by MongoDB:

| Endpoint | Methods | Permission |
|---|---|---|
| `/api/examinations` | GET, POST | Examinations |
| `/api/examinations/:id` | GET, PATCH | Examinations |
| `/api/examinations/:id/results` | GET, POST | Examinations |
| `/api/examinations/:id/publish` | POST | Examinations |
| `/api/examinations/:id/rankings` | GET | Examinations |
| `/api/examinations/:id/report-cards/:studentId` | GET | Examinations |

Examinations are configured per class and academic year with subjects, maximum/pass marks, dates and a configurable percentage-to-grade scale. Marks submission validates that each student belongs to the examination's class/year and has exactly one mark per subject; marks cannot exceed the subject maximum. Totals, percentage, grade and pass/fail status are calculated server-side. Results remain editable while the exam is in draft status. Publication is blocked until every active student in the class has a result; published results are locked. Class rankings use competition ranking (ties share the same rank), optionally filtered by section. Report-card data includes student identity, subject-wise marks, totals, grade, pass/fail and class-section rank, ready for a printable UI.

All examination routes require the Examinations permission. Marks saves and publication are audited. The current report-card endpoint returns structured JSON; a PDF/print rendering layer is a later UI/export step. Run lint, typecheck, production build and database integration tests before deployment; these checks have not been executed in this repository session.

