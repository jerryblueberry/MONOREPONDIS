# Progress notes — enhancement roadmap (current stack only)

**Stack locked:** MongoDB / Mongoose · Express · React · Tailwind v4 / Paubha · existing JWT + `restrictTo` roles · existing `AuditService` / `ApiResponse` / FormDrawer.

**Not in scope:** Postgres migration, new auth system, new UI library, industry profile engine rewrite, AI assist.

Each slice: model/service → route → UI → manual verify (add tests when a runner exists). Stop between phases for review.

---

## Priority legend

- **P0** — integrity / compliance-shaped; do before more features  
- **P1** — core workflow users need next  
- **P2** — NDIS-useful / coordinator value  
- **P3** — polish / scale  

---

## Phase A — Integrity hardening (P0)

Ship these before new UI surfaces.

| # | Change | How (same stack) |
|---|---|---|
| A1 | **Lock after submit** | Service: reject content edits when status ∈ submitted/reviewed/approved/archived. Allow status transitions only via dedicated endpoints. |
| A2 | **Soft-delete / archive** | Add `archivedAt`, `archivedBy`, `archiveReason`. Replace hard `delete` with archive; drafts-only “discard” soft-delete. Never delete audit rows. |
| A3 | **Audit fail-closed** | `AuditService.logProgressNoteAction` throws on failure; wrap note write + audit in a Mongoose session transaction where possible. |
| A4 | **Strip PII from logs** | Audit `description` uses note id + action; winston never logs `content` / full answers. |
| A5 | **Extract `progressNoteService`** | Move rules out of controller; controller stays thin (repo pattern). |

**Done when:** Submitted note cannot be content-edited; delete is soft; failed audit rolls back create/submit.

---

## Phase B — State machine + review (P0/P1)

| # | Change | How |
|---|---|---|
| B1 | Explicit transitions | `POST .../submit`, `POST .../review` `{ decision: 'approve' \| 'return', comment }`. Idempotent submit. |
| B2 | Return → draft version | On return: bump `version`, store previous snapshot in `progress_note_versions` (new collection or array), set status `draft` (or add `returned` to enum if preferred — align with model). |
| B3 | Addenda | New insert-only `addenda[]` or `ProgressNoteAddendum` collection: author, reason, body, createdAt. Only on locked notes. |
| B4 | Review queue UI | Admin page or tab: list `status=submitted`, open note, approve/return. Reuse Paubha table patterns from admin users/timesheets. |
| B5 | Audit actions | Extend enum carefully: `reviewed` already missing vs guide — add `returned`, `addendum`, `archived`, `read` if needed without breaking existing values. |

**Done when:** Worker submits → coordinator approves/returns → locked note only accepts addendum.

---

## Phase C — Subject identity + access (P1)

| # | Change | How |
|---|---|---|
| C1 | `clientId` on Timesheet + ProgressNote | ObjectId → ClientProfile/User; keep `clientName` denormalized from timesheet. |
| C2 | Relationship checks | Worker: timesheet.workerId; Client: clientId match (replace fragile name equality as primary); Admin: all. |
| C3 | Share with client | Use `sharedWith` / visibility; client list filter `shared` or confidentiality ≤ allowed. |
| C4 | Frontend route awareness | Worker mutate; client read-only shared; admin review — already partially done. |

**Done when:** Access no longer depends on string name match alone.

---

## Phase D — Editor quality (P1)

| # | Change | How |
|---|---|---|
| D1 | Autosave draft | Debounced PATCH while `draft`; “Saved …” indicator; warn on navigate. |
| D2 | Structured sections UI | Render/edit existing `structuredData` by category (incident/medical/goals/behaviors) with Paubha fields — model already supports it. |
| D3 | Custom fields | Wire `CustomFieldsRenderer` to Paubha inputs (replace leftover MUI). |
| D4 | Prefill from timesheet | clientName, timesheetId, occurred window from clockIn/clockOut, late-entry detection. |
| D5 | Confirm on submit | FormDialog: “Submitted notes can’t be edited; use addendum later.” |

**Done when:** Worker finishes a useful note in ≤2 minutes on mobile FormDrawer.

---

## Phase E — Timesheet ↔ note operations (P1/P2)

| # | Change | How |
|---|---|---|
| E1 | Overdue / missing notes | Query: timesheets in date range without submitted note; badge on worker timesheet list + admin report. |
| E2 | Optional gate | Config flag: cannot approve timesheet without submitted note (product decision). |
| E3 | Time reconciliation flags | Compare note recordedAt vs timesheet clockOut; set `isLateEntry` + reason. |
| E4 | History panel | Versions + reviews + addenda + audit in note detail (extend Activity section). |

---

## Phase F — Templates (P2) — still Mongo

| # | Change | How |
|---|---|---|
| F1 | `ProgressNoteTemplate` collection | definition JSON (sections/fields), version int, immutable once used. |
| F2 | Snapshot on note | Store `definitionSnapshot` + `templateVersion` on create. |
| F3 | Field renderer | Generic renderer for field types already sketched in guide; map onto Paubha. |
| F4 | Starter “quick note” + “daily support” | Seed docs; org-level later if multi-tenant returns. |

Do **not** build full industry_profiles until org/tenant model is real.

---

## Phase G — NDIS-shaped features when dependencies exist (P2)

| Feature | Prerequisite | Approach |
|---|---|---|
| Goal linking | Goals on client plan (new or ClientProfile) | Use `structuredData.goals` / join collection |
| Incident prompt | Incident module or lightweight Incident model | Force link/create when category=incidents |
| Medication record | Policy | Extend structuredData.medical; refusals → risk flag |
| Restrictive practice flag | Product | Boolean + requires review |
| Evidence export | — | PDF/CSV of notes by client+date; audit `export` |
| Participant shared summary | C3 | Plain-language field or shared visibility |

---

## Phase H — Search, timeline, reports (P3)

- List endpoint with filters (status, worker, clientId, date, risk) — text index already on note.
- Client/worker timeline page.
- Simple reports: overdue count, time-to-submit (admin dashboard cards).
- Notifications: note returned, review needed (reuse `notificationService`).

---

## Explicit non-goals (near term)

- Migrating to PostgreSQL / Prisma / SQL migrations  
- Replacing role RBAC with fine-grained permission strings (unless product redesigns auth globally)  
- Building parallel `NoteV2` modules  
- Mixing new MUI into the Paubha note UI  
- Hardcoding “Participant” — keep product term **Client** until a terminology config exists  
- AI rewrite/summarise  

---

## Suggested build order (shippable slices)

1. **A1–A5** integrity  
2. **B1, B3, B5** submit lock + addendum + audit actions  
3. **D1, D5** autosave + submit confirm  
4. **B2, B4** return/approve + admin review queue  
5. **C1–C2** clientId  
6. **D2–D4** structured editor + late entry  
7. **E1–E4** overdue + history  
8. **F*** templates  
9. **G***/**H*** as dependencies land  

---

## Definition of done (each PR)

- Extends existing ProgressNote / Audit / FormDrawer paths — no forks  
- Role + ownership checks on every route  
- Audit written for each meaningful write; fail closed after A3  
- Mobile FormDrawer usable; loading / empty / error / success  
- No note content in logs or URLs  
- Assumptions listed in PR; update this file or `docs/decisions/` when introducing a new convention  

---

## Immediate next implementation slice (recommended)

**Phase A — done (2026-11-07).** See `progress-notes-compliance-implementation.md`.

**In flight / shipped with AU compliance pass (2026-11-07):**
- Phase B1/B4 — `POST /:id/review` + admin review queue on `/time-sheets`
- Phase C1–C2 — `clientId` + `ndisNumber` on timesheet/note; access by clientId
- Phase E2 — approve warns when no submitted note; ack required before approve
- Phase G evidence export — `GET /timesheet/evidence-export`
- See `au-ndis-care-record-compliance.md` + `care-record-retention.md`

**Next:** Phase D editor quality (autosave, structured UI) and stronger job→session auto-bind UX.
