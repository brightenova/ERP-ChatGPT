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
