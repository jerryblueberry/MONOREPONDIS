# Rostering Data Model

Collections under `backend/models/Rostering/`:

- `SupportRequirement` — participant needs / preferences
- `ServiceRelationship` — PRIMARY/SECONDARY/BACKUP/TEMPORARY
- `DoNotMatch` — worker↔participant exclusion (hard gate)
- `LeaveException` — worker unavailability
- `RosterShift` — planned occurrence (`requiredWorkers: 1`)
- `ShiftOffer` — offer + deadline
- `ShiftAssignment` — provisional → confirmed + eligibilitySnapshot
- `RecurringShiftTemplate` — pattern + unique `(templateId, localStart)` occurrences
- `RosterEvent` — append-only audit
- `RosterChangeRequest` — worker/client requests

Timesheet gains optional `rosterShiftId`. Display status maps shift + assignment enums for UI.
