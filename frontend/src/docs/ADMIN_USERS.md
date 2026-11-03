# All users

Route: `/admin/users`

Wrapped in `AdminRoute`. Signed-out visitors go to `/login`. Signed-in users who are not admins go to `/dashboard`.

The page uses the existing `WorkerNavbar` and `AdminSidebar`. The account list uses the Paubha `Table` and `Badge` components with Tailwind semantic tokens. Sidebar item **All Users** points here.

## Query string

The page keeps filters in the URL and sends the same names to `GET /api/v1/admin/users`:

`search`, `role`, `authProvider`, `isVerified`, `active`, `accountLocked`, `sort`, `page`, `limit`

Search waits 300ms before writing the URL. Changing any other filter returns to page 1.

Role and sign-in options come from `filters` on the response, which follows the user model enums and includes counts.
