# Care record list + calendar — testing guide

Manual QA playbook for the **list / calendar / date-range filters / CSV export** work on care-record surfaces. Use this tomorrow to walk every role and confirm behaviour without guessing navigation.

Related system notes: [`timesheet-progress-note-system.md`](./timesheet-progress-note-system.md).  
Role sidebar E2E (all visible links, no 404s) + Phase 2 backlog: [`role-subnav-e2e-matrix.md`](./role-subnav-e2e-matrix.md).

---

## 0. What changed (this slice)

| Area | Change |
|---|---|
| Shared UI | `ViewModeToggle` (List \| Calendar) + `SessionCalendar` month grid + `exportCsv` helper |
| Admin timesheets | List/calendar, date filters fixed on BE, **Export CSV**, sorts `client` / `updated` |
| Worker timesheets | Same list/calendar + **Export CSV** (month bounds in calendar mode) |
| Client sessions | Same list/calendar + **Export CSV** + **Evidence pack** (passes date filters) |
| Progress note review | Client / status / date filters + pagination |
| Backend | `startDate`/`endDate` on `clockIn` (end-of-day for date-only); `format=csv` (≤5000 rows); review-queue filters |

**Not in this slice:** GPS/SCHADS/AI, compliance dashboard calendar, FullCalendar library.

---

## 1. Local setup

```bash
# Terminal A — backend
cd backend && npm run dev
# Expect API on http://localhost:8000

# Terminal B — frontend
cd frontend && npm run dev
# Expect app on http://localhost:5173
```

| Role | Login entry | Portal notes |
|---|---|---|
| Admin | http://localhost:5173/login | Worker portal login; admin role lands on admin dashboard |
| Worker | http://localhost:5173/login | Support Worker Portal (`#worker`) |
| Client | http://localhost:5173/client/login | Client Care Portal (`#client`) |

Use verified accounts from local DB / `backend/scripts/e2e-care-records.js` candidates. Password via env only — do **not** commit secrets:

```bash
# Example HTTP smoke (password from your local vault / E2E_PASSWORD)
export E2E_PASSWORD='…'
```

Accounts used successfully in browser E2E (emails only):

| Role | Email (example) |
|---|---|
| Admin | `sajan2121089@iimscollege.edu.np` |
| Worker (with sessions) | `queittoutouffoivu-9448@yopmail.com` (Seedhe Maut) |
| Client | `calunnougreze-9010@yopmail.com` (Client November Seven) |

Other worker candidates in the e2e script may have **0** timesheets — prefer Seedhe Maut for calendar checks.

---

## 2. URL map (bookmark these)

| Surface | Path | Query params that matter |
|---|---|---|
| Admin timesheets (list) | `/time-sheets` | `status`, `workType`, `clientName`, `billable`, `startDate`, `endDate`, `sort`, `page`, `limit` |
| Admin timesheets (calendar) | `/time-sheets?layout=calendar` | `calMonth=YYYY-MM` (optional), same filters except page |
| Admin progress notes tab | `/time-sheets?view=progress-notes` | Review filters are **local state** (not URL yet) |
| Admin compliance KPI | `/admin/care-record-compliance` | Deep-links into timesheets; no calendar on this page |
| Admin care record policy | `/admin/care-record-policy` | GET/PUT `/care-record/policy` |
| Admin care logs | `/admin/care-record-logs` | Audit / entity filters |
| Worker timesheets | `/worker/timesheets` | Layout is **local state** (`list` \| `calendar`) |
| Client sessions | `/client/workforce/sessions` | `layout=calendar`, `calMonth`, `status`, `workType`, `startDate`, `endDate`, `sort`, `page`, `limit` |

Sidebar navigation:

| Role | Click path |
|---|---|
| Admin | **Care records → Timesheets** (or Progress note reviews / Compliance) |
| Worker | **Time Sheet** |
| Client | **Workforce → Sessions** |

---

## 3. Shared UI checklist (every list surface)

On each page below, confirm:

1. **List** view shows Paubha `Table` + pagination (or empty state).
2. **Calendar** toggle shows month grid (`November YYYY`), Prev / Today / Next.
3. Calendar chips show client/worker label + time + status; click opens detail drawer / detail panel.
4. **Show filters** reveals status / work type / date range (`DateField`, `DD/MM/YYYY`).
5. Changing dates or status **reduces or changes** the row/chip set (not a silent no-op).
6. **Export CSV** downloads a file (not JSON); open it and confirm header row:
   `id,worker,client,clockIn,clockOut,hours,pay,workType,status,billable,acknowledged,noteStatuses,complianceReady`
7. Mobile (~390px): sidebar collapses to icon rail; header actions wrap; filters stack; calendar still usable (day cells are tight — expected).

---

## 4. Complete flows by role

### 4.1 Client — sessions list / calendar / export

**Goal:** Participant can find sessions by day, open care-record details, export CSV, and download evidence with the same date window.

| Step | Action | Expect |
|---|---|---|
| 1 | Open http://localhost:5173/client/login → sign in as client | Lands on `/client-dashboard` |
| 2 | Sidebar **Workforce → Sessions** | `/client/workforce/sessions` — table of sessions (returned/rejected hidden) |
| 3 | Confirm header: **List** (pressed), **Calendar**, Show filters, Refresh, **Export CSV**, **Evidence pack** | All present |
| 4 | Click **Calendar** | URL gains `?layout=calendar`; month grid; chips for that month |
| 5 | Click a session chip | **Session details** drawer: Care record checklist, session meta, Progress notes CTA |
| 6 | Close drawer → **Show filters** → set From/To to current month → apply via URL updates | Calendar/list respect range |
| 7 | **Export CSV** | Browser download; `Content-Type: text/csv` |
| 8 | **Evidence pack** | JSON download; should honour current `startDate`/`endDate` when set |
| 9 | Switch back to **List** | Table + rows/pagination restored |
| 10 | Resize to phone width | Expand sidebar control; wrapped buttons; drawer full-bleed |

**Pass criteria:** Calendar chips match list count for the month; CSV row count ≈ filtered total; drawer shows compliance checklist.

---

### 4.2 Worker — own timesheets list / calendar / export

**Goal:** Worker sees own sessions on a calendar, filters them, exports CSV.

| Step | Action | Expect |
|---|---|---|
| 1 | Open http://localhost:5173/login → sign in as Seedhe Maut (or a worker with hours) | Worker shell |
| 2 | Sidebar **Time Sheet** | `/worker/timesheets` — metrics + table |
| 3 | Confirm **List \| Calendar**, Filters, **Export CSV**, Clock in / New entry | Present |
| 4 | Click **Calendar** | Month grid; chips titled with **client** name |
| 5 | Click a chip | Timesheet detail drawer / activity (existing worker detail) |
| 6 | **Filters** → status / client / dates → Apply | List and calendar refresh |
| 7 | **Export CSV** | CSV of filtered (or month-bounded if calendar) rows |
| 8 | Mobile width | Actions wrap; calendar scrolls; sidebar icon rail |

**Pass criteria:** Worker with data shows ≥1 chip in the current month; empty worker accounts still render empty calendar without errors.

---

### 4.3 Admin — timesheets triage list / calendar / CSV

**Goal:** Ops can filter by date, scan the month, export CSV, open care-record detail.

| Step | Action | Expect |
|---|---|---|
| 1 | Login as admin → **Care records → Timesheets** | `/time-sheets` |
| 2 | Confirm metrics, **List \| Calendar**, Show filters, Refresh, **Export CSV**, tabs Timesheets / Progress notes | Present |
| 3 | **Show filters** → set Start/End for current month → Reset then re-apply | Totals change; **date filter must work** (previously broken on admin) |
| 4 | Click **Calendar** | URL `?layout=calendar`; chips like `Client · Worker` + status |
| 5 | Click chip | Timesheet details drawer + compliance checklist / actions |
| 6 | **Export CSV** | CSV with same filter set (no page limit dump of one page only) |
| 7 | Sort: Client name / Recently updated | Order changes sensibly |
| 8 | Mobile | Header wraps; calendar usable; table scrolls sideways in list mode |

**Pass criteria:** Date range on admin is **not** a no-op; CSV includes rows outside the visible page when more exist; calendar month nav updates `calMonth`.

---

### 4.4 Admin — progress note review filters

**Goal:** Review queue is filterable (not a fixed 50-row dump).

| Step | Action | Expect |
|---|---|---|
| 1 | From `/time-sheets` open tab **Progress notes** (or Care records → Progress note reviews deep link into same queue) | Title “Progress note review”; empty or submitted list |
| 2 | **Show filters** | Client, Status (Submitted/Returned/Reviewed/Approved), From/To, Apply, Reset |
| 3 | Status → **Approved** → Apply | Rows of approved notes; Approve/Return **disabled** |
| 4 | Status → **Submitted** → Apply | Only submitted (often empty if queue cleared); Approve/Return enabled when present |
| 5 | Open **Review** on a row | FormDrawer: summary, content, comment, version history, footer Close/Return/Approve |
| 6 | Pagination Previous/Next | Disabled correctly on single page |

**Pass criteria:** Status filter changes counts; submitted notes remain reviewable; approved notes are read-only actions.

---

### 4.5 Optional integrity smoke (still relevant)

Not new in this slice, but still the core care-record path:

1. Worker clocks / submits timesheet + locked progress note.
2. Client acknowledges (Sessions → Details / Acknowledge).
3. Admin approves only when compliance gates clear (ack + locked note).
4. Compliance page `/admin/care-record-compliance` deep-links blocked rows into `/time-sheets?timesheetId=…`.

Automated: from `backend/`:

```bash
npm run test:integrity
npm run test:integrity:db
E2E_PASSWORD='…' npm run test:care-records
```

---

## 5. API smoke (same filters as UI)

Base: `http://localhost:8000/api/v1`

```bash
# Login → token (portal: admin | worker | client)
TOKEN=$(curl -s -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"…\",\"password\":\"$E2E_PASSWORD\",\"portal\":\"admin\"}" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('data',d).get('accessToken') or '')")

# Admin list + date range
curl -s -H "Authorization: Bearer $TOKEN" \
  "$API/timesheet?page=1&limit=20&startDate=2026-11-01&endDate=2026-11-30&sort=date-desc"

# Admin CSV
curl -s -D - -o /tmp/admin.csv -H "Authorization: Bearer $TOKEN" \
  "$API/timesheet?format=csv&startDate=2026-11-01&endDate=2026-11-30" | head

# Worker / client equivalents
# GET /timesheet/my-timesheets?format=csv&startDate=…&endDate=…
# GET /timesheet/client-sessions?format=csv&startDate=…&endDate=…

# Review queue
curl -s -H "Authorization: Bearer $TOKEN" \
  "$API/progress-note/review-queue?page=1&limit=20&status=approved"
```

Expect CSV responses: `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="…"`.

---

## 6. Responsive checklist

| Check | Pass |
|---|---|
| Viewport ~390×844 | Sidebar collapses; Expand control visible |
| Header actions | Wrap to multiple rows; no clipped primary CTA |
| Filters panel | Stacked fields; DateField `md` height matches selects |
| Calendar | Month header + grid visible; chips tappable; horizontal overflow OK |
| List table | Horizontal scroll inside table frame; footer pagination stays visible |
| Drawers | Full viewport on small screens (`FormDrawer`) |

Known tight UX (acceptable for v1): calendar day cells with status badges feel dense under 400px.

---

## 7. Regression watchlist

| Issue | How it showed up | Check |
|---|---|---|
| Admin date range ignored | FE sent `startDate`/`endDate`; BE only keyed `dateRange` | Filter Nov → total must change |
| Export was JSON one page | Old admin Export | Must be CSV + shared filters |
| Worker JSX parse break | Ternary around Table | `/worker/timesheets` must compile (Vite no Internal server error) |
| Empty review queue | Default status `submitted` | Switch status to `approved` to see historical notes |
| Wrong worker for calendar demo | Some yopmail workers have 0 sheets | Use Seedhe Maut account |

---

## 8. Suggested tomorrow order (30–40 min)

1. Client §4.1 (10 min) — proves participant calendar + CSV + evidence.
2. Worker §4.2 (8 min) — proves author calendar + CSV.
3. Admin §4.3 (10 min) — proves ops triage + date fix + CSV.
4. Admin §4.4 (5 min) — proves review filters.
5. Optional §5 API CSV headers (5 min) if UI download is awkward in the browser.

Tick each **Pass criteria** row; if anything fails, capture URL + screenshot + network call name before changing code.

---

## 9. File touch list (for code review)

```
backend/controllers/timesheet-controller.js
backend/controllers/progress-note-controller.js
backend/services/progressNoteService.js

frontend/src/components/careRecord/ViewModeToggle.jsx
frontend/src/components/careRecord/SessionCalendar.jsx
frontend/src/utils/exportCsv.js
frontend/src/pages/AdminPages/Timesheets/ViewAllTimesheets.jsx
frontend/src/pages/Timesheet/WorkerTimesheet/WorkerTimesheet.jsx
frontend/src/pages/ClientPages/ClientSessions/ClientSessions.jsx
frontend/src/components/ProgressNote/AdminProgressNoteReview/ProgressNoteReviewQueue.jsx
frontend/src/api/progressNote.js
docs/agent-notes/timesheet-progress-note-system.md
docs/agent-notes/care-record-list-calendar-test-guide.md   ← this file
```
