# NDIS platform — product architecture

Source of truth: monorepo codebase as of Phase 1 ops-console planning gate.  
Tags: **Already** | **Partial** | **Missing** | **Future**

## Domains

| Domain | Responsibility | Status |
|---|---|---|
| Client platform | Profiles, support needs, prefs, consent, jobs, messages, care sessions | **Already** (rich); readiness ≠ account status **Missing** as computed model |
| Worker platform | Profiles, skills, credentials, availability, talent pool | **Already** (rich); eligibility dimensions **Partial** |
| Matching & assignment | Browse + job match + fill/cancel | **Partial**; admin matching UI **Missing**; Assignment snapshot **Missing** |
| Service operations | Timesheets, progress notes, notifications, corrections | **Already** (strong care records) |
| Governance | Compliance centre, queues, permissions, audit, settings | Care audit **Already**; ops console **Partial** → Phase 1; PlatformSettings **Future** |

## Target conceptual architecture

```
Client platform ──┐
                  ├──► Eligibility ──► Suitability ──► Assignment ──► Care records
Worker platform ──┘         ▲                              │
                            │                              ▼
                     Compliance / policy              Notifications / quality
                            ▲
                     Audit / privacy / permissions
```

Hard rule: suitability score never overrides failed eligibility.

## Module relationships (today)

- `User` (account) → `WorkerProfile` | `ClientProfile`
- Certs embedded on `WorkerProfile`; types in `CertificationType`
- `Job` + embedded `applicants` + `selectedWorker` (no separate Assignment)
- Care: `TimeSheet` ↔ `ProgressNote`; policy in `CareRecordPolicy`
- Matching: `matchIndex` on worker + `client-worker-matching` + job `findMatchingWorkers`
- OCR: assistive only (`document-ocr`); verification stays admin
- Notifications: `Notification` + client `notificationPreferences` (enforced on create for clients)

## Lifecycles (target; do not collapse fields)

### Worker

`Registered → Profile incomplete → Documents pending → Under verification → Approved → Available in pool → Restricted/Suspended`

Independent dimensions: account · onboarding · compliance · availability · matching eligibility.

### Client

`Registered → Profile incomplete → Consent/requirements pending → Ready for matching → Active → Inactive/Archived`

Independent of `User.active` / email verify. Today `ClientProfile.status` covers admin verify workflow (**Partial** readiness).

## Cross-cutting governance

| Concern | Today | Target |
|---|---|---|
| Permissions | `role===admin` + `timesheet:forceApprove` | Expand keys Phase 1; roles Phase 4 |
| Audit | Care-record logs + client changeHistory + user activity | Platform-wide feed Phase 4 |
| Consent | Client `consentVersion` string | `ConsentVersion` registry Phase 4 |
| Retention | Soft delete clients | Legal-hold / retention Phase 4 |
| Regulatory reporting | Not claimed by platform | Incidents module must not imply statutory compliance |

## What to reuse first

WorkerProfile, CertificationType, ClientProfile, Job, CareRecordPolicy, AuditLog, NotificationService, matchIndex, certificateStatusService, OCR pipeline, admin worker/client certify/verify endpoints.

## Critical gaps

1. No single eligibility evaluation shared by browse / job / apply  
2. Screening flags ignore verified+expiry  
3. No cross-worker document queue / ops queues hub  
4. No correction-request admin list  
5. Cert-type CRUD unauthenticated  
6. Worker-level compliance ≠ service-specific eligibility (**Future** Phase 4)

## Next development task

Execute **locked Phase 1**: Worker Compliance Centre + Operational Queues + `evaluateWorkerEligibility` + auth hardening (see `ndis-ops-console-architecture.md`).
