# Enhancement backlog (post Phase 2)

## Shipped (this round)

| Item | Notes |
|---|---|
| Playwright sidebar smoke | `frontend/e2e/sidebar-smoke.spec.ts` + `npm run test:e2e` (needs env credentials + running app) |
| Care Plan / Billing → Paubha | Care Plan, Billing preferences, Invoices rewritten off MUI |
| Org switcher UI | Client sidebar “Acting as” → `actingOrgProfileId` + memberships API |
| Worker picker on messages | Talent-pool select when creating a conversation (`workerUserId`) |
| jobsActive decrement | `POST /jobs/:id/cancel` + `POST /jobs/:id/fill` |
| Notification preference enforcement | `createNotification` gates clients via prefs + quiet hours |

## Explicitly out of scope

- **Multi-tenant org IDs on care records** — deferred (not pursued for now)

## Still open (optional later)

1. Richer org switcher (show permissions, clear toast on switch)
2. `jobsActive` sync job for historical drift
3. Care Plan / Billing visual polish pass against UX_UI.md
4. Playwright auth helpers tuned to exact login markup if selectors drift
5. Multi-tenant care-record tenancy (when product requires it)

## Playwright how-to

Accounts are wired in `frontend/e2e/fixtures/accounts.ts` and documented in
[`e2e-test-accounts.md`](./e2e-test-accounts.md). No need to pass emails each run.

```bash
# terminals: backend + frontend already running on :8000 / :5173
cd frontend
npm run test:e2e
```
