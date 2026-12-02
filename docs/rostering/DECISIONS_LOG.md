# Rostering Decisions Log

**Date locked:** 2026-11-17  
**Status:** Immutable for MVP

| Decision | Locked MVP value |
|----------|------------------|
| Relationship management | Central Admin / Operations |
| Final assignment | Admin approves (acceptance never confirms) |
| Offer workflow | Worker accepts → Admin approves → CONFIRMED |
| Multi-tenancy | Not required (no `organisationId`) |
| Queue / jobs | CronLock + Mongo `NotificationDelivery` outbox (no BullMQ) |
| Timezone | Per-shift IANA; default `Australia/Sydney` |
| Double-up / `requiredWorkers` | `1` only; unique partial index one CONFIRMED assignment per shift |
| Hard-gate override | Absolute for mandatory NDIS screening / clearances |
| Default offer deadline | 24h from offer, capped at `shiftStart − 2h` |
| All offers expire | Shift → OPEN; notify Admin; no auto-cascade |
| Participant sees worker before confirm | No |
| Compliance lapses after CONFIRMED | → `NEEDS_REVIEW`; check-in blocked |
| Cancel CONFIRMED | Admin + reasonCode; worker/client change-request only |
| Marketplace Jobs | Separate from Shift Offers |

See also: [WORKFLOW.md](./WORKFLOW.md), [DATA_MODEL.md](./DATA_MODEL.md).
