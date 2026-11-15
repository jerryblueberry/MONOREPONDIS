# Timesheets & Progress Notes — System Guide

**Audience:** engineers and AI agents reviewing, extending, or planning work on care records.  
**Stack:** MongoDB / Mongoose · Express (`/api/v1`) · React + Tailwind v4 / Paubha · JWT + `restrictTo` roles.  
**Last verified against codebase:** 2026-11-13.

Related docs:

- [care-record-access-matrix.md](./care-record-access-matrix.md)
- [progress-notes-enhancement-roadmap.md](./progress-notes-enhancement-roadmap.md)
- [progress-notes-compliance-implementation.md](./progress-notes-compliance-implementation.md)
- [au-ndis-care-record-compliance.md](./au-ndis-care-record-compliance.md)
- [care-record-retention.md](./care-record-retention.md)

---

## 1. Purpose

Timesheets record **when** support was delivered (clock, breaks, pay).  
Progress notes record **what** happened during that support (clinical/operational narrative, structured sections, attachments).

Together they form the **care-record spine** for workers (author), clients (read / acknowledge), and admins (review / approve).

```mermaid
flowchart LR
  Worker -->|"clock + note"| CareRecord
  CareRecord -->|"submit"| Admin
  Admin -->|"approve / reject / return"| CareRecord
  Client -->|"ack / read / correction"| CareRecord
```

---

## 2. Domain objects

| Object | Model file | Collection / name |
|---|---|---|
| Timesheet | `backend/models/TimeSheet/time-sheet-model.js` | `Timesheet` |
| Progress note | `backend/models/ProgressNote/progress-note-model.js` | `ProgressNote` |
| Note template | `backend/models/ProgressNote/progress-note-template-model.js` | `progress_note_templates` |

**Link:** `ProgressNote.timesheetId` → `Timesheet`. A timesheet can have many notes (virtual `progressNotes`).

**Subject identity:** both carry `clientId` (User) + denormalized `clientName` + optional `ndisNumber` snapshot.

---

## 3. Data models

### 3.1 Timesheet

**Work type:** `support` | `care` | `administrative` | `training` | `travel` | `other`  
**Status:** `draft` | `submitted` | `approved` | `rejected` | `pending_review` | `returned`

> Live path: `draft`|`returned` → `submitted` → `approved` | `returned` (resubmittable) | `rejected` (terminal). `pending_review` remains readable/legacy; new writes stop using it.

| Group | Fields |
|---|---|
| People / job | `workerId`, `clientId`, `clientName`, `ndisNumber`, `jobId`, `supportCategory`, `supportItemCode` |
| Time | `clockIn` (required), `clockOut`, `totalHours` (derived), `breaks[]` |
| Break item | `startTime`, `endTime`, `duration` (minutes), `reason` |
| Pay | `hourlyRate`, `totalPay` (derived), `billable` |
| Place | `location.address`, `location.coordinates`, `location.geoFenced` |
| Review | `approvedBy`, `approvedAt`, `rejectionReason`, `rejectionReasonCode`, `rejectedBy/At`, `returnReason`, `returnedBy/At`, `resubmissionCount`, `statusHistory[]`, `complianceSnapshot` |
| Ack | `participantAcknowledgement` + `acknowledgementFingerprint` (sha256 of clock/breaks) |
| Soft lifecycle | `discardedAt/By`, `archivedAt/By`, `archiveReason` |
| Meta | `notes`, `tags`, `createdBy`, `updatedBy`, timestamps |

**Pre-save:**  
`totalHours = max(0, clock duration hours − Σ break.duration/60)`; if `hourlyRate` set, recompute `totalPay`.

**Default finds** exclude discarded/archived unless `includeInactive: true`.

---

### 3.2 Progress note

**Category:** `daily_activities` | `behavioral_observations` | `medical_notes` | `goals_progress` | `incidents` | `medications` | `appointments` | `other`  
**Priority:** `low` | `medium` | `high` | `urgent`  
**Status:** `draft` | `submitted` | `reviewed` | `approved` | `archived`  
**Confidentiality:** `public` | `internal` | `restricted` | `confidential`

> Note: `reviewed` exists on the enum but the live review path writes **`approved`** (or returns to **`draft`**). Treat `reviewed` as reserved / legacy.

**Locked statuses** (`LOCKED_STATUSES`): `submitted`, `reviewed`, `approved`, `archived` — content edits blocked; corrections via **addenda** only.

| Group | Fields |
|---|---|
| Link / subject | `workerId`, `timesheetId`, `clientId`, `clientName`, `ndisNumber` |
| Body | `title`, `content`, `category`, `priority`, `tags` |
| Structure | `structuredData` (`behaviors`, `goals`, `incident`, `medical`), `customFields[]` |
| Template | `templateId` → ProgressNoteTemplate |
| Attachments | `url`, `filename`, `originalName`, `mimeType`, `size`, `uploadedAt` (max **10** per note) |
| Late entry | `isLateEntry`, `lateReason` (required if note >24h after timesheet `clockOut`) |
| Lock / review | `submittedAt`, `lockedAt`, `reviewedBy`, `reviewedAt`, `reviewNotes` |
| Addenda | `authorId`, `reason`, `body`, `createdAt` |
| Corrections | `correctionRequests[]` (`open` \| `resolved` \| `declined`) |
| Share | `sharedWith[]` (`userId`, `role`, `permissions`) |
| Soft remove | draft → `discarded*`; locked → `archived*` + status `archived` |
| Meta | `version`, `readCount`, `lastReadAt`, `createdBy`, `updatedBy` |

---

### 3.3 Progress note template

| Field | Meaning |
|---|---|
| `scope` | `shared` (org catalog) \| `personal` (owner only) |
| `ownerId` | required for personal; null for shared |
| `isSystem` | seeded starters; soft-deactivate only |
| `isActive` | visibility toggle |
| `category` | default category applied in the editor |
| `definition` | `titleHint`, `contentHint`, optional `sections[].fields[]` (`text` \| `textarea` \| `select` \| `boolean` \| `number`) |
| `version` | bumps on definition/category edit |

**Visibility:** active shared templates for all workers/admins + each caller’s own personal templates.  
**Writes:** admin → shared (default); worker → always personal. Clients have no template access.

---

## 4. API surface

| Mount | Router |
|---|---|
| `/api/v1/timesheet` | `backend/routes/timesheet-routes.js` |
| `/api/v1/progress-note` | `backend/routes/progress-note-routes.js` |
| Admin audit feed | `GET /api/v1/admin/care-records/audit-logs` |

**Services:**

- Timesheet compliance: `backend/services/timesheetComplianceService.js` (approve, reject, acknowledge, soft delete, evidence pack, subject bind)
- Progress notes: `backend/services/progressNoteService.js` (CRUD, submit, review, addenda, attachments, templates)
- Access helpers: `backend/utils/careRecordAccess.js`
- Notifications / audit: `careRecordNotificationService`, `AuditService`

### 4.1 Timesheet endpoints (summary)

| Method | Path | Roles | Intent |
|---|---|---|---|
| POST | `/clock-in` | worker | Start draft session |
| POST | `/clock-out` | worker | End session (still draft) |
| POST | `/:id/breaks` | worker | Add break |
| DELETE | `/:id/breaks/:breakId` | worker | Remove break |
| PATCH | `/:id/submit` | worker | draft → submitted |
| GET | `/` | admin | Org list + analytics |
| GET | `/my-timesheets` | worker | Own list |
| GET | `/client-sessions` | client | Own submitted+ sessions |
| PATCH | `/:id/approve` | admin | → approved (ack + note gate) |
| PATCH | `/:id/reject` | admin | → rejected |
| POST | `/:id/acknowledge` | worker / admin / client | Participant acknowledgement |
| DELETE | `/:id` | worker / admin | Soft discard / archive |

### 4.2 Progress note endpoints (summary)

| Method | Path | Roles | Intent |
|---|---|---|---|
| POST | `/` | worker / admin | Create draft (optional submit) |
| PUT | `/:id` | worker / admin | Update **draft** only |
| POST | `/:id/submit` | worker / admin | Lock note |
| POST | `/:id/review` | admin | approve \| return |
| POST | `/:id/addenda` | worker / admin | Append-only on locked |
| POST | `/:id/correction-request` | client / admin | APP-13 style request |
| POST/DELETE | `/:id/attachments…` | worker / admin | Draft attachments |
| GET | `/get/:timesheetId` | worker / admin / client | List by timesheet |
| GET | `/review-queue` | admin | Submitted notes |
| GET/POST/PUT/DELETE | `/templates…` | worker / admin | Template catalog |

---

## 5. Role matrix (end-to-end)

| Concern | Worker | Admin | Client |
|---|---|---|---|
| Clock / breaks / draft timesheet | Own | No mutate | No |
| Submit timesheet | Own | No | No |
| Approve / reject timesheet | No | Yes | No |
| Acknowledge timesheet | Capture on own | Capture | Own `clientId` |
| Author progress note | Own (+ timesheet access) | Yes | No |
| Attachments / templates (personal) | Yes | Personal or shared | No |
| Shared templates | Read | CRUD | No |
| Submit / lock note | Own | Yes | No |
| Review note | No | Approve / return | No |
| Read notes | Own (incl. drafts) | All | submitted+ and public/internal (or `sharedWith`) |
| Correction request | No | Yes | Yes |
| Soft delete timesheet | Own (not approved) | Yes | No |
| Soft remove note | Own draft; limited archive | Full | No |

---

## 6. End-to-end flows

### 6.1 Worker session → note → admin approval

```mermaid
sequenceDiagram
  participant W as Worker
  participant API as API
  participant A as Admin
  participant C as Client

  W->>API: POST /timesheet/clock-in
  W->>API: POST /:id/breaks (optional)
  W->>API: POST /clock-out
  W->>API: POST /progress-note (draft + attachments)
  W->>API: POST /progress-note/:id/submit
  W->>API: PATCH /timesheet/:id/submit
  C->>API: POST /timesheet/:id/acknowledge (or worker/admin capture)
  A->>API: PATCH /timesheet/:id/approve
  Note over A,API: Requires participant ack + linked submitted/approved note<br/>(unless NOTE_REQUIRED_BEFORE_APPROVE=false or forceWithoutNote)
```

### 6.2 Timesheet status machine (live)

```text
draft ──submit──► submitted ──approve──► approved
                      │
                      └──reject──► rejected
```

- No automated reject → draft resubmit path today.  
- Soft discard/archive removes from default lists.

### 6.3 Progress note status machine (live)

```text
draft ──submit──► submitted ──review approve──► approved
   ▲                   │
   └──── review return─┘
```

- Submit sets `lockedAt`; content edits stop.  
- Return clears lock, bumps `version`, status → `draft`.  
- Locked notes accept **addenda** only for narrative corrections.  
- Soft: draft → discarded; locked → archived.

### 6.4 Late notes

If `now − timesheet.clockOut > 24h`, create/submit requires `lateReason`. FE surfaces this in `AddProgressNoteDrawer`.

### 6.5 Templates

1. Admin manages **shared** templates at `/admin/progress-note-templates`.  
2. Worker picker lists **Shared** + **My templates**.  
3. Worker can **Save as my template** / **Remove mine**.  
4. `templateId` is stored on note create/update when visible to the caller.

---

## 7. Frontend map

| Route | Component | Role |
|---|---|---|
| `/worker/timesheets` | `pages/Timesheet/WorkerTimesheet/WorkerTimesheet.jsx` | Worker |
| `/time-sheets` | `pages/AdminPages/Timesheets/ViewAllTimesheets.jsx` | Admin |
| `/time-sheets?view=progress-notes` | + `ProgressNoteReviewQueue` | Admin |
| `/admin/progress-note-templates` | `pages/AdminPages/ProgressNoteTemplates/ProgressNoteTemplates.jsx` | Admin |
| `/admin/care-record-logs` | `pages/AdminPages/Timesheets/CareRecordAuditLogs.jsx` | Admin |
| `/client/workforce/sessions` | `pages/ClientPages/ClientSessions/ClientSessions.jsx` | Client |

**Shared note UI**

- `ProgressNoteDrawer` → `AddProgressNoteDrawer` (autosave ~1.6s, templates, structured sections, attachments)
- `NoteAttachmentsField` (Cloudinary upload, cert-style thumbs, preview / replace / delete)
- `StructuredNoteSections`, `TimesheetProgressNote`, hooks in `useProgressNotes.js`, API in `api/progressNote.js`

**Admin timesheet UX (current)**

- Dense table: select (checkbox-only), worker, client (+ NDIS), session in/out, hours, breaks, pay/billable, type, status, actions
- Detail opens in **`FormDrawer`** (not modal); reject stays `FormDialog`

---

## 8. Compliance & integrity rules (shipped)

| Rule | Behaviour |
|---|---|
| Lock after submit | Note content immutable when locked |
| Soft delete | No hard delete of care records / audit rows |
| Note audit | Fail-closed with transactions where used |
| Shared `complianceState` | `careRecordIntegrityService.computeComplianceState` — blockers use shared codes (`ACK_REQUIRED`, `NOTE_REQUIRED`, …) |
| Atomic approve | `findOneAndUpdate` filtered on `submitted`\|`pending_review`; freezes `complianceSnapshot` |
| Note-before-approve | ≥1 locked note (`submitted`\|`reviewed`\|`approved`); extra drafts = warning only |
| Force override | `forceWithoutNote` + required reason + `timesheet:forceApprove` / `CARE_RECORD_FORCE_APPROVE_FOR_ADMINS` |
| Flag | `CARE_RECORD_STRICT_APPROVE` (default true); bulk supports `dryRun` |
| Return vs reject | Admin reject defaults to `returned`; `mode: 'reject'` is terminal |
| Ack fingerprint | Hours edits after ack clear acknowledgement |
| Note return after approved timesheet | Blocked |
| Note versions | `progress_note_versions` on submit/return; `revision` for draft PUT concurrency (409 keep/take) |
| Policy | `care_record_policy` + `policyVersion` on snapshot; admin `/api/v1/care-record/*` |
| Reminders / incidents | Cron `/api/v1/cron/care-record-reminders` with single-run lock + quiet hours; incident SLA queue |
| Billing export | Evidence pack includes `billingExport` subset only when approved + ack + locked note + valid fingerprint |
| Client portal | Hides `returned` / `rejected` sessions |
| Late reason | Required for late notes |
| Attachments | Draft-only soft-delete (retain publicIds for snapshots); max 10 active |
| Templates | Role-forced scope; `definitionSnapshot` on apply |
| List + calendar | Admin/worker/client session surfaces share list/calendar toggle; calendar uses month `startDate`/`endDate` + `limit≤500` |
| Date filters | `GET /timesheet` applies `startDate`/`endDate` on `clockIn` (end-of-day for date-only); sorts include `client` / `updated` |
| CSV export | Same list filters with `format=csv` (cap 5000) on admin `/timesheet`, worker `/my-timesheets`, client `/client-sessions` |
| Review queue filters | `GET /progress-note/review-queue` supports `clientName`, `startDate`, `endDate`, `status`, pagination |

---

## 9. Remaining gaps

| Priority | Gap | Notes |
|---|---|---|
| P2 | Template `definition.sections` fully driven form builder | Hints + category structured UI shipped; dynamic section renderer partial |
| P3 | GPS / travel / SCHADS / AI assist | Explicitly out of current stack roadmap |
| P3 | Drawn / OTP acknowledgement UX polish | Model + client typed path exist; drawn/OTP capture UI incomplete |
| Ops | Multi-org tenant IDs | Global catalog until product reopens multi-tenant |

---

## 10. Suggested review prompts (for other AI models)

Copy one of these when asking another model to plan or critique:

1. **Integrity:** “Using `docs/agent-notes/timesheet-progress-note-system.md`, list mutations that can leave a timesheet approved without a locked note or without acknowledgement. Propose the smallest BE+FE fix.”
2. **State machines:** “Propose a single status enum set for timesheets and notes that eliminates unused values and supports reject→resubmit without breaking existing Mongo documents.”
3. **Templates:** “Design Phase-2 template scopes (work type / client assignment) that extend `scope: shared|personal` without multi-tenant org IDs.”
4. **Client portal:** “Specify the minimal client UX for session list → note read → acknowledgement → correction request, citing existing routes only.”
5. **Data model:** “Propose indexes and retention fields for timesheets + notes aligned with `care-record-retention.md`.”

---

## 11. File index (quick)

```
backend/constants/careRecordBlockers.js
backend/constants/careRecordTransitions.js
backend/services/careRecordIntegrityService.js
backend/services/careRecordPolicyService.js
backend/services/careRecordReminderService.js
backend/services/incidentEscalationService.js
backend/services/progressNoteVersionService.js
backend/models/TimeSheet/time-sheet-model.js
backend/models/ProgressNote/progress-note-model.js
backend/models/ProgressNote/progress-note-version-model.js
backend/models/CareRecord/care-record-policy-model.js
backend/routes/care-record-compliance-routes.js
backend/services/timesheetComplianceService.js
backend/services/progressNoteService.js

frontend/src/constants/careRecordBlockers.js
frontend/src/components/careRecord/*
frontend/src/components/careRecord/SessionCalendar.jsx
frontend/src/components/careRecord/ViewModeToggle.jsx
frontend/src/utils/exportCsv.js
frontend/src/pages/AdminPages/Timesheets/ViewAllTimesheets.jsx
frontend/src/pages/AdminPages/Timesheets/CareRecordCompliance.jsx
frontend/src/pages/Timesheet/WorkerTimesheet/WorkerTimesheet.jsx
frontend/src/pages/ClientPages/ClientSessions/ClientSessions.jsx
frontend/src/components/ProgressNote/AdminProgressNoteReview/ProgressNoteReviewQueue.jsx
```

---

## 12. Manual QA (list / calendar / CSV)

Step-by-step role flows, URLs, and responsive checks:

→ [`care-record-list-calendar-test-guide.md`](./care-record-list-calendar-test-guide.md)

Role sidebar smoke (every visible nav item, zero 404s) + Phase 2 client product + force-approve:

→ [`role-subnav-e2e-matrix.md`](./role-subnav-e2e-matrix.md)

## 13. Integrity test commands

From `backend/`:

```bash
npm run test:integrity          # pure unit checks (no DB)
npm run test:integrity:db       # service integration against MONGO_URI (creates+cleans fixtures)
E2E_PASSWORD='…' npm run test:care-records   # full multi-role HTTP happy path + integrity gates
```

## 14. One-paragraph summary

Workers clock a timesheet (`draft`/`returned` → `submitted`), write locked progress notes, and capture participant ack (fingerprint-bound). Admins approve atomically via shared `complianceState` (no silent bulk force), return for edits or terminal-reject fraud/voids, and review notes with version snapshots. Policy, reminders, incident SLA, and a billing-ready export subset close the ops loop; AI/GPS/SCHADS remain out of scope.
