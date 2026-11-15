# Admin ops — gaps closed & remaining (2026-11-07)

Aligned with client one-step onboarding, care-record compliance, and settings parity.

## Shipped in this pass

| Area | Change |
|---|---|
| Sidebar | Removed 404 stubs (roles, add-client, platform settings). Added Workers, Awaiting verification, Progress note reviews, Care records group. Settings → General + Security only. |
| Client detail | Consents & privacy + client settings (locale / notifications / contact). Rejection reason dialog required for `rejected`. Links to account activity. |
| Backend | `PATCH /admin/client/:id` requires `rejectionReason` when status is `rejected`. KPI `submittedClients`. |
| Dashboard | Awaiting verification metric + shortcuts to clients/care logs. |
| Admin settings | `/admin/settings/general` (ops queues) and `/admin/settings/security` (password). |

## Still open (prioritized)

### P0 / compliance
- Admin notification when a client profile is submitted
- APP-13 correction-request admin list API + UI
- Document verify controls on client detail (if docs collected)

### P1 / interrelated portals
- Worker settings parity (locale, notification prefs, password) mirroring `/client/settings/*`
- Enforce `notificationPreferences` at notification send time
- Dedicated `/admin/progress-notes` route (vs scroll target on timesheets)
- Bulk client status UI (API already exists)

### P2
- Roles & permissions pages, Add Client wizard, email/SMS/API platform settings
- Client analytics pages (sidebar items exist; routes/API partial)
- Retention / legal-hold UI

## Interrelated map

```
Client settings (locale, notify, consents, password)
    ↓ AuditLog subjectUserId
Admin user activity + client detail consents panel
    ↓ verify / reject (+ reason)
Care records (timesheets, progress notes)
    ↓ AuditService
Admin care-record logs
```

Worker settings are the missing third leg for the same pattern.
