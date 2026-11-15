# Care record access matrix (timesheets + progress notes)

**Source of truth (API):** `backend/utils/careRecordAccess.js`  
**Compliance map:** [`au-ndis-care-record-compliance.md`](./au-ndis-care-record-compliance.md)  
**Portals:** Admin `/time-sheets` · Worker `/worker/timesheets` · Client `/client/workforce/sessions`  
**Nav E2E:** [`role-subnav-e2e-matrix.md`](./role-subnav-e2e-matrix.md)  

**Force-approve:** admins with `User.permissions` containing `timesheet:forceApprove` (or env `CARE_RECORD_FORCE_APPROVE_FOR_ADMINS=true`) may approve without a locked note when a written `forceReason` is supplied. Grant via Admin → User → Account access.

Workers author, clients view their care, admins oversee — with **`clientId` (User) as primary subject key**.

---

## Who does what

| Action | Worker | Client | Admin |
|---|---|---|---|
| Clock in/out, create/edit **draft** timesheet | Own only | — | — |
| Submit timesheet | Own only | — | — |
| Participant acknowledgment | May capture | Sign own | May capture |
| Approve / reject timesheet | — | — | Yes (ack required) |
| List all timesheets | — | — | Yes (`GET /timesheet`) |
| View session history | Own | Own `clientId` (submitted+) | All |
| Create / edit / submit progress note | Own timesheet | — | On any timesheet |
| Review note (approve / return) | — | — | Yes |
| Request correction (APP 13) | — | Yes | Yes |
| Addendum on locked note | Own | — | Yes |
| View progress notes | Own (incl. drafts) | Submitted+ public/internal | All |
| Soft discard draft / archive note | Own (rules apply) | — | Yes |
| Evidence export | Own clients | Own pack | Any client |

---

## Visibility rules (client)

**Timesheets** when:

1. `clientId` matches the logged-in client (legacy: name match if `clientId` null), and  
2. `status` ∈ submitted | pending_review | approved  
   (`returned` and `rejected` are **hidden** from the client portal — see `CLIENT_VISIBLE_TIMESHEET_STATUSES` in `careRecordAccess.js`)  

**Progress notes** when:

1. Same `clientId` rule (or explicit `sharedWith`), and  
2. `status` ∈ submitted | reviewed | approved, and  
3. `confidentialityLevel` ∈ public | internal (unless shared)

---

## Routes

| Role | UI | Primary APIs |
|---|---|---|
| Admin | `/time-sheets` | `GET/PATCH /api/v1/timesheet…`, progress-note review |
| Worker | `/worker/timesheets` | `/timesheet/my-timesheets`, `support-clients`, clock-*, progress-note mutate |
| Client | `/client/workforce/sessions` | `GET /timesheet/client-sessions`, acknowledge, evidence-export, note GET + correction-request |
