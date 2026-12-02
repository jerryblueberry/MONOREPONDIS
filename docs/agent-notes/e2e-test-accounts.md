# E2E test accounts (sidebar smoke)

Single source of truth for local Playwright role smoke. Agents should run tests with these accounts without asking again unless credentials change.

## Accounts (shared password)

| Role | Email | Password | Login path | Home |
|---|---|---|---|---|
| Admin | `sajan2121089@iimscollege.edu.np` | `<E2E_PASSWORD>` | `/login` (worker portal; admin role redirects) | `/admin-dashboard` |
| Client | `calunnougreze-9010@yopmail.com` | `<E2E_PASSWORD>` | `/client/login` | `/client-dashboard` |
| Worker | `frodorabaque-6588@yopmail.com` | `<E2E_PASSWORD>` | `/login` | `/overview` |

## Where credentials live

1. **Defaults (always available):** `frontend/e2e/fixtures/accounts.ts`
2. **Optional local override (gitignored):** `frontend/.env.e2e` — copy from `frontend/.env.e2e.example`
3. **Process env:** `E2E_ADMIN_EMAIL`, `E2E_CLIENT_EMAIL`, `E2E_WORKER_EMAIL`, `E2E_*_PASSWORD`, `E2E_PASSWORD`, `E2E_BASE_URL`

## Run

Prereqs: backend + frontend already running (`http://localhost:5173`).

```bash
cd frontend
# first time / after Playwright upgrades (downloads Chromium + headless shell):
npm run test:e2e:install
npm run test:e2e
# or interactive:
npm run test:e2e:ui
```

If you see `Executable doesn't exist ... chromium_headless_shell`, run `npm run test:e2e:install` once in your own terminal (not only inside Cursor’s agent sandbox).

Specs:
- `frontend/e2e/sidebar-smoke.spec.ts` — role sidebar routes (includes Phase 1 admin ops URLs)
- `frontend/e2e/phase1-ops-console.spec.ts` — Operational Queues + Worker Compliance Centre + Document Verification

Auth helper: `frontend/e2e/helpers/auth.ts` → `loginAs(page, 'admin' | 'client' | 'worker')`

## Notes for agents

- Do not skip roles when using these fixtures; they are the project’s known good local users.
- Prefer `loginAs(page, role)` over ad-hoc credentials in new specs.
- Multi-tenant care-record org IDs remain out of scope for E2E until product asks for them.
