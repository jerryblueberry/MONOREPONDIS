# Progress notes — compliance & audit implementation

**Status:** Phase A shipped (lock, soft-archive, fail-closed audit, service layer, addenda)  
**Stack:** MongoDB / Mongoose · Express · React · existing `AuditLog` / roles  
**Related:** `codebase-findings.md`, `progress-notes-enhancement-roadmap.md`

This is engineering documentation, not legal advice. Retention and practice-standard obligations must be confirmed by the organisation’s compliance owner.

---

## 1. Goals

| Goal | Implementation |
|---|---|
| Notes are clinical/operational records | Locked after submit; content not overwritten |
| Corrections are transparent | Append-only **addenda** with reason |
| No silent history loss | Soft discard (drafts) / soft archive (locked); never hard-delete notes or audit |
| Every meaningful write is auditable | `AuditService.logProgressNoteAction` in the **same Mongo transaction** as the write |
| Audit failure is a failed action | `failClosed: true` for progress notes |
| Minimal PII in logs | Audit descriptions use note id + action; content diffs redacted |
| Scalable layering | `progressNoteService` owns rules; controller is HTTP-only |

---

## 2. Architecture

```
Route (auth + restrictTo + express-validator)
  → Controller (validate → call service → ApiResponse)
    → ProgressNoteService (access, state machine, transactions)
      → ProgressNote model + AuditLog (via AuditService)
```

**Do not** put state transitions or ownership checks in React. UI hides actions; API enforces them.

---

## 3. State machine

```
DRAFT ──submit──▶ SUBMITTED (lockedAt set)
                    │
                    ├── addendum──▶ (same note, addenda[] grows)
                    └── archive──▶ ARCHIVED (archivedAt set)

DRAFT ──discard──▶ discardedAt set (hidden from lists)
```

| Status | Content edit | Addendum | Soft remove |
|---|---|---|---|
| `draft` | Author / admin | No | Discard |
| `submitted` / `reviewed` / `approved` | No (`NOTE_LOCKED`) | Yes | Archive (approved: admin only) |
| `archived` | No | No | — |

**Idempotent submit:** if already `submitted` + `lockedAt`, return the note (safe retries).

**PUT `/progress-note/:id`:** draft fields only. Status changes via `POST /:id/submit`.

---

## 4. Data model (additive)

On `ProgressNote`:

- `submittedAt`, `lockedAt`
- `archivedAt`, `archivedBy`, `archiveReason`
- `discardedAt`, `discardedBy`
- `addenda[]` `{ authorId, reason, body, createdAt }` — insert-only usage
- `isLateEntry`, `lateReason` (clock-out + 24h heuristic)
- Virtual `isContentLocked`
- Default `find` middleware excludes archived/discarded (`includeInactive: true` to override)

On `AuditLog.action` enum (additive): `returned`, `archived`, `addendum`, `read`.

Indexes retained: `(workerId, timesheetId, createdAt)`, `(status, submittedAt)`, text index.

---

## 5. API surface (current)

| Method | Path | Roles | Behaviour |
|---|---|---|---|
| POST | `/api/v1/progress-note` | worker, admin | Create draft or `submit: true` create+lock |
| GET | `/api/v1/progress-note/get/:timesheetId` | worker, admin, client | Paginated active notes + audit summary |
| GET | `/api/v1/progress-note/:id` | worker, admin, client | Detail (+ optional audit) |
| PUT | `/api/v1/progress-note/:id` | worker, admin | Update **draft** only |
| POST | `/api/v1/progress-note/:id/submit` | worker, admin | Lock (idempotent) |
| POST | `/api/v1/progress-note/:id/addenda` | worker, admin | Append correction |
| DELETE | `/api/v1/progress-note/:id` | worker, admin | Soft discard or archive |
| GET | `/api/v1/progress-note/:id/audit-logs` | worker, admin, client | Audit page |

Stable error codes (in `data.code` when AppError):  
`NOTE_LOCKED`, `NOT_AUTHORIZED`, `NOT_FOUND`, `VALIDATION_FAILED`, `INVALID_TRANSITION`, `AUDIT_FAILED`, `CONFLICT`.

---

## 6. Audit rules

1. **Same transaction** as the business write (`mongoose.startSession` + `withTransaction`).
2. **Fail closed** for progress notes — if audit insert fails, transaction aborts.
3. One event per meaningful action: `created`, `updated`, `submitted`, `addendum`, `archived`, `deleted` (draft discard).
4. Descriptions: `Progress note <id> <action>` — **no note body / client free-text dumps**.
5. `changes` redact `content` / structured payloads to `[redacted]` or `{ changed: true }`.
6. `subjectUserId` set to the note’s `workerId` when available (subject of the record).

Timesheet audits remain soft-fail by default (`failClosed: false`) for backward compatibility; migrate later if desired.

---

## 7. Access control (current)

| Role | Create / edit draft / submit / addendum | Read |
|---|---|---|
| Worker | Own timesheet notes | Own |
| Admin | Any (create requires timesheetId) | Any |
| Client | No mutate UI/API | Timesheet name match or owns timesheet row |

Phase C will replace name matching with `clientId`. Until then, treat client read as transitional.

---

## 8. Frontend behaviour

- **Save draft** → create/update without lock.
- **Submit** → confirm dialog (“locked; use addendum”) → create with `submit: true` or update draft then `POST submit`.
- **Edit** only for drafts; locked notes show **Add addendum** / **Archive**.
- **Discard draft** / **Archive** via soft DELETE.
- Activity list shows audit events (no PII bodies).

Components: `ProgressNoteDrawer`, `AddProgressNoteDrawer`, `TimesheetProgressNote` under Paubha FormDrawer/FormDialog.

---

## 9. Scalability notes

- List queries always filter `archivedAt` / `discardedAt` null + timesheet/worker indexes.
- Audit list capped (`limit` 20–100); do not embed full audit history on every note card long-term — keep summary on timesheet fetch, detail on demand.
- Transactions require a **replica set** (Mongo Atlas default). Local standalone may need replica set for `withTransaction`; if local fails, enable single-node RS.
- Future: shard-friendly ObjectIds; avoid unbounded `addenda` growth by paging addenda in API if notes get many corrections.

---

## 10. Testing checklist (manual / future automated)

- [ ] Create draft → appears in list → edit → save  
- [ ] Submit → locked badge → edit API returns `NOTE_LOCKED`  
- [ ] Re-submit same note → 200 idempotent  
- [ ] Addendum requires reason + body; appears under note + audit `addendum`  
- [ ] Discard draft → gone from list; audit `deleted`  
- [ ] Archive submitted → gone from list; audit `archived`  
- [ ] Worker cannot mutate another worker’s note  
- [ ] Client cannot POST/PUT/DELETE  
- [ ] Forced audit failure (simulate) rolls back note create  

---

## 11. Next phases (do not skip integrity)

1. **B** Review queue: `POST /:id/review` approve|return + admin UI  
2. **C** `clientId` on timesheet/note  
3. **D** Autosave + structuredData UI  
4. **E** Overdue notes vs timesheets  

---

## 12. File map

| Area | Path |
|---|---|
| Model | `backend/models/ProgressNote/progress-note-model.js` |
| Audit model | `backend/models/AuditLog/audit-log-model.js` |
| Audit service | `backend/services/auditService.js` |
| Note service | `backend/services/progressNoteService.js` |
| Controller | `backend/controllers/progress-note-controller.js` |
| Routes | `backend/routes/progress-note-routes.js` |
| API client | `frontend/src/api/progressNote.js` |
| Hooks | `frontend/src/hooks/useProgressNotes.js` |
| UI | `frontend/src/components/ProgressNote/WorkerProgressNote/*` |
