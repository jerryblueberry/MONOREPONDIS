# All users

Route: `/admin/users`

Wrapped in `AdminRoute`. Signed-out visitors go to `/login`. Signed-in users who are not admins go to `/dashboard`.

The page uses the existing `WorkerNavbar` and `AdminSidebar`. The account list uses the Paubha `Table` and `Badge` components with Tailwind semantic tokens. Sidebar item **All Users** points here.

## Query string

The page keeps filters in the URL and sends the same names to `GET /api/v1/admin/users`:

`search`, `role`, `authProvider`, `isVerified`, `active`, `accountLocked`, `sort`, `page`, `limit`

Search waits 300ms before writing the URL. Changing any other filter returns to page 1.

Role and sign-in options come from `filters` on the response, which follows the user model enums and includes counts.

## Account activity vs care-record logs

| Surface | Route / API | Shows |
|---|---|---|
| User Activity feed | Account tab on `/admin/users/:id` → `GET /api/v1/admin/users/:id/activity` | Onboarding, worker profile edits, **client settings** (locale, consents, notifications), **password changes**, admin account flags. Filter includes `subjectUserId`, `User` entity, and `createdBy` for `WorkerProfile` / `ClientProfile`. |
| Care record logs | `/admin/care-record-logs` → `GET /api/v1/admin/care-records/audit-logs` | Timesheet + ProgressNote compliance events only (no clinical note bodies). |

Client settings writes also store field-level `changeHistory` on `ClientProfile` for the client analytics APIs.
