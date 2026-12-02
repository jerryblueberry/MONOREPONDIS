# Rostering — Current State Audit

| Area | Classification | Notes |
|------|----------------|-------|
| WorkerProfile talent pool | Already exists | Reuse; eligibilitySummary / matchIndex |
| Availability (weekly) | Partial | Embedded on WorkerProfile; LeaveException added |
| ClientProfile | Already exists | Participant identity |
| SupportRequirement | Missing → Added | New collection |
| ServiceRelationship | Missing → Added | New collection |
| DoNotMatch | Missing → Added | Hard gate |
| RosterShift / Offer / Assignment | Missing → Added | New collections |
| Timesheet | Already exists | Link via `rosterShiftId` |
| Jobs marketplace | Already exists | Do not conflate with offers |
| Notifications + outbox | Already exists | Extend types |
| BullMQ | Missing (by design) | CronLock + outbox |
| RosterEvent | Missing → Added | Append-only |
| Admin calendar UI | Missing → Added | Agenda / week / unfilled |
| Feature flag | Missing → Added | `ROSTERING_ENABLED` |
