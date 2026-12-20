# School ERP — Brighton Academy

Single-school management workspace built with Next.js App Router, TypeScript, React and MongoDB.

## Frontend
The admin UI contains Dashboard, Students, Admissions, Examinations & Results, Fees & Manual Payments, Staff, Notices, Reports, Certificates, Hostel, Users & Permissions, and Settings. Students, Admissions, Examinations & Results, Fees & Manual Payments, Staff, Notices, and Reports & Analytics are connected to backend APIs; remaining module screens are being integrated incrementally.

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
Auth.js handlers are available at /api/auth/*. The configured sign-in page is /login. Every protected API handler must call requirePermission("module") or requireRole([...]) before accessing protected data. Hiding navigation items is not access control.

## Product boundaries
Single school only. No SaaS tenancy, payment gateway, attendance, timetable, parent/student portal, transport, SMS/WhatsApp, payroll or AI. Payments are entered manually. Sensitive records require audit trails and authorization on every read, write, export and download.

## API status

### Phase 2 — School setup
| Endpoint | Methods | Permission |
|---|---|---|
| /api/school-profile | GET, PUT | Settings |
| /api/academic-years | GET, POST | Settings |
| /api/academic-years/:id | PATCH | Settings |
| /api/classes | GET | Students |
| /api/classes | POST | Settings |
| /api/classes/:id | PATCH, DELETE (archive) | Settings |

### Phase 2B — Students and admissions
| Endpoint | Methods | Permission |
|---|---|---|
| /api/students | GET, POST | Students |
| /api/students/:id | GET, PATCH | Students |
| /api/admissions | GET, POST | Admissions |
| /api/admissions/:id | GET, PATCH | Admissions |
| /api/admissions/:id/convert | POST | Admissions + Students |

Lists support pagination and search. Admissions can be converted into students using an idempotent MongoDB transaction. Transaction support requires an Atlas replica set or sharded cluster.

### Phase 2C — Fees and manual payments
| Endpoint | Methods | Permission |
|---|---|---|
| /api/fee-structures | GET, POST | Fees |
| /api/fee-structures/:id | PATCH | Fees |
| /api/fee-invoices | GET, POST | Fees |
| /api/fee-invoices/:id | GET | Fees |
| /api/fee-invoices/:id/payments | POST | Fees |
| /api/fee-payments | GET | Fees |

Fee invoices snapshot charges and student details. Payments support cash, cheque, UPI and bank transfer. Invoice balance updates and payment creation use a MongoDB transaction. No payment gateway is included.

### Phase 2D — Examinations and results
| Endpoint | Methods | Permission |
|---|---|---|
| /api/examinations | GET, POST | Examinations |
| /api/examinations/:id | GET, PATCH | Examinations |
| /api/examinations/:id/results | GET, POST | Examinations |
| /api/examinations/:id/publish | POST | Examinations |
| /api/examinations/:id/rankings | GET | Examinations |
| /api/examinations/:id/report-cards/:studentId | GET | Examinations |

Marks and grades are calculated server-side. Publication requires a result for every active student in the class. Published results are locked; ranking uses competition ranking. Report-card API currently returns structured data for a future printable UI.

### Phase 2E — Staff management
| Endpoint | Methods | Permission |
|---|---|---|
| /api/staff | GET, POST | Staff |
| /api/staff/:id | GET, PATCH | Staff |
| /api/staff/departments | GET, POST | Staff |
| /api/staff/departments/:id | PATCH | Staff |

Staff profiles include generated employee IDs, contact details, department/designation, employment type, joining date, qualifications, assigned subjects, emergency contact and status (active, on leave, inactive or resigned). Departments maintain their allowed designation list. Staff records are never hard-deleted through these endpoints; status changes preserve employment history. Department deactivation is blocked while staff records remain linked. Staff profile and department changes are audited. Payroll and salary data are intentionally excluded.

File uploads and private document storage are not part of this phase; staff document metadata and private Cloudflare R2 uploads should be added with the dedicated storage implementation rather than accepting public file URLs.

### Phase 2F — Notices and communication
| Endpoint | Methods | Permission |
|---|---|---|
| /api/notices | GET, POST | Notices |
| /api/notices/:id | GET, PATCH | Notices |
| /api/notices/publish-due | POST | CRON_SECRET bearer token |

Notices support categories, audience targeting (all students/staff, students, parents, staff, a specific class or hostel residents), pinning, draft/scheduled/published/archived states, publication timestamps and optional expiry. Class-targeted notices are validated against active class records. Published notice content is locked; archive and create a revised notice instead. Status changes and edits are audited.

Scheduled publication is performed by the protected /api/notices/publish-due endpoint. Configure your hosting scheduler to POST to this endpoint with Authorization: Bearer <CRON_SECRET>. Set CRON_SECRET to a long random value. Set SYSTEM_AUDIT_ACTOR_ID to the MongoDB ObjectId of the school administrator account used as the system scheduler's audit actor. The scheduler will not run if either setting is missing or invalid. This endpoint is intended for a trusted server-side scheduler only; do not call it from the browser.

No email, SMS, WhatsApp or parent/student portal delivery is included. Notices are stored in the ERP and can be surfaced in internal staff/admin screens; audience delivery channels are future work.

## Validation and deployment
All module APIs enforce server-side permissions and validate request data. Configure MongoDB Atlas for transaction support. No live database integration, lint, typecheck or production build has been executed in this repository session; run these checks before deployment.


### Phase 2G — Reports and analytics
| Endpoint | Method | Permission |
|---|---|---|
| /api/reports/overview | GET | Reports |
| /api/reports/students | GET | Reports |
| /api/reports/admissions | GET | Reports |
| /api/reports/fees | GET | Reports |
| /api/reports/examinations | GET | Reports |
| /api/reports/staff | GET | Reports |

Reports return aggregate-only, export-ready JSON (not student/staff personal records). Optional `from` and `to` filters use inclusive calendar dates; `academicYearId` filters year-aware student, fee, admission and examination data where applicable. Fee collection trends are based on actual payment dates and payment methods. Examination analytics include published examinations only. Report reads are recorded in the audit log. CSV/PDF generation and wiring the Reports UI to live endpoints remain follow-up work.


### Phase 2H — Certificates and student document register
| Endpoint | Methods | Permission |
|---|---|---|
| /api/certificate-templates | GET, POST | Certificates |
| /api/certificate-templates/:id | PATCH | Certificates |
| /api/certificates | GET, POST | Certificates |
| /api/certificates/:id | GET, PATCH (draft only) | Certificates |
| /api/certificates/:id/issue | POST | Certificates |
| /api/certificates/:id/revoke | POST | Certificates |
| /api/certificates/verify?number=... | GET | Certificates |
| /api/student-documents | GET, POST | Certificates |
| /api/student-documents/:id | PATCH | Certificates |

Certificate drafts snapshot the selected template and student identity/class details at creation. Issuing assigns a unique CRT certificate number; issued certificates are immutable and may only be revoked with a reason. Verification is an authenticated internal lookup. Student document records track requested/received/verified/rejected states and never accept client-supplied storage paths. Binary uploads, signed downloads and document previews are intentionally deferred until private Cloudflare R2 storage is implemented; do not store public file URLs.


### Phase 2I — Hostel management
| Endpoint | Methods | Permission |
|---|---|---|
| /api/hostels | GET, POST | Hostel |
| /api/hostels/:id | GET, PATCH | Hostel |
| /api/hostel-rooms | GET, POST | Hostel |
| /api/hostel-rooms/:id | PATCH | Hostel |
| /api/hostel-allocations | GET, POST | Hostel |
| /api/hostel-allocations/:id | GET | Hostel |
| /api/hostel-allocations/:id/transfer | POST | Hostel |
| /api/hostel-allocations/:id/checkout | POST | Hostel |
| /api/hostel/reports/occupancy | GET | Hostel |

Hostels support boys, girls and mixed categories; rooms track capacity, facilities and active status. Allocations snapshot student, hostel, room and academic-year details. Active-only unique indexes prevent a student from holding multiple beds and prevent two students from occupying the same bed. Gender-specific hostels validate the student's recorded gender. Transfers atomically close the previous allocation and create the replacement allocation; MongoDB transaction support (Atlas replica set or sharded cluster) is required. Check-outs preserve allocation history. Room capacity cannot be reduced below occupancy, and rooms/hostels with active residents cannot be deactivated. Occupancy reports return hostel and room-level capacity, occupied and vacant counts. Every endpoint requires the Hostel permission and records sensitive reads and changes in the audit log.


### Phase 2J — Users and permissions
| Endpoint | Methods | Access |
|---|---|---|
| /api/users | GET, POST | School Admin |
| /api/users/:id | GET, PATCH | School Admin |
| /api/users/:id/password | POST | School Admin |\n| /api/account/password | POST | Authenticated user (including forced first-login change) |

Only an active School Admin can create and administer accounts. New accounts require a unique email and an initial password of at least 12 characters; passwords are bcrypt-hashed and new/reset accounts are flagged to change their password. Account updates support role assignment, active/inactive status and explicit per-module permission overrides; omitted overrides inherit the role defaults. The system prevents an administrator from disabling or demoting their own account and prevents removal of the final active School Admin. Accounts are deactivated rather than deleted. User list/detail access and all administrative changes are audited. Authorization helpers reload the active user and current role/permissions from MongoDB on every guarded API request, so role changes, permission changes and deactivation take effect without waiting for a JWT session to expire. New and administrator-reset accounts must change their password before accessing protected APIs. The authenticated password-change endpoint verifies the current password, applies bcrypt hashing and clears that requirement. The Users UI is not yet wired to these endpoints.


### Phase 2K — Settings and administration
| Endpoint | Methods | Access |
|---|---|---|
| /api/school-profile | GET, PUT | Settings permission |
| /api/academic-years | GET, POST | Settings permission |
| /api/academic-years/:id | PATCH | Settings permission |
| /api/classes | GET, POST | Students (GET), Settings (POST) |
| /api/classes/:id | PATCH, DELETE (archive) | Settings permission |
| /api/system-settings | GET, PUT | Active School Admin |

School profile and academic-year/class setup endpoints from the foundation phase remain the source of school identity and academic structure. The system-settings singleton stores grading bands, fee defaults (currency, late fee, grace period, receipt prefix and financial-year convention), certificate defaults, regional preferences (timezone, date format and language), administrative notifications preference and a maintenance-mode flag/message. Grade ranges are validated to prevent overlaps and invalid bounds. Settings reads and changes are audited. Maintenance mode is currently a persisted administrative flag; request blocking/maintenance page enforcement is a separate deployment/security integration and is not yet enabled.


### Phase 2O — Fees and manual payment UI integration
The Fees workspace is connected to the authenticated fee APIs:
- Loads fee structures, active students, invoices and payment history from MongoDB-backed endpoints.
- Creates fee structures with class/year scope, frequency and itemized amounts.
- Generates student invoices; the UI narrows fee-plan choices to the selected student's class and academic year, and the API independently validates the match.
- Displays invoice totals, paid amounts, balances and due dates; opens invoice details and payment history.
- Records partial or full manual payments through cash, cheque, UPI or bank transfer. The API requires a transaction/cheque reference for non-cash methods, prevents overpayment and updates invoice/payment records in a MongoDB transaction.
- Displays generated receipt numbers and provides browser printing for receipt details.
- Exports the currently loaded invoice/payment records to CSV. The page loads up to 100 records per list; larger datasets need server-side pagination controls.
- All fee operations remain protected by the Fees permission and audited by the existing API layer.

MongoDB transaction support is required for payment recording. The receipt print view currently prints the receipt details from the browser; server-generated PDF receipts, full pagination, date-range filtering and reconciliation reports remain future enhancements. No local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2P — Staff Management UI integration
The Staff workspace now uses the staff and department APIs instead of local demo records:
- Loads employee profiles and departments from the database, showing the first 100 employee records and client-side search/department/status filters.
- Creates employee records with generated employee IDs, department/designation validation, contact details, employment type, joining date, qualifications, assigned subjects and emergency contact details.
- Opens full employee profiles and supports editing profile fields and employment status (active, on leave, inactive or resigned).
- Creates and edits departments and their designation lists; supports activation/deactivation subject to server-side safeguards for linked employees and assigned designations.
- Server-side staff APIs continue to enforce the Staff permission and audit employee/department reads and changes.
- No salary, payroll or staff appraisal features are included.

The directory currently loads up to 100 records and filters them in the browser; server-side search/pagination controls can be expanded for larger staff directories. No local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2Q — Notices and Communication UI integration
The Notices workspace now uses the authenticated notice APIs:
- Loads real notice records with search and category/status filters (first 100 records loaded).
- Creates notices with categories, audience targeting, optional class selection, pinning and optional expiry.
- Saves drafts, schedules future publication and publishes immediately.
- Opens notice details, edits draft/scheduled notices, pins/unpins notices, publishes scheduled/draft notices early and archives notices.
- Published content remains locked by the API; archived notices are immutable. The UI follows the backend's allowed status transitions.
- Class choices are loaded from active school classes where the signed-in user has Students permission. If class-list access is unavailable, the rest of the notice board remains available; class-targeted creation requires an authorized class list.
- Server-side Notices permission checks and audit logging remain enforced by the existing API. Scheduled publication still depends on the trusted server-side cron endpoint and its configured secret.

Notices are internal ERP announcements only. Email, SMS, WhatsApp and parent/student portal delivery are not included. The page currently loads up to 100 notices; server-side search/filter pagination can be expanded for larger datasets. No local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2R — Reports and Analytics UI integration
The Reports workspace is connected to the aggregate report APIs:
- Live overview metrics for active students, admission applications, fee invoicing/collection/outstanding, overdue invoices, payment transactions, published examinations, exam outcomes and active/on-leave staff.
- Student breakdowns by class/section and status.
- Admission pipeline breakdowns by status and applied class, including conversion totals/rate.
- Fee invoice status, outstanding balances, collection by payment method and monthly collection trends.
- Published examination outcomes, grade distribution and class/section performance.
- Staff breakdowns by department, employment status and employment type.
- Calendar date range and academic-year filters; the academic-year choices are loaded from a dedicated endpoint guarded by the Reports permission.
- CSV export of the currently selected report. Report endpoints enforce the Reports permission and log report access.

The report APIs return aggregate data rather than personal student/staff records. Date and academic-year filters apply where supported by each report's underlying data. CSV export reflects the currently loaded report dataset. No PDF report generation, scheduled report delivery, local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2S — Certificates and Student Documents UI integration
The Certificates workspace now uses the authenticated certificate and document APIs:
- Loads certificate records, templates, active students and student-document requirements from MongoDB (certificate register and student roster are limited to the first 100 records in this UI).
- Creates certificate drafts from active student/template snapshots and allows issuing drafts; the server allocates the unique certificate number.
- Displays certificate records, searches/filters by status, exports the currently loaded register to CSV and provides a browser print view.
- Allows issued certificates to be revoked with a required reason and provides an internal certificate-number verification lookup.
- Creates certificate templates and activates/deactivates existing templates.
- Registers student document requirements and updates requested/received/verified/rejected statuses with server-side validation.
- All actions continue to use the Certificates permission and existing audit logging.

The document register stores metadata only. Actual file uploads, private previews, signed downloads and PDF certificate generation are not yet implemented; these require the planned private Cloudflare R2 storage and document-rendering work. No local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2T — Hostel Management UI integration
The Hostel workspace now uses the authenticated hostel APIs instead of illustrative resident and room data:
- Loads hostels, rooms, allocation history and the occupancy report from MongoDB-backed endpoints. The resident list displays the first 100 allocation records and supports search, hostel/status filters and CSV export.
- Creates hostels (boys, girls or mixed) and rooms with floor, room type, capacity and facilities.
- Creates student allocations using active student and academic-year choices where the signed-in user has Students permission. The API independently validates student status, hostel gender, academic year, capacity, bed conflicts and duplicate active allocations.
- Shows allocation details and supports transfers and check-outs. Transfer uses the server transaction endpoint; previous allocation records remain in history.
- Supports room activation/deactivation and capacity edits, with server-side protection against deactivating occupied rooms or reducing capacity below occupancy.
- Replaces the previous illustrative Hostel fees tab with a live occupancy report. The backend does not currently implement a hostel-fee ledger, so the UI no longer presents sample fee figures.
- All hostel operations continue to require the Hostel permission and use the existing audit logging.

The student and academic-year selectors also require Students permission; accounts without it can still view hostel records but cannot create allocations from this screen. MongoDB Atlas replica-set or sharded-cluster transaction support is required for transfers. No local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2U — Users and Permissions UI integration
The Users and Permissions workspace is now connected to the authenticated user-management APIs:
- Loads users from MongoDB with server-side search, role/status filters and pagination.
- Creates accounts with a required temporary password (minimum 12 characters); new users are required to change it after signing in.
- Displays user profile details, role, active status, last login and password-change status.
- Updates account name, email, role and active/inactive status. The API prevents self-demotion/self-deactivation and protects the final active school administrator.
- Provides per-user module permission overrides: **Inherit role**, **Allow** or **Deny**. An unset override inherits the selected role's default permissions; the school_admin role always has full access.
- Supports administrator-initiated password resets. The reset user must change the temporary password at next sign-in.
- Adds a forced first-login password-change page. The Auth.js page authorization callback redirects users with `mustChangePassword` to this page; after a successful change, the user is signed out and signs in again with the new password.
- User listing, profile changes, role/permission changes and password resets remain restricted to the active `school_admin` role and are audited by the server.

The UI exports the currently loaded page of users. It does not send invitation emails. Passwords are never returned by the API; all password writes continue to use bcrypt hashing. No local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2V — Settings and Administration UI integration
The Settings workspace is now connected to the school setup and system-settings APIs:
- Loads and saves the school profile, including school name/code, affiliation, contact details, website, address, logo URL and principal name.
- Lists academic years, creates new academic years, edits their dates/labels and switches the active year. The API deactivates other years when a new active year is selected.
- Loads and manages school classes and sections, including class codes, editing and soft-archiving. Archived class records are retained.
- Loads and saves the grading scale, with client-side editing and server-side validation for valid, non-overlapping ranges.
- Persists fee defaults: currency, late-fee amount, grace period, receipt prefix and financial-year convention.
- Persists certificate defaults: number prefix, signatory, numbering method, logo and seal preferences.
- Persists system preferences: timezone, date format, language, administrative notifications and maintenance-mode configuration.
- Displays loading, validation, permission and save feedback. Settings API operations retain their server-side authorization and audit logging.

System settings are restricted to the active school administrator role by the API. Maintenance mode is currently stored as configuration only; it is not yet enforced as a global access restriction. Academic-year activation is currently implemented through sequential updates rather than a database transaction. No local build, lint, typecheck, browser test or live database test has been run in this repository session.


### Phase 2W — Certificate PDF generation
The Certificates workspace now supports secure PDF downloads for issued certificates:
- Adds an authenticated PDF endpoint guarded by the Certificates permission; drafts and revoked certificates cannot be downloaded.
- Builds a printable A4 certificate with the saved school name, affiliation, contact details and address, certificate template wording, student/admission/class details, academic year, certificate number, issue date and principal signatory.
- Replaces supported template placeholders: `{{studentName}}`, `{{admissionNumber}}`, `{{className}}`, `{{section}}`, `{{academicYear}}`, `{{certificateNumber}}`, `{{issueDate}}`, `{{purpose}}` and `{{schoolName}}`.
- Adds a Download PDF action to the issued-certificate preview and logs PDF downloads.
- PDF generation uses PDFKit. Install dependencies with `npm install` after pulling this update.

The current PDF layout uses PDFKit's built-in fonts and does not yet embed the school's logo or custom font files. Browser printing remains available separately. No local build or PDF rendering test has been run in this repository session.


### Certificate PDF presentation improvements

The issued-certificate PDF download now uses a double-line A4 certificate frame, a centered school identity header, a highlighted certificate title, clearer certificate metadata, and dedicated principal-signature and school-seal areas. The school's logo is embedded when its profile logo URL points to a publicly reachable HTTPS PNG or JPEG image (maximum 1 MB); unsafe/private-network destinations, redirects, unsupported formats and oversized files are ignored so the PDF can still be generated.

For Devanagari/Hindi and broader Unicode glyph coverage, add licensed TrueType font files at:
- `public/fonts/NotoSansDevanagari-Regular.ttf`
- `public/fonts/NotoSansDevanagari-Bold.ttf`

The PDF generator automatically embeds these files when present. Without them, it falls back to PDFKit's built-in Helvetica fonts, which have limited non-Latin glyph coverage. Use font files you are licensed to distribute with the application.


### Phase 2X — Reports print and PDF output
The Reports workspace now includes a print-friendly output action for the currently selected report:
- Adds **Print / Save PDF** alongside CSV export.
- Uses a dedicated A4 print stylesheet with simplified navigation, report panels, KPI cards and compact tables.
- Opens the browser's native print dialog; users can print on paper or choose **Save as PDF**. No server-side PDF library or additional dependency is required.
- The output respects the active report tab and its currently loaded filters. CSV export remains available separately.


### Phase 2Y — Hostel resident allocation pagination
The Hostel Management resident list now uses the existing API pagination support:
- Loads allocations in pages of 100 rather than showing only the first 100 records.
- Adds Previous / Next controls and a total-record/page indicator.
- Keeps the selected status and hostel filters while navigating pages.
- Displays the current page range and total allocation count.


### Phase 2Z — Hostel allocation server-side search and filters
The Hostel Management resident register now applies search and filters in the allocation API before pagination:
- Searches student name, admission number, allocation number, class/section, hostel, room and academic year across all allocation records.
- Applies status and hostel filters on the server, so they work across every page.
- Reports total and page counts for the filtered result set.
- Escapes search text before building the case-insensitive database query and limits search length and page size.
- The active-resident KPI now uses the occupancy report total rather than the currently visible page.

CSV export now fetches every page matching the current search, status and hostel filters, then downloads the complete filtered result set. The export button shows progress and reports the number of exported records. Build and browser verification remain pending.

### Phase 2AA — Hostel request consistency
The Hostel workspace now cancels an earlier in-flight data load whenever a newer search, filter, page or refresh request starts. This prevents a slower response for an outdated query from replacing the latest allocation list, pagination totals or occupancy data. Aborted requests do not show misleading errors or clear the loading state for a newer request. The same cancellation is applied when the page effect is cleaned up. Build and browser verification remain pending.

### Phase 2AB — Room-level resident details
The Hostel Management Rooms view now provides a **View residents** action on occupied room cards. It retrieves active allocations directly from the hostel allocation API using the selected room ID, rather than relying on the current page of the main resident register. The detail list shows each resident's name, admission number, class/section, bed number and allocation start date. Empty rooms cannot open an empty resident view. Build and browser verification remain pending.

### Phase 2AC — Hostel bed availability
The room-level resident view now includes a bed-by-bed availability grid. Every bed up to the room's configured capacity is shown as occupied or vacant; occupied slots display the resident name and admission number. A legend summarizes occupied and vacant counts, followed by the resident details list. The view works for completely empty rooms as well as partially or fully occupied rooms. Build and browser verification remain pending.

### Phase 2AD — Vacant-bed selection
Hostel allocation and resident transfer forms now retrieve the selected room's active allocations and offer only currently vacant bed numbers. The first vacant bed is preselected when available; the bed selector remains disabled while availability is loading or if the lookup fails. Submission also checks that the selected bed belongs to the confirmed vacant-bed list before sending the request, while server-side validation remains authoritative. Rapid room changes cancel stale availability lookups so an older response cannot overwrite the currently selected room. Build and browser verification remain pending.

### Phase 2AE — Student allocation history
The hostel allocation detail view now provides a complete per-student allocation history. It retrieves every page of allocation records for the selected student, then displays the records chronologically with hostel, room, bed, start/end dates, academic year, allocation number, current status and checkout reason where available. This makes room changes and transfer history easier to review without changing or deleting historical allocation records. Build and browser verification remain pending.

### Phase 2AF — Hostel-wise printable resident register
The Occupancy report now includes a hostel selector to load the selected hostel's complete current resident register. The register retrieves every page of active allocations (not just the currently visible page), sorts residents by room and bed, and includes student/admission details, class/section, room, bed, academic year, allocation number and start date. A dedicated print stylesheet formats the register for A4 landscape printing and browser Save as PDF while keeping the normal application UI out of the printed output. Build and browser verification remain pending.


### Phase 2AG — Individual student hostel record
The student allocation history view now includes a print-ready individual hostel record. It identifies the student by name, admission number, class/section and academic year; summarizes the current active hostel/room/bed assignment (or confirms there is no active allocation); and lists every allocation chronologically with hostel, room, bed, dates, academic year, allocation number, status and checkout reason. The **Print / Save PDF** action opens the browser print dialog with an A4 portrait layout containing only the individual record. The hostel UI state declaration was also corrected so the resident-register state is declared within the component. Build and browser verification remain pending.


### Phase 2AH — Hostel allocation and checkout documents
The allocation detail view now provides printable administrative documents:
- **Print allocation confirmation** produces an A4 confirmation containing the student identity, allocation number, academic year, hostel, room, bed, start/end dates and recorded status, with signature spaces for the student/parent, hostel representative and authorized signatory.
- **Print checkout clearance** is available only for checked-out allocation records. It includes the previous accommodation and checkout reason, plus a manual clearance checklist for room/bed inspection, key/property return, belongings and Accounts dues review. Signature spaces are provided for the student/parent, hostel representative, Accounts representative and authorized signatory.
- Clearance checklist entries are intentionally left for staff to complete; the document does not claim that clearance has already occurred.
- Both documents use a dedicated A4 portrait print layout and browser Print / Save as PDF. No additional PDF dependency is required. Build and browser verification remain pending.


### Phase 2AI — Simplified Hostel Management
The Hostel Management interface has been simplified to focus on essential school operations: hostel and room setup, bed capacity, student allocation, transfers, checkout, current resident lists and occupancy summaries. Removed advanced allocation-history timelines, individual hostel record printing, allocation/checkout clearance documents, printable resident registers, CSV export and bed-by-bed visual grids. The standard allocation list and room resident list remain available. No build or browser verification has been run.


### Phase 2AJ — Session revocation after account security changes
User accounts now carry a session version included in Auth.js JWTs and sessions. Server-side permission and role guards compare the signed-in session version with the current database value before allowing protected API access. The version is incremented after password changes, administrator password resets, role changes, permission changes and account activation/deactivation changes, invalidating previously issued sessions for those accounts. The password-change endpoint also checks the session version so a revoked session cannot bypass the guard through that route. Existing accounts default to session version 0 and do not require a manual migration. Build and browser verification remain pending.


### Phase 2AK — HTTP security headers
The Next.js application now sends baseline browser security headers on all routes: HTTPS Strict-Transport-Security, frame denial, MIME sniffing protection, a strict referrer policy, disabled camera/microphone/geolocation permissions and DNS prefetch control. API responses additionally receive private no-store cache directives so authenticated school data is not stored by shared or browser HTTP caches. A Content Security Policy has not been added yet because the current Next.js UI still needs a compatibility review for inline scripts/styles before enforcing one. Build and browser verification remain pending.


### Phase 2AL — Safer student search input
Student directory search now escapes regular-expression metacharacters before building its case-insensitive MongoDB search conditions. User-entered search text is therefore treated as literal text, not executable regular-expression syntax, reducing the risk of expensive or unexpectedly broad regex queries. The existing 80-character search limit remains in place. Build and browser verification remain pending.


### Phase 2AM — Safer admissions, staff and notice search
Admissions, staff and notice directory search now escapes regular-expression metacharacters before querying MongoDB. Search input is interpreted literally, not as user-supplied regex syntax. Existing search length limits remain in place. Build and browser verification remain pending.


### Phase 2AN — Safer user and certificate search
User-account and certificate-register search now escape regular-expression metacharacters before querying MongoDB, treating search text as literal input. Existing search length limits remain in place. Build and browser verification remain pending.


### Phase 2AO — API access-control review
Reviewed the application API route handlers for authentication and permission enforcement. Data and management endpoints use the shared `requirePermission` or `requireRole` guards, which reload the active user from MongoDB and validate the session version before allowing access. The Auth.js handler is intentionally public for sign-in/session flows; the health endpoint is intentionally public and returns only service/database availability; scheduled notice publication is protected by the configured `CRON_SECRET` bearer token with timing-safe comparison and requires a configured system audit actor. Student-document file upload/download and certificate PDF generation are permission-protected. No additional unauthenticated business-data endpoint was identified in this review. Build, runtime and penetration testing remain pending.


### Phase 2AP — Role-based page access and navigation
The edge-compatible Auth.js authorization callback now maps workspace routes to their module permissions and redirects users without access to the dashboard. The workspace sidebar also hides modules the signed-in role cannot access, including the dashboard permission. Users without page access are sent to a standalone access-denied page. Both use the same role defaults and per-user permission overrides as the API permission model. API endpoints continue to enforce permissions independently on every request; page-level checks are an additional layer, not a replacement. Build and runtime verification remain pending.


### Phase 2AQ — Hostel record integrity checks
Hostel settings now prevent changing a hostel from a resident-compatible category to a conflicting boys/girls category while active residents remain assigned. Transfer and checkout endpoints reject effective/end dates earlier than the current allocation start date. Existing unique active-student and active-bed indexes remain the final protection against duplicate active allocations. Build and database-concurrency verification remain pending.


### Phase 2AR — Maintenance-mode API enforcement
Maintenance mode is now enforced centrally by the shared server-side permission and role guards. When enabled, non-administrator users receive HTTP 503 responses from protected school-data APIs, while active school administrators retain access to manage settings and turn maintenance mode off. The setting remains off by default. Sign-in, health checks and the forced password-change endpoint remain available. The maintenance message field is still a configurable display value; the API currently returns a standard maintenance notice. This is API-level enforcement, not a full-screen maintenance page. Build and runtime verification remain pending.


### Phase 2AS — Atomic login lockout counters
Failed-login counters and the temporary 15-minute account lockout are now updated through an atomic MongoDB update pipeline. This avoids concurrent failed sign-in requests overwriting one another's counters and bypassing the five-attempt threshold. Successful sign-ins reset the counter and lock timestamp with a targeted update instead of saving a stale user document. Build and live concurrency verification remain pending.


## UI redesign

A unified visual refresh is applied through `app/redesign.css`, imported by the root layout. It establishes shared colors, typography, spacing, surfaces, form controls, tables, navigation, responsive behavior, and common page styling across the dashboard, admissions, students, fees, staff, examinations, notices, certificates, hostel, reports, settings, users, and login. Existing routes, API contracts, authentication, permissions, and business workflows are intentionally preserved. The redesign is being delivered in stages and requires local visual regression testing at desktop and mobile widths before release.
