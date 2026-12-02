# Rostering API

Base: `/api/v1` — gated by `ROSTERING_ENABLED` (admin/worker/client roster routes).

## Admin

- `GET/POST /admin/roster/shifts`
- `GET/PATCH /admin/roster/shifts/:id`
- `POST /admin/roster/shifts/:id/match`
- `POST /admin/roster/shifts/:id/offers`
- `GET /admin/roster/approvals`
- `POST /admin/roster/assignments/:id/approve|reject`
- `GET /admin/roster/risk`
- `GET /admin/roster/events/export`
- Support requirements, relationships, do-not-match CRUD

## Worker

- `GET /worker/roster/offers` · `POST /worker/roster/offers/:id/respond`
- `GET /worker/roster` · `POST /worker/roster/shifts/:id/check-in|check-out`
- Leave exceptions · change requests

## Client

- `GET /client/roster` · change requests

## Cron

- `/cron/roster/expire-offers` · `/cron/roster/compliance-recheck` · `/cron/roster/reminders` · `/cron/roster/generate-recurring`
