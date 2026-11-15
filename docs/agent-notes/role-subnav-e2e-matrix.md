# Role sub-nav E2E matrix (Phase 1 + Phase 2)

Manual smoke: open every **visible** sidebar item for each role → assert URL, page title / H1, and **no** `PageNotFound`. Then run care-record happy paths from [`care-record-list-calendar-test-guide.md`](./care-record-list-calendar-test-guide.md).

Related: [`timesheet-progress-note-system.md`](./timesheet-progress-note-system.md) · [`care-record-access-matrix.md`](./care-record-access-matrix.md)

**Budget:** ~60–75 min browser walkthrough (all three roles + Phase 2 client surfaces).

---

## 0. Setup

```bash
# Terminal A
cd backend && npm run dev

# Terminal B
cd frontend && npm run dev
# App: http://localhost:5173
```

| Role | Login | Notes |
|---|---|---|
| Client | `/client/login` | Individual + organisation accounts (Team nav is org-only) |
| Worker | `/login` → Support Worker | Worker shell |
| Admin | `/login` → admin account | Admin shell |

**Pass criteria:** status 200 page shell, correct H1/title, sidebar selection matches URL, never lands on `PageNotFound`.

---

## 1. Client — Phase 1 + Phase 2

`CLIENT_NAV_FLAGS` in `ClientSidebar.jsx` are **all true**. Team children only render when `accountType` is organisation-like.

| # | Sidebar | URL | Assert |
|---|---|---|---|
| C1 | Dashboard | `/client-dashboard` | Dashboard; quick actions → requests / sessions / documents |
| C2 | Profile → Basic Information | `/client/profile` | Profile form |
| C3 | Profile → Care Preferences | `/client/profile/preferences` | Preferences (individual) |
| C4 | Profile → Care Plan | `/client/profile/care-plan` | Care plan page |
| C5 | Profile → Communication | `/client/profile/communication` | Communication prefs |
| C6 | Workforce → Job Requests | `/client/workforce/requests` | Requests list |
| C7 | Workforce → Messages | `/client/workforce/messages` | Conversation list + composer |
| C8 | Workforce → Sessions | `/client/workforce/sessions` | Sessions list (+ calendar) |
| C9 | Documents → All | `/client/documents` | Table + Upload drawer |
| C10 | Documents → Pending | `/client/documents/pending` | Filtered pending |
| C11 | Documents → Expiring | `/client/documents/expiring` | Filtered expiring |
| C12 | Billing → Preferences | `/client/billing/preferences` | Billing prefs |
| C13 | Billing → Invoices | `/client/billing/invoices` | Invoices |
| C14 | Team → Members *(org)* | `/client/team/members` | Members table |
| C15 | Team → Invitations *(org)* | `/client/team/invitations` | Invite by email |
| C16 | Team → Permissions *(org)* | `/client/team/permissions` | Role matrix |
| C17 | Analytics → Engagement | `/client/analytics/engagement` | Metric cards |
| C18 | Analytics → Activity | `/client/analytics/activity` | Activity table |
| C19 | Analytics → Audit log | `/client/analytics/audit-log` | Audit table |
| C20 | Settings → General | `/client/settings/general` | Settings |
| C21 | Settings → Security | `/client/settings/security` | Security |

**Notification deep-links:** document / message types → `/client/documents*` / `/client/workforce/messages`.

---

## 2. Worker — flat nav

All worker dashboard routes use `WorkerRoute`.

| # | Sidebar | URL | Assert |
|---|---|---|---|
| W1 | Overview | `/overview` | Worker home |
| W2 | Profile | `/my-profile` | Profile |
| W3 | Available Jobs | `/available-jobs` | Jobs |
| W4 | Schedule | `/my-schedule` | Schedule |
| W5 | Certifications | `/my-certifications` | Certs |
| W6 | Work History | `/work-history` | History |
| W7 | Time Sheet | `/worker/timesheets` | List / calendar / CSV |
| W8 | Messages | `/worker/messages` | Assigned conversation inbox |
| W9 | Notifications | `/notifications` | Notification list |

---

## 3. Admin — Care records + core

| # | Sidebar | URL | Assert |
|---|---|---|---|
| A1 | Dashboard | `/admin-dashboard` | Admin home |
| A2 | User Management → All Users | `/admin/users` | Users directory |
| A3 | Client Management → All Clients | `/admin/clients` | Clients directory |
| A4 | Care records → Timesheets | `/time-sheets` | Timesheet list |
| A5 | Care records → Progress note reviews | `/time-sheets?view=progress-notes` | Review queue |
| A6 | Care records → Compliance | `/admin/care-record-compliance` | KPI cards |
| A7 | Care records → Care record logs | `/admin/care-record-logs` | Audit table |
| A8 | Care records → Progress note templates | `/admin/progress-note-templates` | Templates |
| A9 | Care records → Policy settings | `/admin/care-record-policy` | Policy form |
| A10 | Certifications (types) | `/certification-types` | Cert types |
| A11 | Settings → General | `/admin/settings/general` | Admin settings |

**Force-approve (A4 + User detail):**

1. Open an admin user → Account access → grant **Force-approve timesheets** (`timesheet:forceApprove`).
2. Re-login (permissions come from login payload).
3. On a submitted timesheet blocked only by missing note → Approve opens force dialog → reason ≥ 8 chars → success.

**Policy smoke (A9):** save late/overdue hours → version bumps → Compliance shows version.

---

## 4. Care-record happy path

→ [`care-record-list-calendar-test-guide.md`](./care-record-list-calendar-test-guide.md)

Order: **Client C8** → **Worker W7** → **Admin A4–A9**.

---

## 5. Remaining production gaps (not this phase)

| Gap | Notes |
|---|---|
| Drawn / OTP ack polish | Canvas + OTP exist on client sessions; further UX polish optional |
| Multi-tenant org policy keys | Single `key: 'default'` policy |
| PRODA / GPS / SCHADS / AI | Explicitly out of scope |
| Org-member RBAC on all client APIs | Team roles stored; not yet enforced on every endpoint |
| Document Cloudinary delete on remove | Delete clears DB; asset orphan cleanup via admin Cloudinary tools |
| Engagement metric writers | Counters exist; many still need event hooks (login/jobs) |
| Playwright smoke | Manual matrix remains source of truth |

---

## 6. Phase 2 shipped (this round)

| Surface | Paths | Backend |
|---|---|---|
| Messages | `/client/workforce/messages` | `GET/POST /api/v1/client/messages/conversations*` |
| Documents | `/client/documents*` | Existing `/client/documents` + Cloudinary upload |
| Org Team | `/client/team/*` | Members + invitations + permissions matrix |
| Analytics | `/client/analytics/*` | Existing engagement / activity / audit GETs |
| Care permissions | Admin account + approve UI | `User.permissions` + force-approve dialog |

---

## 7. Further enhancements

See [`enhancement-backlog.md`](./enhancement-backlog.md) for shipped vs next (Playwright smoke, MUI→Paubha Care Plan/Billing, org switcher UI, worker picker on messages, etc.).
