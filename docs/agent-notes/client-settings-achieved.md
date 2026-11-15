# Client settings — achieved (2026-11-07)

Healthcare SaaS client portal settings after profile setup / admin verification flows.

## Product surface

| Page | Route | Capabilities |
|---|---|---|
| General | `/client/settings/general` | Account snapshot, profile status banner (pre-verification), shortcuts to locale / notifications |
| Language & region | `/client/settings/locale` | `locale`, `timezone`, `currency`, `dateFormat` (AU defaults) |
| Notifications | `/client/settings/notifications` | Email event toggles, SMS, in-app, quiet hours |
| Consents & privacy | `/client/settings/consents` | dataSharing, analyticsTracking, marketingEmails |
| Security | `/client/settings/security` | Change password + sign out other devices |

Shell: `ClientSettingsShell` + Paubha/Tailwind tokens (`UX_UI.md`). Sidebar Settings children are wired.

## APIs (`/api/v1/client`)

- `GET /settings/general`
- `GET|PATCH /settings/locale` (fixed merge; accepts nested or flat body)
- `GET|PATCH /settings/consents` (same)
- `GET|PATCH /settings/notifications` (**new** `notificationPreferences` on `ClientProfile`)
- Password: existing `PATCH /api/v1/auth/update-password`

## Logging & admin visibility

- Winston `logger.info` / `logger.error` on settings reads/writes (no password plaintext).
- `changeHistory` on profile for consents / locale / notifications.
- `clientAuditService.logProfileUpdate` with **`subjectUserId`** and `changes.source = 'client_settings'`.
- Password change → `AuditLog` `User` + `source: security`.
- Admin **Account Activity** (`GET /admin/users/:id/activity`) includes ClientProfile settings + password events (filter extended). Labels in `AccountActivityFeed` show `Settings · …` / `Security · …`.

## Design consistency

- Tailwind v4 + Paubha semantic tokens; no new MUI on these pages.
- Responsive: stacked rows on phone, label/control split from `sm`.
- Talent-pool / matching alerts are preference toggles; matching still waits on verified/active profile status (banner on General).

## Client onboarding completeness (one step)

**Required from client:** basic information only (account type + address; org name/ABN if organization).

**Backend:** `calculateCompleteness` now returns **100% when basic info is complete** (was 60% + optional docs/subscription/other). Optional sections stay as `completedSteps` flags only. `GET /client/profile` refreshes stale stored percentages for existing profiles.

**Dashboard:** Setup card hides once `completedSteps.basicInformation` is true — no more “Continue setup” at 80%. Care preferences remain optional action items.

## Fix: “Settings could not be loaded”

**Cause:** Signed-in user had **no `ClientProfile`** yet. `requireActiveProfile` returned `404 NO_PROFILE` on `GET /settings/general`, and the UI showed a generic error.

**Fix:** General settings no longer requires a profile — returns `hasProfile: false` + account from `User`. Locale / notifications / consents show an onboarding CTA when `NO_PROFILE`. Security (password) works without a care profile.

## Follow-ups / features worth adding on General

- Preferred display name / avatar (User-level)
- Preferred contact channel shortcut → Communication
- Session timezone quick-edit without leaving General
- “Download my data” / APP access request entry point
- Connected devices / active sessions list
- Deactivate or pause matching (post-verification)
- Enforce delivery workers against `notificationPreferences` at send time
- Client-facing `/client/analytics/*` pages still sidebar-only
- Wire preferred spoken language (`contactPreferences.preferredLanguage`) into Language page if product wants one language control for care + UI
