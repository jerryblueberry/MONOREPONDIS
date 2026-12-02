# Rostering Workflow

## Offer → Approve

1. Admin creates shift (`OPEN`)
2. Admin offers worker(s) (`OFFERED`)
3. Worker accepts → assignment `PENDING_ADMIN_APPROVAL` (not confirmed)
4. Admin approves → re-run hard gates → `eligibilitySnapshot` → `CONFIRMED`
5. Admin rejects → assignment `REJECTED_BY_ADMIN`; shift may return `OPEN`

## Exception paths

- Decline / expire / withdraw → offer terminal; if no pending offers → `OPEN`
- Edit time/location → withdraw open offers; invalidate pending/confirmed assignment
- Compliance lapse → `NEEDS_REVIEW`; check-in blocked
- Cancel → reasonCode required; lateCancel if &lt;24h; billableCancel data-only

Transition table implemented in `backend/services/rostering/rosterStateMachine.js`.
