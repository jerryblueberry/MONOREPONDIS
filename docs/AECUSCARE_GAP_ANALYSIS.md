# AecusCare — Gap Analysis (Phase 0)

**Date:** 2026-11-17  
**Architecture stance:** Marketplace-plus (single platform marketplace). Multi-tenant provider SaaS is **Future** — out of scope.  
**Source of truth:** codebase audit + [system-overview.md](./system-overview.md). Older notes under `docs/agent-notes/` are reconciled below where they conflict with shipped code.

**Status key**

| Status | Meaning |
|--------|---------|
| **Already** | Working UI + API + persistence |
| **Partial** | Exists but incomplete, unenforced, or cache/UI-only |
| **Missing** | Not in codebase |
| **Future** | Explicitly deferred |

---

## 1. Talent pool & workforce intelligence

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Worker profile (bio, skills, rate, languages) | Already | `backend/models/worker-profile-model.js` |
| Availability (slots, suburb, travel, geo) | Already | Same + `MySchedule.jsx`, admin availability |
| Certifications + verification statuses | Already | `certifications[]`, `otherCertifications[]` |
| `eligibilitySummary` cache | Already | WorkerProfile + `workerComplianceEvaluationService.js` |
| `matchIndex` denorm for browse | Partial | Presence-oriented; eligibility re-checks verified+expiry |
| Onboarding complete / profile completeness | Already | `onboardingComplete`, `profileCompleteness` |
| Explicit lifecycle enum (Registered → Active → Suspended…) | Missing | Proxied via onboarding + verification + `User.accountLocked` |
| Capacity / max hours / utilisation % | Missing | Jobs + timesheets only; no capacity model |
| Talent segmentation (active/pending/unavailable/archived) | Partial | Account active/locked; no talent-pool segments |
| Advanced workforce search (radius, competency filters) | Partial | Matching filters + geo; not a full ops search console |
| Worker accept/decline after shortlist | Missing | Client hire/fill only |

---

## 2. Compliance & worker eligibility

| Capability | Status | Code / notes |
|------------|--------|--------------|
| `evaluateWorkerEligibility` | Already | `backend/services/workerComplianceEvaluationService.js` |
| Compliance requirements catalogue | Already | `compliance-requirement-model.js`, admin UI |
| Certification types catalogue | Already | `certification-type-model.js`, `/certification-types` |
| Cert expiry cron + eligibility refresh | Already | `certificateStatusService.js`, cron routes |
| Admin compliance centre / doc queue / expiring API | Already | `WorkerComplianceCentre.jsx`, `DocumentVerificationQueue.jsx`, admin APIs |
| Enforce eligibility on browse/apply | Already | Toggles in `platform-settings-model.js`; used in matching + `applyToJob` |
| Pass job `serviceType` / jurisdiction into requirements | Partial | Requirements engine supports it; browse/apply do not pass it |
| Screening verification history (ref #, method, verifier, 7yr record) | Partial | Cert verification fields exist; not full screening evidence ledger |
| Unified compliance status enum (NOT_STARTED…SUSPENDED) | Partial | Per-cert statuses + eligible boolean; not one worker compliance record |
| Hard remove from match when mandatory clearance expired | Partial | Eligibility decision can fail; product cadence 90/60/30/7 not fully productized |
| Dedicated expiring-credentials admin page | Missing | API + queue deep-links only |

---

## 3. Recruitment & onboarding

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Worker register / email verify / onboarding wizard | Already | `/register`, `/onboarding` (profile → availability → refs → certs → health) |
| Digital reference questionnaire | Already | `worker-reference-*`, admin reference UI, public `/reference-check/:token` |
| Job apply → applicants → shortlist / reject / hire | Already | `job-model.js`, `job-routes.js`, client workforce UI |
| Compliance snapshot on hire | Already | `complianceSnapshotService.js` |
| ATS stages (interview, scorecards, offer, induction) | Missing | Onboarding ≠ recruitment ATS |
| Rejection reasons / reapplication rules | Missing | |
| Agreement / induction as gate to pool | Missing | |
| Third-party background-check provider | Missing | Stub fields only |

---

## 4. Skills, competencies & training

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Free-text `skillTags` / languages | Already | WorkerProfile |
| Training as CertificationType category | Partial | Catalog flag only |
| Skills catalogue (personal care, PBS, medication…) | Missing | |
| Competency levels (self-declared / trained / verified / assessed) | Missing | `skillsVerified` boolean only |
| Training LMS (courses, quizzes, refreshers) | Missing | |
| Admin skills matrix UI | Missing | |

---

## 5. Rostering, scheduling & utilisation

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Worker + client availability | Already | Profiles + admin availability view |
| Job schedule slots + matching | Already | `job-model.js`, matching controllers |
| Timesheets as worked time | Already | TimeSheet model + worker/admin/client UIs |
| Shift entity (create/assign/accept/cancel/replace) | Missing | Shift ≈ timesheet in practice |
| Scheduling rules (overlap, rest, travel time) | Missing | Soft availability warnings only |
| Utilisation analytics (available vs assigned vs worked) | Partial | Admin utilization / unmatched views; not full roster KPIs |
| SCHADS / award rules engine | Missing | **Future** / Phase 3+ |

---

## 6. Safeguarding & quality

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Internal incident register | Already | `incident-model.js`, `AdminIncidents.jsx`; platform “not NDIS reporter” |
| Reportable vs internal classification + Commission workflow | Missing | Design only in compliance framework |
| Complaints management | Missing | |
| Risk register | Missing | |
| CAPA / continuous improvement | Missing | |
| Care-note “incident report” template | Already | Documentation aid in progress notes — not the register |

---

## 7. HR & employment

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Work history, certs, references | Already | WorkerProfile + references |
| Employee vs contractor classification | Missing | |
| Agreements / e-sign / leave / supervision / disciplinary | Missing | |
| Offboarding / reactivation workflow | Partial | Account lock; no structured offboarding |

---

## 8. Privacy, security & information governance

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Portal role gates (admin/worker/client) | Already | Route guards + auth middleware |
| Care-record access matrix | Already | `backend/utils/careRecordAccess.js` |
| Org team members + permission matrix UI | Partial | Stored on client profile; **API enforce mainly on documents + team routes** |
| Entity audit logs (timesheet/note/platform) | Already | `AuditLog`, `platform-audit-log`, care-record audit UI |
| Sensitive **access** / export audit writers | Partial | Schema allows; writers weak |
| Consent versions + client consents UI | Already | Admin + client settings |
| Retention settings | Partial | Platform settings days; no automated purge job found |
| Multi-tenant / `organisationId` isolation | Future | Explicitly deferred |

---

## 9. Participant & provider operations

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Care preferences + availability matrix | Already | Client Preferences UI + schema |
| Workforce requests / messages / sessions | Already | Client workforce routes |
| Session ack + care progress UX | Already | `ClientSessions.jsx` |
| Care plan summary | Partial | API/UI exist; field not fully on mongoose schema |
| Versioned service agreements | Missing | |
| Support plan (ops brief for workers) distinct from agreement | Missing | |
| Goal tracking module | Missing | |
| Continuity / replacement worker workflows | Missing | |
| Billing preferences + invoice list/download | Partial | No payment rails / PRODA |

---

## 10. Intelligence, integrations & analytics

| Capability | Status | Code / notes |
|------------|--------|--------------|
| Match score + readiness signals | Already | Matching + eligibility/readiness caches |
| Explainable match breakdown UX | Partial | Scores shown; limited “why” |
| OCR demos / document OCR routes | Already | `demo-ocr`, Mindee demo, document OCR — not production AI product |
| AI note/incident assist | Missing | |
| Marketplace insights (admin) | Already | Cached overview |
| Client analytics | Partial | Routes exist; engagement writers incomplete |
| PRODA / government claims | Future | |
| Multi-tenant SaaS | Future | |

---

## Consolidated gap register (priorities)

| Domain | Current | Priority |
|--------|---------|----------|
| Worker talent pool depth | Partial | P1 |
| Worker lifecycle | Missing / Partial | P1 |
| Compliance / eligibility engine | Partial | **P0** |
| Credential / screening evidence ledger | Partial | **P0** |
| Skills & competencies | Partial | P1 |
| Training management | Missing | P1 |
| Recruitment ATS | Partial (apply/hire only) | P2 |
| Rostering / shifts | Missing | P1 |
| SCHADS / payroll rules | Missing | P2 |
| Incident (statutory workflow) | Partial (internal only) | **P0** |
| Complaints | Missing | **P0** |
| Risk / CAPA | Missing | **P0** / P1 |
| Privacy / access audit | Partial | **P0** |
| Platform role RBAC hardening | Partial | **P0** |
| Org team API permissions | Partial | P1 (single marketplace) |
| Multi-tenant isolation | Future | — |
| HR / employment | Partial | P2 |
| Service agreements / support plans | Missing / Partial | P1 |
| Participant goals | Missing | P2 |
| Billing / payments | Partial | P2 |
| PRODA | Future | P3 |
| Analytics completeness | Partial | P2 |
| AI-assisted workflows | OCR demos only | P3 |
| Mobile polish | Partial | P2 |

**Priority definitions:** P0 = safety/security/compliance foundations · P1 = essential ops · P2 = business expansion · P3 = later intelligence/integrations.  
These are **product** priorities, not a formal NDIS audit.

---

## Reconcile with older roadmaps

| Older claim | Code truth (2026-11) |
|-------------|----------------------|
| Admin matching UI “Missing” (`ndis-platform-product-architecture.md`) | **Already** — Ops Console matching, utilization, availability, insights |
| Ops Phases 1–5 | **Done** — see `ops-tomorrow-flow-guide.md` |
| Care records multi-tenant | Still deferred (**Future**) — aligns with marketplace-plus lock |
| Worker notification prefs “Missing” | **Already** / Partial — worker alert preferences exist |

---

## Related Phase 0 docs

- [AECUSCARE_COMPLIANCE_FRAMEWORK.md](./AECUSCARE_COMPLIANCE_FRAMEWORK.md)
- [AECUSCARE_WORKFORCE_ARCHITECTURE.md](./AECUSCARE_WORKFORCE_ARCHITECTURE.md)
- [AECUSCARE_PHASED_ROADMAP.md](./AECUSCARE_PHASED_ROADMAP.md)
