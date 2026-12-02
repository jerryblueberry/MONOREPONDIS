# AecusCare — System Architecture & End-to-End Flows

**Purpose:** One shareable document for product partners, engineers, and advisors — what the platform is today, how it is built, what each role can do, and the full care spine from signup to compliance review.

**Audience:** Cross-functional sharing and further enhancement planning.

**Last updated:** 2026-11-23  
**Codebase:** SAASNDIS monorepo (`frontend/` + `backend/`)  
**Product name in UI:** AecusCare

**Related docs**

| Document | Use when |
|----------|----------|
| [system-overview.md](./system-overview.md) | Shorter product map (points here for architecture depth) |
| [AECUSCARE_GAP_ANALYSIS.md](./AECUSCARE_GAP_ANALYSIS.md) | Already / Partial / Missing vs target |
| [AECUSCARE_PHASED_ROADMAP.md](./AECUSCARE_PHASED_ROADMAP.md) | Phased delivery plan |
| [rostering/](./rostering/) | Rostering data model, API, permissions |
| [agent-notes/care-record-access-matrix.md](./agent-notes/care-record-access-matrix.md) | Timesheet / progress-note permissions |

---

## 1. Product in one page

AecusCare is an **Australian NDIS-oriented marketplace-plus** care platform:

- **Single platform** (not multi-tenant provider SaaS — no `organisationId` isolation).
- **Three live portals:** Client Care, Support Worker, Admin / Ops.
- **Fourth role in the data model:** `employer` — creatable by admin, **no dedicated portal yet**.
- Care records are built as **claim-ready evidence** (timesheets, locked notes, participant acknowledgement, audit). The product is **not** a PRODA claims submission tool yet.

| Portal | Who | Core job |
|--------|-----|----------|
| Client Care | Participants / organisations | Preferences, talent pool, job requests, hire, messages, sessions, schedule |
| Support Worker | Individual support workers | Profile, certifications, jobs, availability, roster offers, timesheets, notes |
| Admin / Ops | Platform operators | Verify people, marketplace matching, care-record review, compliance, governance |

---

## 2. Architecture overview

### 2.1 Logical architecture

```mermaid
flowchart TB
  subgraph clients [Clients]
    Browser[React SPA Vite]
  end

  subgraph api [API layer]
    Express[Express /api/v1]
    Auth[JWT + refresh]
    MW[Role guards]
  end

  subgraph domain [Domain services]
    Matching[Matching + eligibility]
    Jobs[Jobs + applicants]
    Roster[Rostering]
    Care[Timesheets + progress notes]
    Docs[OCR + document expiry]
    Notify[Notifications + email outbox]
  end

  subgraph data [Data]
    Mongo[(MongoDB Mongoose)]
    Cloudinary[(Cloudinary)]
    SMTP[SMTP Nodemailer MJML]
  end

  Browser --> Express
  Express --> Auth --> MW
  MW --> Matching & Jobs & Roster & Care & Docs & Notify
  Matching & Jobs & Roster & Care & Docs --> Mongo
  Docs --> Cloudinary
  Notify --> SMTP
  Notify --> Mongo
```

### 2.2 Repository layout

| Path | Responsibility |
|------|----------------|
| `frontend/` | React 18, Vite, React Router 7, TanStack Query, Zustand, Tailwind v4 + Paubha UI |
| `backend/` | Express 4, Mongoose 8, JWT auth, cron + outbox (no BullMQ) |
| `docs/` | Product / architecture / compliance notes |
| `.cursor/skills/` | Agent skills for matching domains (rostering, OCR, expiry, admin users) |

### 2.3 API surface (mount roots)

All under `/api/v1/` (representative):

| Mount | Domain |
|-------|--------|
| `/auth` | Signup, login, verify email, refresh, Google OAuth, password reset |
| `/onboarding` | Worker onboarding steps |
| `/certification/worker` | Worker certifications |
| `/documents` | Document Intelligence OCR process |
| `/documents-tracking` | Tracking / expiry-related document records |
| `/client` | Client profile, documents, team, billing prefs |
| `/client/matching` | Talent pool browse / worker detail / stats |
| `/client/messages` | Client ↔ worker messaging |
| `/jobs` | Job requests, apply, applicants, hire |
| `/timesheet`, `/progress-note`, `/care-record` | Care delivery + compliance |
| `/notifications` | In-app notifications |
| `/admin` | Ops console APIs |
| `/admin/roster`, `/worker/roster`, `/client/roster` | Rostering (feature-flagged) |
| `/cron` | Locked cron endpoints (expiry, outbox, roster jobs) |
| `/references` | Worker references + public reference-check |

### 2.4 Cross-cutting design rules

| Rule | Practice |
|------|----------|
| Jobs / queues | **No BullMQ** — `CronLock` + Mongo `NotificationDelivery` outbox |
| Tenancy | Marketplace-plus; do not invent multi-tenant `organisationId` |
| Privacy | No clearance numbers / government IDs / document images in logs, emails, or commits |
| UI system | Paubha + semantic tokens; field focus = minimal 1px brand border (no glow on inputs) |
| Auth | Access JWT + hashed refresh tokens; email verification token hashed at rest |

---

## 3. Roles & access

### 3.1 Role enum

`User.role` ∈ `worker` | `client` | `admin` | `employer`

| Role | Portal UI | Can sign in via | Notes |
|------|-----------|-----------------|-------|
| `worker` | Support Worker (`WorkerRoute`) | `/login` | Full worker app |
| `client` | Client Care (`ClientRoute`) | `/client/login` | Individual or organization `accountType` |
| `admin` | Ops console (`AdminRoute`) | `/login` (same form; role elevates) | Full admin sidebar |
| `employer` | **None** | Mapped on worker login portal, but `WorkerRoute` requires `worker` | Stub only — enhancement candidate |

### 3.2 How people get in

| Journey | Entry | Then |
|---------|-------|------|
| New worker | `/register` | Email verify → `/onboarding` → `/overview` |
| New client | `/client/register` | Onboarding / verification → `/client-dashboard` |
| Admin-created user | `/users/add` | Optional verification email → `/verify-email/:token` → role home |
| Forgotten password | `/forgot-password` | OTP reset |
| External referee | `/reference-check/:token` | Public questionnaire (no account) |
| Public marketing | `/` | Paths to register / sign in |

### 3.3 Auth mechanics (brief)

1. Credentials or Google OAuth → access token + refresh cookie/token family.
2. Unverified local accounts must complete email verification (admin can skip by marking verified).
3. Portal mismatch (e.g. client token on worker routes) → 403.
4. Frontend guards: `PrivateRoute`, `WorkerRoute`, `ClientRoute`, `AdminRoute`.

---

## 4. End-to-end happy path (all roles)

This is the **product spine** — marketplace → care → compliance:

```text
1. Client completes profile + care preferences (admin may verify the client)
2. Client posts a job request (skills, location, screening criteria)
3. Matching ranks eligible workers (verification, completeness, eligibility, relevance)
4. Worker browses Available Jobs and applies (or client browses talent pool / messages)
5. Client reviews applicants → shortlist / reject / hire (job marked filled)
6. Optional when ROSTERING_ENABLED: admin/client roster shift → worker offer → accept → assignment
7. Worker delivers support → clocks timesheet + writes progress note
8. Client opens Sessions → reviews care → acknowledges (signature / OTP)
9. Admin reviews progress notes + approves timesheets (gates on note + acknowledgement)
10. Optional: client correction request → admin resolves
```

```mermaid
sequenceDiagram
  actor C as Client
  actor W as Worker
  actor A as Admin
  participant API as API
  C->>API: Profile + preferences + job request
  A->>API: Verify client / worker credentials
  W->>API: Profile + certs + availability
  C->>API: Browse talent pool / publish job
  W->>API: Apply to job
  C->>API: Hire applicant
  W->>API: Timesheet + progress note
  C->>API: Acknowledge session
  A->>API: Approve timesheet / review note
```

Use this path for demos and for “is this complete enough?” feedback.

---

## 5. Support Worker portal — capabilities

**Shell:** `WorkerNavbar` + `DashboardSidebar`  
**Home:** `/overview`

| Area | Routes | What the worker can do |
|------|--------|-------------------------|
| Overview | `/overview` | See alerts, quick links, skills snapshot, notifications |
| Profile | `/my-profile`, `/onboarding` | Build talent profile (bio, skills, languages, CV) |
| Certifications | `/my-certifications` | Upload credentials; OCR / Enhance with AI; track status |
| Work history | `/work-history` | Employment history and references |
| Availability | `/my-schedule`, `/my-schedule/edit` | Hours, suburbs, travel range that feed matching |
| Jobs | `/available-jobs` | Browse open jobs, apply, withdraw when allowed |
| Shift offers | `/worker/shift-offers` | Accept / decline roster offers (**requires rostering flag**) |
| Roster | `/worker/roster` | View confirmed shifts; check-in / check-out (**flag**) |
| Timesheets | `/worker/timesheets` | Clock, draft, attach progress notes, submit |
| Messages | `/worker/messages` | Message clients about jobs / care |
| Notifications | `/notifications`, `/worker/settings/notifications` | Inbox + alert preferences |

### Worker lifecycle (detail)

1. **Register** → verify email → **onboarding** (profile → availability → references → certifications → health as configured).
2. Admin / compliance may verify certifications; `matchIndex` + `eligibilitySummary` update.
3. Worker becomes visible in client talent pool when verification + completeness thresholds pass (and eligibility when enforced).
4. Apply to jobs or receive roster offers → deliver care → timesheet + note.

---

## 6. Client portal — capabilities

**Shell:** `WorkerNavbar` + `ClientSidebar`  
**Home:** `/client-dashboard`  
**Account types:** individual vs organization (org hides Care Preferences / Care Plan; enables Team).

| Area | Routes | What the client can do |
|------|--------|-------------------------|
| Dashboard | `/client-dashboard` | Status and shortcuts |
| Profile | `/client/profile`, `/preferences`, `/care-plan`, `/communication` | Basic info, care preferences, plan, communication |
| Job requests | `/client/workforce/requests` | Draft / publish / cancel / fill jobs; review applicants; hire |
| Talent pool | (inside Job Requests + message picker) | Search / sort / infinite-scroll browse; relevance labels |
| Messages | `/client/workforce/messages` | Conversations; optional worker assignment from pool |
| Sessions | `/client/workforce/sessions` | Review care progress; acknowledge; request corrections |
| Schedule | `/client/roster` | Participant-facing roster view (**flag**) |
| Documents | `/client/documents`, `/pending`, `/expiring` | Upload and track documents |
| Billing | `/client/billing/preferences`, `/invoices` | Prefs + invoice list/download (**no live payment rails**) |
| Team (org) | `/client/team/*`, `/accept-invite` | Members, invitations, permissions matrix |
| Analytics | `/client/analytics/*` | Engagement / activity / audit (writers incomplete in places) |
| Settings | `/client/settings/*` | General, security, notifications, consents, locale |

### Client lifecycle (detail)

1. Register / admin-create → verify when required.
2. Complete preferences (individual) → admin may set client verified/active.
3. **Verification gate** before browsing talent pool (`403` until verified).
4. Post jobs and/or browse matched workers → hire → sessions acknowledgement.

---

## 7. Admin / Ops console — capabilities

**Shell:** `WorkerNavbar` + `AdminSidebar`  
**Home:** `/admin-dashboard`

| Group | Routes (representative) | What ops can do |
|-------|-------------------------|-----------------|
| Dashboard | `/admin-dashboard` | Platform snapshot |
| Queues | `/admin/queues` | Operational work queues |
| Users | `/admin/users`, `/users/add`, `/admin/users/:id` | Directory, create account (+ verification email), patch active/lock/verified |
| Workers | `/admin/workers`, `/worker-details/:id` | Profiles, cert review, verification |
| Clients | `/admin/clients`, `/admin/clients/:id` | Client verification workflow |
| Matching | `/admin/matching`, utilization, availability | Marketplace matching ops |
| Roster | `/admin/roster` | Central rostering (**flag**) |
| Insights | `/admin/insights` | Marketplace insights |
| Compliance | `/admin/compliance/*`, document expiry | Worker compliance, documents, expiry centre |
| Care records | `/time-sheets`, progress notes, care-record compliance | Approve timesheets, review notes, policy / logs |
| Cert types | `/certification-types` | Certification catalogue |
| References | `/admin/all-references`, questions | Reference oversight |
| Governance | platform settings, consent, incidents, audit | Policy and incident tooling |
| Cloudinary | `/admin/cleanup-documents` | Document inventory cleanup |
| Admin settings | `/admin/settings/general`, `/security` | Ops shortcuts / password (not full secrets UI) |

### Admin create-user flow

1. `/users/add` — name, email, optional phone, password, role.
2. Default **unverified** → system emails verification link (same mailer as signup).
3. Optional “Mark verified now (skip email)” for trusted staff.
4. Opening `/verify-email/:token` sets `isVerified` so they can sign in.

---

## 8. Cross-cutting systems

### 8.1 Matching & jobs

| Piece | Behaviour |
|-------|-----------|
| Worker visibility | Fully verified + high profile completeness (browse); search can relax filters |
| Eligibility | `eligibilitySummary` cache + live evaluation; NDIS screening filters via `matchIndex` |
| Talent API | `GET /client/matching/workers` — pagination, search, sort (`relevance` / `rating` / `rate` / `newest`), `relevanceLabel` |
| Jobs | Client-owned job documents; **embedded** `applicants[]` (live path) |
| Apply / hire | Worker apply / withdraw; client shortlist / reject / hire / fill |

### 8.2 Document Intelligence & expiry

| Piece | Behaviour |
|-------|-----------|
| OCR service | Separate FastAPI app (`Sajan Python/OCR`) — classify / extract / Postgres review store / PATCH corrections for training |
| Host proxy | `POST /documents/process` — Way 1 OCR-only vs Way 2 Enhance with AI (worker self) |
| Storage | Cloudinary URLs on cert / tracking documents (files); OCR Postgres (extractions); Mongo cert fields (confirmed values) |
| Expiry | `DocumentExpiryEvent` + orchestrator; admin Document Expiry centre |
| Cron | Daily expiry + notification outbox drain |
| Eligibility | Mandatory cert changes refresh worker eligibility |
| Phase 1 (built) | Admin target-worker process, field-level human review, `DocumentIntelligenceReview`, AuditLog `ocr_*`, otherCerts + DocumentTracking on Worker Details |

**Document Intelligence (built)**

| Doc | Purpose |
|-----|---------|
| [AECUSCARE_DOCUMENT_INTELLIGENCE_BUILT.md](./AECUSCARE_DOCUMENT_INTELLIGENCE_BUILT.md) | What we built: APIs, model, UI, smoke checklist |

### 8.3 Rostering (feature-flagged)

| Flag | `ROSTERING_ENABLED` / `VITE_ROSTERING_ENABLED` (default off in examples) |
|------|------------------------------------------------------------------------|
| Models | Shift, offer, assignment, events, leave, do-not-match, relationships |
| Actors | Admin creates/matches; worker accepts offers; client views schedule |
| Cron | Offer expiry, reminders, recurring generation, compliance recheck |

See `docs/rostering/` for API and permissions detail.

### 8.4 Care records

| Piece | Behaviour |
|-------|-----------|
| Timesheets | Worker author → submit → admin approve (gates may require note + client ack) |
| Progress notes | Authored with timesheet context; lock / review patterns |
| Client sessions | Acknowledge via signature or OTP; correction requests |
| Access | Enforced via care-record access utilities (see access-matrix doc) |

### 8.5 Notifications

| Channel | Mechanism |
|---------|-----------|
| In-app | Notification model + role inboxes |
| Email | Direct mailer for auth; outbox (`NotificationDelivery`) for durable retries |
| Prefs | Worker alert preferences; client notification settings |

---

## 9. Capability matrix (quick reference)

| Capability | Worker | Client | Admin | Employer |
|------------|:------:|:------:|:-----:|:--------:|
| Build talent / care profile | ✓ | ✓ | view/edit ops | — |
| Upload / verify certifications | ✓ | — | ✓ | — |
| Browse / apply jobs | ✓ | post / hire | oversee | — |
| Talent pool browse | — | ✓ (if verified) | matching ops | — |
| Messaging | ✓ | ✓ | — | — |
| Timesheet + progress note | ✓ | ack sessions | approve / review | — |
| Rostering (when enabled) | offers / roster | schedule | centre | — |
| Document expiry ops | replace own | own docs | centre | — |
| Create platform users | — | team invite (org) | ✓ | — |
| Dedicated portal | ✓ | ✓ | ✓ | **Missing** |

---

## 10. Data domains (high level)

| Domain | Primary models / areas |
|--------|------------------------|
| Identity | `User` (role, verify, lock, refresh tokens) |
| Worker | `WorkerProfile` (`matchIndex`, `eligibilitySummary`, certifications, availability) |
| Client | `ClientProfile` (preferences, org team, status) |
| Marketplace | `Job` (+ embedded applicants), matching controllers |
| Rostering | `models/Rostering/*` |
| Care | Timesheet, ProgressNote, care-record policy / audit |
| Documents | Cert documents, DocumentTracking, DocumentExpiryEvent |
| Platform | CronLock, NotificationDelivery outbox, platform settings |

---

## 11. Environment & ops notes

| Concern | Notes |
|---------|-------|
| Frontend env | API base URL, Google client, `VITE_ROSTERING_ENABLED` |
| Backend env | `MONGO_URI`, JWT secrets, `FRONTEND_URL`, SMTP (`EMAIL_*`), Cloudinary, OCR providers |
| Cron | Authenticated `/api/v1/cron/*` with distributed locks |
| Observability | Winston logging; optional Sentry / CloudWatch |
| Staging DB | Prefer staging `MONGO_URI` for exploration; ask before destructive writes |

---

## 12. Known gaps & enhancement candidates

Use this list when prioritising further work (verified against code as of 2026-11-23):

| Gap | Status |
|-----|--------|
| **Employer portal** | Role exists; no UI; worker route rejects employer |
| **Rostering** | Built but off by default |
| **Billing / payments** | Prefs + invoices only — no payment processor / PRODA |
| **Client analytics writers** | Many reads; some engagement events incomplete |
| **Org permission enforcement** | Matrix stored; not on every client API |
| **Admin platform secrets UI** | General settings are ops shortcuts, not full config |
| **Orphan `Application` model** | Unused; live path is `Job.applicants` |
| **Auth debug routes** | Still mounted in non-prod-sensitive paths — harden for production |
| **Hardcoded Google client ID** | Prefer env-driven config |
| **Deliberate non-goals** | PRODA claim submit, GPS/SCHADS payroll, NDIS Commission statutory filing UI, multi-tenant isolation |

Phase planning for larger product moves: [AECUSCARE_PHASED_ROADMAP.md](./AECUSCARE_PHASED_ROADMAP.md) and [AECUSCARE_GAP_ANALYSIS.md](./AECUSCARE_GAP_ANALYSIS.md).

---

## 13. How to demo / smoke E2E

1. Create or use staging accounts for **admin**, **worker**, **client** (see `docs/agent-notes/e2e-test-accounts.md` if present).
2. Admin: verify worker certs + client status.
3. Client: publish a job; browse talent pool; hire.
4. Worker: apply (or accept roster offer if flag on); submit timesheet + note.
5. Client: acknowledge session.
6. Admin: approve timesheet / review note; check document expiry centre if certs near expiry.

---

## 14. Document ownership

| Change type | Update this file? |
|-------------|-------------------|
| New portal route or role capability | Yes — §5–7 and matrix |
| New cross-cutting system | Yes — §2 and §8 |
| Pure UI polish | Usually no |
| Phase / gap planning | Prefer gap analysis + roadmap; link from §12 |

**Canonical share link for architecture + E2E:** this file  
`docs/AECUSCARE_SYSTEM_ARCHITECTURE_AND_E2E.md`
