# NDIS platform — implementation roadmap (Phases 1–5)

## Locked decisions

1. Centralized eligibility evaluation  
2. Embedded credentials in Phase 1  
3. Computed client readiness ≠ account status  
4. Hard eligibility then suitability  
5. Aggregate queues first; AdminTask later if needed  

## Phase 1 — Foundation (locked — implement after this planning gate)

| Deliverable | Deps | Risk |
|---|---|---|
| Auth harden cert-type + regenerate-search | None | Low |
| evaluateWorkerEligibility v1-static | WorkerProfile, CertificationType | Dual-run vs matching filters |
| Compliance APIs (summary, doc queue, expiring) | Aggregation on embeds | Index/perf |
| Operational Queues + correction-queue | Existing KPIs/collections | Count drift |
| Worker Compliance Centre UI | New APIs + existing verify endpoints | UX deep-link only |
| Sidebar regroup | Routes stable | No URL breaks |
| E2E smoke | Fixtures | Local browsers |

**Out of scope:** Matching UI, Incidents, PlatformSettings, multi-tenant care records.

## Phase 2 — Talent pool operations

- Dimension cache/display; client readiness computation  
- Worker notification preferences  
- Job applicant shortlist/hire HTTP  
- Enforce shared eligibility on browse/apply after dual-run green  

Deps: Phase 1 service. Risk: changing match filters mid-flight.

## Phase 3 — Marketplace intelligence

- Admin Matching & Assignments  
- Compliance snapshot on fill  
- Unmatched clients / utilization  
- Availability admin views  

Deps: Phase 1–2 eligibility + readiness. Justify Assignment model vs Job embeds.

## Phase 4 — Governance

- PlatformSettings + ComplianceRequirement (service/jurisdiction)  
- Incidents lifecycle; ConsentVersion; retention  
- Platform audit; optional DocumentVerification collection  

Deps: stable Phase 1–2 data. Regulatory: platform ≠ NDIS reporter.

## Phase 5 — Advanced

- Forecasting, quality insights, advanced geo  
- Multi-org if required (care-record multi-tenant still deferred)

## Suggested order

1. Planning docs (this gate)  
2. Phase 1 code + smoke  
3. Phase 2 readiness/eligibility enforce  
4. Phase 3 matching  
5. Phase 4 governance  

## Model justification

| Model | Verdict |
|---|---|
| evaluateWorkerEligibility service | **Phase 1 — build** |
| AdminTask | Defer; aggregate first |
| PlatformSettings | Phase 4 |
| ComplianceRequirement | Phase 4 |
| DocumentVerification | Only if embeds fail scale |
| Assignment | Phase 3 if Job embeds insufficient |
| Incident | Phase 4 |
| ConsentVersion | Phase 4 |
| WorkerNotificationPreference | Phase 2 |
| WorkerAvailability | Reuse availability; new model unlikely |
