# Codebase findings — Progress notes (guide vs repo)

**Date:** 2026-11-07  
**Audience:** agents implementing progress-note enhancements  
**Rule:** Existing repo conventions win except security / privacy / audit / integrity.

---

## Stack reality (do not migrate)

| Guide assumption | This repo |
|---|---|
| PostgreSQL (PERN) | **MongoDB + Mongoose** |
| SQL migrations | Schema changes via Mongoose models (no migration folder today) |
| `organisation_id` everywhere | `organizationId` **commented out** on ProgressNote / Timesheet |
| Permission strings (`note:create`) | **Role strings:** `worker`, `client`, `admin`, `employer` via `restrictTo(...)` |
| Separate note pages | Notes live **inside timesheet drawers** (worker + admin) |

**Decision:** Keep MERN + Express + React + Tailwind v4 / Paubha. Achieve guide *intent* with functional enhancements on the current stack. Do **not** introduce Postgres, Prisma, or a second auth/permission system.

---

## 1. Inventory

### Packages
- **Backend:** Express 4, Mongoose 8, express-validator (+ joi/zod present), JWT cookies, Winston, Helmet, Cloudinary.
- **Frontend:** Vite/React 18, TanStack Query 5, Axios, Tailwind **v4** (`@tailwindcss/vite`), Paubha/shadcn-style (`FormDrawer`, `Badge`, `Button`, `TextField`, `RichTextField`), React Router 7. Legacy MUI/Ant still present on older pages — **new UI follows Paubha**, not MUI.
- **Package manager:** npm (lockfiles per package).
- **Tests:** Backend `test` script is a stub; no dedicated note tests yet.

### Layout
```
backend/
  routes/controllers/services/models/middlewares/utils/config
frontend/src/
  api/ components/ hooks/ pages/ context/ styles/
```

### Domain terminology in product
- UI copy uses **Client** (not Participant).
- Shift equivalent = **Timesheet**.
- Roles: worker / client / admin / employer.

---

## 2. Backend patterns (recorded answers)

| Question | Answer |
|---|---|
| ORM | Mongoose |
| Migrations | None — evolve schemas carefully; prefer additive fields |
| Validation | express-validator on progress-note routes |
| Auth | JWT access + refresh cookies (`authMiddleware.protect`) |
| AuthZ | `restrictTo('worker','admin',...)` + ad-hoc ownership in controllers |
| Errors / envelope | `ApiResponse` `{ success, statusCode, message, data }` |
| Logging | Winston (`logger`); avoid logging note body / PII |
| Pagination | `page` / `limit` |
| Multi-tenancy | **Not enforced** (org fields commented out) |
| Audit | `AuditLog` + `AuditService` — **best-effort** (errors swallowed) |
| Related entities | User, ClientProfile, Timesheet, ProgressNote. **No** Goal / Incident / NoteTemplate collections yet |
| Uploads | Cloudinary |
| Time | JS `Date` / Mongo dates; display via dayjs on client |

---

## 3. Frontend patterns

| Question | Answer |
|---|---|
| Tailwind | **v4** + semantic tokens in `frontend/src/styles/theme.css` |
| Design system | Paubha / `components/ui/*`; skill: `.cursor/skills/frontend-design` |
| `cn` / `cva` | Yes |
| Data | React Query + `api/progressNote.js` + `hooks/useProgressNotes.js` |
| Forms | Mix of controlled state + RHF elsewhere; notes use controlled FormDrawer |
| Toasts | react-hot-toast |
| Drawers | `FormDrawer` (full viewport mobile / right panel `sm+`) |

---

## 4. Progress notes — current state

### What already exists (keep / extend)
- Model: title, content, category, priority, confidentiality, tags, `structuredData` (behaviors/goals/incident/medical), `customFields`, attachments shape, status enum, `timesheetId`, `workerId`, `clientName`, review fields, `templateId` ref (unused), version.
- Indexes: worker+timesheet, text search, status, tags.
- Routes under `/api/v1/progress-note` with protect + role gates.
- CRUD + list-by-timesheet + audit-logs endpoint.
- Audit actions: created / submitted / updated / deleted.
- Worker UI: timesheet row → Progress notes FormDrawer → list + add/edit.
- Admin UI: timesheet detail → Progress notes drawer.
- Client: read path allowed when named on timesheet or owns timesheet row; mutate UI gated to worker/admin.

### Critical integrity gaps vs guide (fix first)

| Gap | Today | Guide / must-have |
|---|---|---|
| Lock after submit | Workers can still edit `submitted` / `reviewed` | Content locked after submit; corrections via **addendum** |
| Hard delete | `findByIdAndDelete` | Soft-archive only; never hard-delete notes/audit |
| Audit failure | Logged, business action continues | Audit write failure should **fail the action** (same logical unit) |
| State machine | Loose status field on PUT | Explicit transitions: draft→submitted→reviewed/returned→approved; addendum after lock |
| Layering | Business rules in controller | Extract `progressNoteService` (match timesheet/client services) |
| Subject link | `clientName` string only | Prefer `clientId` (ClientProfile/User) + keep name denormalized for display |
| Relationship checks | Worker owns timesheet | Keep; strengthen once `clientId` exists |
| Read audit | Not logged | Optional `note.read` for sensitive opens (throttle) |
| Templates | `templateId` dangling | Real template docs or drop unused ref until built |
| PII in logs | Title in audit description / winston | Prefer note id + action; avoid body/content |

### Functional gaps (high value, same stack)

1. **Submit / review / return / approve** dedicated endpoints (idempotent).
2. **Addenda** collection or subdocs (insert-only) for locked notes.
3. **Late entry** flag when note recorded long after timesheet clock-out.
4. **Review queue** admin page (filter `submitted`).
5. **Autosave draft** + leave-guard on editor.
6. **Structured sections in UI** (use existing `structuredData` / `customFields` — model ready, UI mostly title+content).
7. **Incident prompt** → deep-link or stub incident record (module may need to be created later).
8. **Goal linking** — schema slot exists (`structuredData.goals`); needs Goal entity or plan goals on ClientProfile first.
9. **Shared-with-client** visibility using existing `sharedWith` / confidentiality.
10. **Export PDF** for a note or date range (audit export action).
11. **Overdue notes** — timesheets without submitted note.
12. **Soft-delete drafts only**; archive submitted notes.

Out of scope for near-term (needs product + new domains): full industry profile engine, AI assist, Postgres FTS, permission-string RBAC rewrite, multi-org tenancy rebuild.

---

## 5. Decision rules applied

1. **Security/integrity** → follow guide intent (lock, soft-delete, harden audit).
2. **Style/libraries** → Paubha + existing ApiResponse + express-validator + AuditService.
3. **No pattern** → introduce service layer for notes; document in `docs/decisions/`.
4. **Guide Postgres schema** → map to **Mongoose collections / subdocuments**, not SQL tables.

---

## 6. Open questions for product owner

1. Is review required for **all** submitted notes or only high-priority / incident categories?
2. Should a timesheet be blocked from approval until a note is submitted?
3. Do clients get a portal view of shared notes in this release?
4. Is `clientId` on timesheets/notes required before go-live, or is `clientName` acceptable short-term?
5. Retention years and who can archive?
6. Are Goals / Incidents shipping as modules soon, or stub prompts only?
7. Confirm hosting region / privacy obligations (engineering is not legal advice).

---

## 7. Mapping guide phases → this repo (no stack change)

| Guide phase | Repo equivalent |
|---|---|
| Discovery | This document |
| Foundation | Harden AuditService; soft-delete fields; permissions stay role-based |
| Core CRUD + state machine | Extend ProgressNote model + `progressNoteService` |
| Worker UI | Extend existing FormDrawer flow (autosave, structured sections) |
| Templates | New `ProgressNoteTemplate` model using `customFields` renderer already started |
| Review workflow | Admin review queue + review endpoints |
| Addenda / late entry / history | New subdocs + history drawer section |
| NDIS pack | After clientId + goals/incidents exist; config flags on org/settings later |
| Timeline / search / export | Text index already; add list/timeline endpoints + PDF |
| Other industries | Config JSON later — not now |

See companion roadmap: `docs/agent-notes/progress-notes-enhancement-roadmap.md`.
