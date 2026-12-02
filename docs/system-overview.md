# AecusCare — System Overview (Current State)

**Purpose:** Short product map of what the platform does today — roles, flows, and UI — for quick feedback.

**Audience:** Product partners, advisors, designers, engineers reviewing scope.

**Last updated:** 2026-11-23

> **Canonical architecture + E2E doc (share this):**  
> **[AECUSCARE_SYSTEM_ARCHITECTURE_AND_E2E.md](./AECUSCARE_SYSTEM_ARCHITECTURE_AND_E2E.md)**  
> Stack diagram, role capability matrix, worker/client/admin flows, matching, rostering, OCR/expiry, care records, and known gaps.

### Product direction / Phase 0 (planning lock)

AecusCare is evolving from an NDIS worker marketplace into a **Workforce, Care & Compliance Management Platform** on the **existing single marketplace** (marketplace-plus). Multi-tenant provider SaaS isolation is **deferred**.

| Document | Purpose |
|----------|---------|
| [AECUSCARE_SYSTEM_ARCHITECTURE_AND_E2E.md](./AECUSCARE_SYSTEM_ARCHITECTURE_AND_E2E.md) | **Current-state** architecture + end-to-end role flows (shareable) |
| [AECUSCARE_DOCUMENT_INTELLIGENCE_BUILT.md](./AECUSCARE_DOCUMENT_INTELLIGENCE_BUILT.md) | Document Intelligence admin OCR governance (**built**) |
| [AECUSCARE_GAP_ANALYSIS.md](./AECUSCARE_GAP_ANALYSIS.md) | Already / Partial / Missing vs codebase + P0–P3 register |
| [AECUSCARE_COMPLIANCE_FRAMEWORK.md](./AECUSCARE_COMPLIANCE_FRAMEWORK.md) | Eligibility, evidence, incidents, privacy, traceability |
| [AECUSCARE_WORKFORCE_ARCHITECTURE.md](./AECUSCARE_WORKFORCE_ARCHITECTURE.md) | Target workforce lifecycle architecture (spec) |
| [AECUSCARE_PHASED_ROADMAP.md](./AECUSCARE_PHASED_ROADMAP.md) | Phases 0–5, acceptance criteria, Future deferrals |

This overview stays a shorter product map. Prefer the architecture & E2E doc for sharing complete system context.

---

## 1. What this product is

**AecusCare** is an Australian NDIS-oriented SaaS platform with three portals:

| Portal | Who | Core job |
|--------|-----|----------|
| **Client Care Portal** | Participants / organisations receiving support | Find workers, hire, message, acknowledge care sessions |
| **Support Worker Portal** | Support workers | Build talent profile, apply to jobs, clock sessions, write progress notes |
| **Admin / Ops Console** | Platform operators | Verify people, match marketplace, review care records, compliance & governance |

It is **not** a PRODA claims submission tool yet. Care records are designed as **claim-ready evidence** (timesheets, locked notes, participant acknowledgement, audit trails) that ops and admins can oversee.

**Stack (brief):** React + Vite frontend · Express + MongoDB backend · JWT auth · Tailwind / Paubha UI · Cloudinary documents · Google OAuth option.

---

## 2. How people get in

| Role | Entry URL | Lands on |
|------|-----------|----------|
| Worker | `/login` | `/overview` |
| Admin | `/login` (same portal; elevated role) | `/admin-dashboard` |
| Client | `/client/login` | `/client-dashboard` |
| New worker | `/register` → email verify → `/onboarding` | Worker app |
| New client | `/client/register` → onboarding / verification | Client app |
| Forgotten password | `/forgot-password` | Reset flow |
| External referee | `/reference-check/:token` | Public questionnaire (no account) |

**Public marketing:** `/` (home), `/terms-and-conditions`.

---

## 3. End-to-end happy path (all roles)

This is the spine of the product — marketplace → care → compliance:

```
1. Client completes profile + care preferences (admin may verify)
2. Client posts a job request (skills, location, schedule, screening)
3. Matching ranks workers (eligibility / readiness / match score)
4. Worker browses Available Jobs and applies
5. Client reviews applicants → shortlist / reject / hire (job can be marked filled)
6. Worker delivers support → clocks timesheet + writes progress note
7. Client opens Sessions → reviews care progress → acknowledges (signature / OTP)
8. Admin reviews progress notes + approves timesheets (gates on note + acknowledgement)
9. Optional: client raises a correction request → admin resolves
```

Use this path when demoing or collecting feedback on “does this feel complete?”

---

## 4. Client portal — flow & features

### 4.1 Login & home

- Dedicated **Client Care Portal** login (`/client/login`), separate from worker/admin.
- **Dashboard:** welcome, profile verification status, quick stats, action items, shortcuts (update profile, find worker, schedule, documents, preferences).

### 4.2 Profile

| Area | What they can do |
|------|------------------|
| **Basic information** | Account / org details, address, NDIS number, emergency contact |
| **Care preferences** | Support needs, delivery style (clear divider between delivery modes), availability week grid (normalized into the DB) |
| **Care plan** | Care plan content for matching context |
| **Communication** | How they prefer to be contacted |

Admin verification of the client profile unlocks full marketplace readiness.

### 4.3 Workforce

#### Job Requests (`/client/workforce/requests`) — “Find workers”

- Post job from preferences / manage **job requests** (open / filled / cancel / mark filled).
- **Filters:** search (skills, name, suburb), location, max hourly rate, NDIS screening required.
- **Matched workers** list with scores / readiness / screening signals.
- **Matches** and **Applicants** drawers: review applicants, **Hire** / **Reject**, readiness %.

#### Messages (`/client/workforce/messages`)

- Conversation list + thread pane.
- **New conversation:** subject, optional worker from talent pool, first message.
- Send follow-ups in-thread.

#### Sessions (`/client/workforce/sessions`)

Support sessions shared for their care — notes, acknowledgement, corrections in one place.

- **List** and **Calendar** layouts (month grid with session chips).
- KPI strip: sessions in view, approved, awaiting acknowledgement, total matching.
- **Filters:** status, work type, date range; Reset; URL sync.
- Table: date/time, support worker, type, hours, **Care progress** (Note → Acknowledge → Clear pills with hover tips), status, Notes / Details.
- **Details drawer:** care record readiness checklist, session facts, acknowledgement evidence, progress notes snippet, status history, approval.
- **Notes drawer:** read progress notes for that session (client does not edit drafts).
- **Acknowledge** flow when awaiting (signature + OTP style evidence).
- Export / Evidence actions for care-record downloads.

### 4.4 Documents

- Upload and browse documents; filter pending / expiring styles.

### 4.5 Billing & payments

- Billing **preferences** CRUD.
- Invoices list / view / download.
- Full payment rails / PRODA claiming are **not** productized yet (feedback area).

### 4.6 Team (organisation accounts)

- Invite members, roles / permissions matrix, accept invites.
- Shown when account type is organisation (not individuals).

### 4.7 Analytics & insights

- Engagement / activity / audit-style reads for the client account.
- Some metric writers are still incomplete (known gap).

### 4.8 Settings

- General, Security, Notifications, Consents, Locale.

### Client UI / UX notes (current)

- Sidebar groups: Profile · Workforce · Documents · Billing · Team · Analytics · Settings.
- Workforce is the primary “run care” surface: requests → messages → sessions.
- Sessions UI emphasises **care progress** over raw status jargon.
- Empty states and drawers follow a shared FormDrawer / dialog pattern.

---

## 5. Support worker portal — flow & features

### 5.1 Login & onboarding

- Support Worker Portal at `/login`.
- Multi-step **onboarding:** profile, availability, certifications, health, work history → complete.

### 5.2 Overview & profile

- **Overview** home after login.
- **My Profile** — editable talent-pool profile.
- **Certifications** — upload / manage (incl. other certs); drives eligibility.
- **My Schedule** — availability editing (feeds matching).
- **Work History** — prior experience for the pool.

### 5.3 Available Jobs

- Browse open jobs with **match %** and **readiness** signals.
- **Apply** to jobs; appear in the client’s Applicants drawer.

### 5.4 Messages

- Inbox of conversations assigned / started with clients (`/worker/messages`).

### 5.5 Time Sheet (care records)

- Clock **in / out**, draft timesheets, submit for review.
- Author **progress notes** (templates, structured sections, attachments, late-entry reason when needed).
- Edit drafts; after submit notes are **locked** — corrections via **addendum**.
- List + calendar views; CSV export patterns shared with care-record UX.
- Soft-discard drafts / soft-archive locked notes (no hard delete of care evidence).

### 5.6 Notifications

- Notification inbox.
- **Alert preferences** (e.g. quiet hours) — worker settings parity with client (locale / full security UI) is still lighter.

### Worker UI / UX notes (current)

- Flat sidebar: Overview · Profile · Jobs · Schedule · Certs · History · Time Sheet · Messages · Notifications · Alert preferences.
- Care recording is centered on **Time Sheet** + progress note drawers, not a separate “sessions” label (clients see “Sessions”).

---

## 6. Admin / ops console — flow & features

### 6.1 Login & dashboard

- Same `/login` as workers; admin role → `/admin-dashboard`.

### 6.2 Operational queues (`/admin/queues`)

- Attention hub: documents, onboarding, incidents, pipeline, correction hooks.
- Primary “what needs me today?” surface.

### 6.3 People & marketplace

| Feature | What ops can do |
|---------|-----------------|
| **All Users / Add User** | Directory, create accounts, access flags (e.g. force-approve) |
| **Workers** | Management list, detail, cert verify/delete, verification status |
| **Clients** | Directory, verify / reject / reactivate, bulk status, export |
| **Matching & assignments** | Open / filled jobs, assignment snapshots |
| **Utilization** | Capacity / unmatched views |
| **Availability** | Grid of worker availability |
| **Marketplace insights** | Overview metrics (cached for speed) |

### 6.4 Compliance & quality

| Feature | What ops can do |
|---------|-----------------|
| **Worker compliance** | Eligibility / readiness centre |
| **Document verification** | Queue of uploads to verify |
| **Timesheets** | Approve / reject / return / bulk / optional force-approve |
| **Progress note reviews** | Review queue for submitted notes |
| **Care record compliance / policy / logs** | KPIs, policy settings, audit feed |
| **Note templates** | CRUD for progress note templates |
| **Certification types** | Platform cert type catalog |
| **Cloudinary documents** | Orphan / cleanup tools |

### 6.5 References

- Reference questionnaire admin.
- All references list.

### 6.6 Governance

- Platform settings.
- Compliance requirements CRUD.
- Consent versions (create / publish).
- **Incidents** register (internal ops register — not NDIS Commission statutory filing UI).
- Platform audit log.

### 6.7 Administration

- General + Security settings shells.

### Admin UI / UX notes (current)

- Grouped sidebar: Dashboard · Queues · People & marketplace · Compliance · References · Governance · Administration.
- Shared ops patterns: drawers, pagination footers, empty states, response shape consistency.
- Hot endpoints (queues / insights) use short TTL cache after first load.

---

## 7. Care records — shared behaviour (important for feedback)

Care evidence spans worker + client + admin:

| Concept | Behaviour today |
|---------|-----------------|
| **Timesheet** | Worker clocks; statuses move through draft → submitted → review → approved |
| **Progress note** | Tied to timesheet; draft editable; submit locks content |
| **Addendum** | Append-only correction after lock |
| **Acknowledgement** | Client signs (typed name / signature + OTP style) — stored as evidence |
| **Correction request** | Client/admin raise; admin resolve / decline — does not silently rewrite locked content |
| **Access** | Role matrix: workers own their notes; clients see submitted+ non-confidential; admins review |
| **Audit** | Entity audit logs on notes / timesheets for Activity panels |

**Client Sessions** UI surfaces this as **Care progress:** Note · Acknowledge · Clear (no open corrections).

---

## 8. Matching & hiring (marketplace layer)

- Jobs carry location, skills, schedule, screening requirements.
- Matching produces ranked workers (match score + readiness / eligibility).
- Workers apply; clients hire or reject; jobs fill.
- Admin can observe pipeline, assignments, utilization, unmatched clients, availability.

Feedback questions this layer invites: scoring transparency, hire UX depth, what “readiness” should mean to a participant.

---

## 9. Documents, notifications, auth extras

- **Documents:** upload / list / status filters; Cloudinary storage; admin verification queue. DB delete ≠ always deleting the Cloudinary asset (cleanup tools exist).
- **Notifications:** in-app for workers/clients; preference pages; email via Nodemailer where wired.
- **Auth:** JWT + refresh (atomic refresh write), role-gated routes, Google OAuth option, email verification, forgot password.
- **OCR demos** exist under API demo routes — not core product UX.

---

## 10. What is deliberately not built yet (honest scope)

Share these as known gaps when asking for feedback:

1. **PRODA / government claim submission** — evidence only today.
2. **Full payment processing** — billing prefs + invoices exist; payment rails not live product.
3. **GPS / SCHADS / AI assist** — out of current scope.
4. **Statutory incident filing to NDIS Commission** — internal register only.
5. **Org team RBAC** — roles stored; not enforced on every client API yet.
6. **Worker settings parity** — notifications yes; full locale/security settings lighter than client.
7. **Analytics completeness** — some counters / hooks incomplete.
8. **Mobile polish** — responsive type exists; deep mobile UX still a feedback area.

---

## 11. Suggested feedback prompts

Use these when sharing this doc:

1. Is the **three-portal split** (client / worker / admin) clear for AU NDIS users?
2. Is **Job Requests → Applicants → Hire → Sessions → Acknowledge** the right participant journey?
3. Does **Care progress** (Note / Acknowledge / Clear) communicate compliance better than status labels alone?
4. What should participants see on **match score / readiness** — more explanation or less?
5. Where should **billing / claims** go next without overbuilding?
6. Is the **admin queues** hub enough as a daily ops cockpit?
7. What is missing for **organisation (provider) clients** vs individuals?
8. Any UX that feels too “admin” for participants (language, density, drawers)?

---

## 12. Quick demo checklist

| Step | Role | Where |
|------|------|--------|
| 1 | Client | Login → Workforce → Job Requests → open Matches / Applicants |
| 2 | Worker | Login → Available Jobs → apply |
| 3 | Client | Hire / fill job → Messages (optional thread) |
| 4 | Worker | Time Sheet → clock / note / submit |
| 5 | Client | Sessions → Details + Notes → Acknowledge if needed |
| 6 | Admin | Queues → Matching → Timesheets / Progress note reviews |

Local seed (dev): `backend` → `npm run seed:ops` — see `docs/agent-notes/e2e-test-accounts.md` for accounts.

---

## 13. Related deeper docs (engineering)

| Doc | Use when |
|-----|----------|
| `docs/AECUSCARE_GAP_ANALYSIS.md` | Phase 0 gap register (start here for next build) |
| `docs/AECUSCARE_COMPLIANCE_FRAMEWORK.md` | Compliance engine & evidence design |
| `docs/AECUSCARE_WORKFORCE_ARCHITECTURE.md` | Talent lifecycle & workforce domains |
| `docs/AECUSCARE_DOCUMENT_INTELLIGENCE_BUILT.md` | Admin Document Intelligence / OCR review (built) |
| `docs/AECUSCARE_PHASED_ROADMAP.md` | Phased delivery + acceptance criteria |
| `docs/agent-notes/ops-tomorrow-flow-guide.md` | Ops resume + prior phase status |
| `docs/agent-notes/role-subnav-e2e-matrix.md` | Every sidebar URL per role |
| `docs/agent-notes/timesheet-progress-note-system.md` | Care-record deep dive |
| `docs/agent-notes/care-record-access-matrix.md` | Who can do what on care records |
| `docs/agent-notes/au-ndis-care-record-compliance.md` | Compliance posture |

---

## One-line summary

**AecusCare is a three-portal NDIS marketplace that matches and hires support workers, then produces auditable timesheets and progress notes with participant acknowledgement and admin compliance oversight — without yet submitting government claims or running full payments.**
