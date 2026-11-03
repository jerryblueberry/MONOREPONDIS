# Admin user directory

`GET /api/v1/admin/users`

Protected by `authMiddleware.protect` on the admin router, then `restrictTo('admin')`.

The handler uses an aggregation so deactivated accounts stay visible. A normal `User.find()` hides them through the `pre(/^find/)` hook.

## Query

| Param | Values | Default |
|---|---|---|
| `page` | integer, minimum 1 | `1` |
| `limit` | integer, 1–100 | `10` |
| `search` | name, email, or phone, max 100 characters | none |
| `role` | `worker`, `client`, `employer`, `admin` | all |
| `isVerified` | `true` or `false` | all |
| `active` | `true` (not deactivated) or `false` | all |
| `accountLocked` | `true` or `false` | all |
| `authProvider` | `local` or `google` | all |
| `sort` | `newest`, `oldest`, `name`, `email`, `lastActive` | `newest` |

An unknown value for `role`, `authProvider`, `sort`, or a boolean filter returns 400. Other unknown query keys are ignored and never become Mongo filters.

`filters.roles` and `filters.authProviders` are the account types stored on the user model, each with a count for the current search and the other active filters.

## Response

```json
{
  "status": "success",
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPrevPage": false,
    "sort": "newest",
    "search": ""
  },
  "filters": {
    "roles": [{ "value": "worker", "label": "Worker", "count": 0 }],
    "authProviders": [{ "value": "local", "label": "Email", "count": 0 }]
  }
}
```

Rows never include passwords, tokens, or OTP fields.

## One account

`GET /api/v1/admin/users/:id`

`PATCH /api/v1/admin/users/:id`

Both use the same admin protection. The read uses an aggregation, so a deactivated account can still be opened.

The patch accepts only `active`, `accountLocked`, and `isVerified`, each a boolean. Role, email, phone, and password stay on their existing flows. An admin cannot deactivate or lock their own account. Unlocking clears `lockUntil`.

The detail adds `updatedAt`, `termsAccepted`, `openSessions` (a count of unexpired sessions, never the tokens), and `related`. Those related records are the fields an admin reads on this page. They do not include documents, health notes, or reference tokens.

- `workerProfile`: hourly rate, residency, suburb, travel distance, skills, languages, verification, and profile completeness
- `clientProfile`: status, account type, organisation, NDIS number, suburb, and state
- `timesheets.total` plus up to five recent rows (`clockIn`, client name, work type, status, hours)
- `references.total` plus up to five recent rows (name, company, relationship, status)
