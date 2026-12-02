# AecusCare — Compliance Framework (Phase 0)

**Date:** 2026-11-17  
**Stance:** Marketplace-plus (single platform). Supports provider/ops compliance **evidence**; does not replace the registered provider’s legal duties.  
**Related:** [AECUSCARE_GAP_ANALYSIS.md](./AECUSCARE_GAP_ANALYSIS.md), [AECUSCARE_PHASED_ROADMAP.md](./AECUSCARE_PHASED_ROADMAP.md)

---

## 1. Disclaimer (lock this wording)

AecusCare can **store, validate, remind, gate, and audit** compliance evidence. The **registered NDIS provider** (or responsible entity using the platform) remains accountable for meeting applicable obligations under registration groups, worker roles, support types, and state/territory law.

The platform **must not claim**:

- That an internal incident record has been submitted to the NDIS Commission unless a real submission integration exists and completed.
- That PRODA claims were lodged because care evidence exists.
- That onboarding-complete workers are automatically eligible for every support type.

**Authoritative references (external — verify current versions when implementing):**

- NDIS Practice Standards  
- NDIS Worker Screening — Registered Providers  
- NDIS Reportable Incidents guidance  
- Provider Governance and Risk Management  
- Australian Privacy Principles (OAIC)  
- Fair Work — SCHADS pay and allowances (rostering/payroll phases)

---

## 2. Design principles

1. **Configurable requirements engine** — not every worker uploads every document. Requirements depend on role, support type, jurisdiction, and residency.
2. **Onboarding ≠ eligibility** — six separate conditions (see workforce architecture).
3. **Hard gates before soft scores** — expired/suspended mandatory clearances block match/apply for assignments that require them.
4. **Evidence + history, not screenshots alone** — screening verification ledger with audit trail; retention intent aligned to long-lived provider recordkeeping (e.g. seven-year screening records where applicable).
5. **Internal vs statutory** — especially for incidents: always distinguish internal capture from reportable-incident obligations.
6. **Product reminder intervals ≠ statutory deadlines** — 90/60/30/7-day expiry nudges are UX policy unless mapped to a legal source.

---

## 3. What exists today (foundation)

| Building block | Location |
|----------------|----------|
| Eligibility evaluation + cache | `backend/services/workerComplianceEvaluationService.js`, `WorkerProfile.eligibilitySummary` |
| Compliance requirements catalogue | `backend/models/Platform/compliance-requirement-model.js`, admin Compliance Requirements UI |
| Certification types | `backend/models/certification-type-model.js` |
| Cert status cron | `backend/services/certificateStatusService.js` |
| Browse/apply eligibility toggles | `platform-settings-model.js` + matching / `applyToJob` |
| Hire compliance snapshot | `backend/services/complianceSnapshotService.js` |
| Care-record access + ack + corrections | `careRecordAccess.js`, timesheet acknowledge, progress-note correction queue |
| Internal incidents | `incident-model.js` + `incidents.platformIsNotNdisReporter` |
| Consents / platform settings / retention days | Consent versions, Platform Settings |
| Entity audit logs | ProgressNote/Timesheet AuditLog + platform audit |

**Known gap:** requirements that need `serviceType` / jurisdiction are not consistently passed on browse/apply — Phase 1 must wire job context into evaluation.

---

## 4. Target: worker compliance matrix

Each worker maintains a **compliance record** (logical aggregate; may start as computed view over certs + requirements + ledger entries).

| Requirement area | Proposed functionality |
|------------------|------------------------|
| Identity | Verification status |
| Right to work | Evidence + review/expiry |
| NDIS Worker Screening | Clearance status + expiry |
| WWCC | State-specific |
| First Aid / CPR | Certificate + expiry |
| Qualifications | Verification |
| References | Completed + verified |
| Mandatory training | Completion + refresher dates |
| Code of Conduct | Acknowledgement + policy version |
| Insurance | Where applicable |
| Employment documents | Agreements / declarations (later HR phase) |

Applicability is driven by the **requirements engine**, not a fixed upload list.

---

## 5. Compliance status engine (target statuses)

Recommended worker-level (or requirement-level) statuses:

| Status | Meaning |
|--------|---------|
| `NOT_STARTED` | No evidence |
| `PENDING_DOCUMENTS` | Waiting on worker upload |
| `PENDING_VERIFICATION` | Uploaded; awaiting admin |
| `COMPLIANT` | Valid evidence for applicable set |
| `EXPIRING_SOON` | Within product window (e.g. ≤90 days) |
| `NON_COMPLIANT` | Failed, expired, or rejected mandatory item |
| `SUSPENDED` | Manual or automatic restriction |
| `EXEMPT_WITH_APPROVAL` | Documented exception with approver + reason |

**Eligibility calculation inputs:**

1. Worker role / engagement type (when modeled)  
2. Applicable support / service type  
3. State/territory  
4. Required checks from catalogue  
5. Document validity (dates, verification status)  
6. Verification evidence quality  
7. Training completion (when training module exists)  
8. Restrictions / suspension  

**Critical rule:** A worker with an **expired or suspended mandatory clearance** must **not** be matched or hired into an assignment that requires that clearance. Soft match scores must not override this.

---

## 6. Screening verification history (target evidence ledger)

Do not treat “certificate file uploaded” as sufficient alone. Record:

- Screening / clearance reference (where appropriate)  
- Issuing jurisdiction  
- Verification date  
- Verification method (manual admin, provider portal check, etc.)  
- Outcome  
- Verifying administrator  
- Expiry date  
- Subsequent status changes  
- Evidence file link  
- Audit history  

Support **long retention** of these records (product default: configurable; design for seven-year provider recordkeeping expectations). Soft-archive preferred over hard delete for compliance evidence.

---

## 7. Automatic compliance monitoring (product cadence)

Suggested **product** intervals (not claimed statutory periods):

| Trigger | Action |
|---------|--------|
| 90 / 60 / 30 days before expiry | Worker + admin notifications |
| 7 days | Urgent reminder + ops queue visibility |
| Expiry day | Re-evaluate eligibility; set NON_COMPLIANT / EXPIRING handled |
| Post-expiry | Remove from eligible-worker searches for gated requirements; escalate admin |

Build on existing cert cron + notification systems; extend to requirement-level and match-gate refresh.

---

## 8. Care-record compliance (already strong — keep gates)

Lock behaviour already in product:

| Control | Behaviour |
|---------|-----------|
| Progress note lock | Submitted notes immutable; addenda append-only |
| Participant acknowledgement | Signature/OTP-style evidence on timesheet |
| Correction requests | Do not silently rewrite locked content |
| Admin approve | Note + ack gates; optional force-approve with audit |
| Access | Role matrix via `careRecordAccess.js` |

Phase 0–1: strengthen **access/export audit** writers; keep claim-ready evidence posture without PRODA.

---

## 9. Incidents — internal today → statutory-aware design

**Today:** Internal ops register with explicit non-statutory acknowledgement.

**Target workflow (Phase 2):**

1. Reported → 2. Immediate safety → 3. Wellbeing → 4. Classify → 5. Assign → 6. Investigate → 7. Evidence → 8. Corrective actions → 9. **Assess external reporting** → 10. Close → 11. Lessons → 12. Follow-up  

**Must distinguish:**

- Internal incident (always recordable in AecusCare)  
- Potentially **reportable** incident (provider obligation; timing rules e.g. 24-hour / five-business-day patterns per Commission guidance — verify at build time)  
- Unauthorised restrictive practice timing variants  

**Platform rule:** UI may guide “likely reportable” and track provider attestation of submission. Until a Commission portal integration exists, status is **“provider confirmed submitted externally”**, never “AecusCare submitted to Commission.”

---

## 10. Complaints, risk, CAPA (Phase 2)

| Module | Minimum |
|--------|---------|
| Complaints | Intake (participant/family/worker/anonymous), ack, investigate, escalate, close, evidence |
| Risk register | Risk → control → owner → review date; link to eligibility/ops events |
| CAPA | Corrective/preventive actions, root cause, effectiveness check |

These are **Missing** today — see gap analysis.

---

## 11. Privacy & access (single marketplace)

Phase 0–1 focus **within marketplace-plus**:

- Harden platform **role** RBAC on every sensitive API (not sidebar-only).  
- Enforce org-team permissions on remaining client APIs (documents/team already partial).  
- Consent versioning (already) + withdrawal flows.  
- Retention schedules + legal hold (settings exist; automate carefully).  
- Data access/correction/export request workflows (design).  
- Access/download/export audit events (writers).  

**Out of scope:** cross-provider tenant walls / `organisationId` partitioning.

---

## 12. Traceability matrix (template)

Each requirement row needs: **source**, **applicability**, **responsible party**, **evidence**, **validation**, **review date**.

| Requirement | Module | Evidence | Validation | Owner |
|-------------|--------|----------|------------|-------|
| Worker screening | Compliance | Clearance + ledger entry | Status + expiry + verifier | Compliance ops |
| WWCC (state) | Compliance | Check record | Jurisdiction match | Compliance ops |
| Worker induction | Training (future) | Completion record | Assessment pass | HR / ops |
| Care acknowledgement | Care records | Ack payload + timestamp | Present before approve | Care ops |
| Incident management | Quality | Incident case | Workflow complete | Quality |
| Complaints | Quality | Complaint record | Resolution review | Quality |
| Record security | Governance | Access + change logs | Security tests | Platform admin |
| Consent | Governance | Consent version ack | Version current | Platform admin |
| Progress note integrity | Care records | Locked note + addenda | Immutability tests | Care ops |

Expand this matrix during Phase 1 implementation planning with CertificationType / ComplianceRequirement IDs.

---

## 13. Mapping Practice Standards (reference only)

High-level coverage intent (not a certification claim):

| Theme | Platform support |
|-------|------------------|
| Human resources / screening | Requirements engine, verification, eligibility gates |
| Incidents | Internal register → statutory-aware workflow |
| Complaints | Dedicated module (to build) |
| Information management | Audit, retention, access controls |
| Governance / risk | Platform settings, risk register (to build) |
| Delivery of supports | Care records, ack, matching gates |

---

## 14. Phase 1 acceptance (compliance slice)

- Browse/apply pass **job service type + jurisdiction** into eligibility.  
- Hard gate: non-compliant mandatory clearance → not matchable / not hireable for that job.  
- Worker compliance view shows requirement-level statuses (not only overall boolean).  
- Expiry notifications at configured cadence; eligibility cache refreshed.  
- Screening ledger fields captured on verify.  
- No multi-tenant schema introduced.  
- Docs and UI retain “platform is not the NDIS reporter / claim lodger” disclaimers.
