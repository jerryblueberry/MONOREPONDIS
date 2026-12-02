# NDIS Ops Console — Phase 1 baseline

Phase 1 scope is **locked**. See also product architecture + implementation roadmap.

## Locked Phase 1 deliverables

1. Worker Compliance Centre (`/admin/compliance/workers`)  
2. Document verification queue (`/admin/compliance/documents`)  
3. Unified Operational Queues (`/admin/queues`)  
4. `evaluateWorkerEligibility` (v1-static; optional serviceType reserved)  
5. Correction-request admin queue API  
6. Auth hardening + expanded permission keys  
7. Sidebar regroup (Care Records URLs unchanged)

## Dimensions (do not collapse)

account · onboarding · compliance · availability · matching eligibility

## Super Admin IA (Phase 1 regroup)

| Domain | Phase | Reuse |
|---|---|---|
| Dashboard | Already | KPIs + links to queues |
| Clients / Workers / Users | Already | People group |
| Matching / Availability | Phase 3 | Omit stubs in P1 |
| Compliance Centre | **P1** | New landing + workers summary |
| Document Verification | **P1** | New queue → WorkerDetails verify |
| Care Records | Already | Existing routes under Compliance |
| Incidents | Phase 4 | Policy SLA only today |
| Operational Queues | **P1** | Aggregate existing counts |
| Notifications admin UI | Phase 2+ | APIs exist |
| Analytics | Partial dashboard | Standalone later |
| Settings | Thin | Security; General → queues link |
| Admin Users & Permissions | Partial | Expand keys P1 |
| Audit | Care logs P1 | Platform-wide P4 |

## Reuse map

- Cert approve/reject: `PUT /admin/workers/:id/certifications/:certId/status`  
- Other certs: onboarding admin list/verify  
- Clients submitted: `GET /admin/clients?status=submitted`  
- Note review: `GET /progress-note/review-queue`  
- Care dashboard: `GET /care-record/dashboard`  
- Expiry: certificateStatusService / cron expiring  

## Eligibility contract (v1)

```
evaluateWorkerEligibility({ workerProfileId, serviceType?, jurisdiction?, requireNdisScreening? })
→ { eligible, blockers[], warnings[], dimensions, evaluatedAt, policyVersion: 'v1-static' }
```

Blockers: locked account, expired/rejected mandatory certs, missing NDIS when required.  
Warnings: expiring ≤30d, incomplete profile, overall not Fully Verified, unverified screening present in matchIndex.

## Non-goals

Matching UI, Incidents module, PlatformSettings, multi-tenant care records, AI matching.
