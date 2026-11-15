# AU / NDIS care-record compliance map

**Product posture:** Talent-pool marketplace with **claim-ready evidence** (not full PRODA/invoice claiming yet).

**Code source of truth:** [`backend/utils/careRecordAccess.js`](../../backend/utils/careRecordAccess.js), [`backend/services/timesheetComplianceService.js`](../../backend/services/timesheetComplianceService.js), [`backend/services/progressNoteService.js`](../../backend/services/progressNoteService.js)

---

## Obligations → fields

| Obligation | Source | Implementation |
|---|---|---|
| Participant name | NDIS record-keeping mins | `clientName` denormalized + `clientId` → User |
| Participant NDIS number | NDIS mins | `ndisNumber` snapshot from ClientProfile |
| Date / hours / support type | NDIS mins | `clockIn`/`clockOut`/`totalHours`, `workType`, `supportCategory` |
| Support item code | Catalogue / claiming | `supportItemCode` scaffolded (optional) |
| Support log signature | NDIS support logs | `participantAcknowledgement` (required before admin approve) |
| Case notes → activities / goals | NDIS case notes | ProgressNote content + `structuredData.goals` / incidents |
| Contemporaneous recording | Practice Standards “timely” | `isLateEntry` + required `lateReason` if >24h after clock-out |
| Identifiable author | Practice Standards | `workerId`, `createdBy`, audit `createdBy` |
| Lock / no silent rewrite | Global care practice + APP accuracy | Submit locks note; corrections via addenda / client correction request |
| Consent to collect/use | Practice Standards + APP | `resolveClientSubject({ requireConsent: true })` uses `ClientProfile.consents.dataSharing` |
| Participant access | Practice Standards / APP 12 | Client portal `/client/workforce/sessions` + evidence export |
| Correction without rewrite | APP 13 | `POST /progress-note/:id/correction-request` → open request; staff addendum |
| Confidentiality | Practice Standards / APP | `confidentialityLevel`; clients see public/internal unless `sharedWith` |
| Retention | NDIS incident/complaint norms + health-record practice | Soft-archive; **≥7 years** working rule — see [`care-record-retention.md`](./care-record-retention.md) |
| Audit trail | Governance / payment assurance | Fail-closed `AuditService` for notes + timesheet create/submit/approve/reject/ack/export |

---

## Role matrix (unchanged principle)

| | Worker | Client | Admin |
|---|---|---|---|
| Timesheet | Author own | Read submitted+ for `clientId` | List all; approve/reject |
| Progress note | Author own | Read submitted+ care-visible | Review approve/return; mutate |
| Acknowledgment | May capture on behalf | Signs own session | May capture |
| Evidence export | Own clients | Own pack | Any `clientId` |

---

## Official references

- [NDIS record keeping requirements](https://www.ndis.gov.au/providers/working-provider/reporting-and-recording-keeping/what-are-record-keeping-requirements)
- [NDIS Practice Standards — Information management](https://www.ndiscommission.gov.au/rules-and-standards/ndis-practice-standards/core-module-provider-governance-and-operational)
- [OAIC Guide to health privacy / APP 13](https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/health-service-providers/guide-to-health-privacy/chapter-5-correcting-health-information)
- NDIS Code of Conduct — privacy element (provider guidance)

---

## Explicitly deferred

- ABN invoices / PRODA claim submission  
- Organisation multi-tenant `organizationId` enforcement  
- Automatic destruction jobs (legal hold first)  
- Full restrictive-practice clinical module  
