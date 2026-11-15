# Care record retention (AU working rule)

## Policy

- Soft-retain **timesheets** and **progress notes** (and their audit rows) for **at least 7 years** from the date the record is created.
- Prefer **soft discard** (drafts) and **soft archive** (submitted+) — never hard-delete care records or audit logs in application flows.
- Do **not** enable automated destruction without a documented legal review, hold checks, and an export/backup step.

## Rationale

NDIS rules set firm multi-year periods for incident, complaint, and worker-screening records. Participant case notes / support evidence are also expected to survive payment assurance and Practice Standards information-management audits. Aligning on **7 years** matches common AU health-record and NDIS operational guidance used as a safe working rule.

## System behaviour

| Record | Delete behaviour |
|---|---|
| Timesheet draft | `discardedAt` (+ audit `deleted`) |
| Timesheet submitted+ | `archivedAt` (+ audit `archived`) |
| Progress note draft | `discardedAt` |
| Progress note locked | `archivedAt` / status `archived` |
| AuditLog | Append-only; never purged by app APIs |
| Progress note attachments | Soft-delete (`discardedAt`) — keep `publicId`/`url` so `progress_note_versions` snapshots remain valid for the 7-year window |
| Note versions | `progress_note_versions` retained with parent note; do not purge independently |

## Future (not enabled)

- Scheduled archive job that only moves cold data to cooler storage  
- Destruction workflow with dual approval + legal hold flag  
