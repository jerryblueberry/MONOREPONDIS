# AecusCare — Phased Roadmap (Phase 0 lock)

**Date:** 2026-11-17  
**Product direction:** Workforce, Care & Compliance Management Platform on a **single marketplace** (marketplace-plus).  
**Multi-tenant provider SaaS:** Future only — not in delivery phases below.  
**Related:** [AECUSCARE_GAP_ANALYSIS.md](./AECUSCARE_GAP_ANALYSIS.md), [AECUSCARE_COMPLIANCE_FRAMEWORK.md](./AECUSCARE_COMPLIANCE_FRAMEWORK.md), [AECUSCARE_WORKFORCE_ARCHITECTURE.md](./AECUSCARE_WORKFORCE_ARCHITECTURE.md), [system-overview.md](./system-overview.md)

---

## Five pillars

1. **Talent & Workforce** — Recruitment, talent pool, profiles, competencies, rostering  
2. **Compliance & Governance** — Screening, credentials, audits, risk, privacy, evidence  
3. **Care & Participant Management** — Participants, plans, agreements, care records  
4. **Provider Operations** — Incidents, complaints, HR, scheduling, billing, reporting  
5. **Platform Intelligence** — OCR, automation, matching, AI assist  

---

## Guiding rules

- Specs before features for P0 domains (this Phase 0).  
- Hard eligibility before soft match scores.  
- Onboarding ≠ eligible ≠ competent ≠ available.  
- Platform supports compliance evidence; provider remains responsible.  
- No PRODA / Commission submission claims without real integrations.  
- No multi-tenant schema in Phases 0–5 delivery.

---

## Phase 0 — Architecture & compliance foundation (current)

**Outcome:** Specs approved; no feature ship required.

| Work | Done when |
|------|-----------|
| Codebase gap analysis | [AECUSCARE_GAP_ANALYSIS.md](./AECUSCARE_GAP_ANALYSIS.md) |
| Compliance framework | [AECUSCARE_COMPLIANCE_FRAMEWORK.md](./AECUSCARE_COMPLIANCE_FRAMEWORK.md) |
| Workforce architecture | [AECUSCARE_WORKFORCE_ARCHITECTURE.md](./AECUSCARE_WORKFORCE_ARCHITECTURE.md) |
| This roadmap | Approved by product owner |

**Test focus:** Document review only (traceability matrix completeness, priority agreement).

---

## Phase 1 — Complete workforce & compliance (highest product priority)

**Depends on:** Phase 0 approval.  
**Outcome:** Complete workforce management foundation — eligible workers are gated correctly.

| Workstream | Deliverables |
|------------|--------------|
| Lifecycle | `lifecycleStatus` on workers; admin transitions; suspended excluded from match |
| Compliance engine | Requirement-level statuses; job serviceType/jurisdiction into eval; hard gates on browse/apply/hire |
| Credential ledger | Screening verification history fields on verify |
| Expiry monitoring | 90/60/30/7 (+ expiry-day) notifications + eligibility refresh |
| Skills / training v1 | Skills catalogue + competency assertion levels; thin training assignments or cert-linked training |
| Recruitment deepen | Rejection reasons; optional worker accept/decline; keep apply/hire |
| RBAC harden | Sensitive APIs enforce role (+ org-team perms on remaining client routes) — **not** multi-tenant |
| Access audit | Writers for sensitive read/export where justified |

### Acceptance criteria

- [ ] Worker with expired mandatory clearance for a job’s requirements cannot be matched or hired for that job.  
- [ ] Admin can see requirement-level compliance, not only overall eligible boolean.  
- [ ] Lifecycle Inactive/Suspended workers do not appear in eligible pool.  
- [ ] Expiry reminders fire per platform settings.  
- [ ] Competency level distinguishable from self-declared skill tag.  
- [ ] No `organisationId` tenant partitioning introduced.  

### Test focus

E2E: client browse → apply (worker) → eligibility fail path → fix cert → hire; admin compliance centre; expiry cron dry-run; care-record ack still works.

---

## Phase 2 — Provider operations & safeguarding

**Depends on:** Phase 1 hard gates stable.  
**Outcome:** Quality & participant ops beyond care records.

| Workstream | Deliverables |
|------------|--------------|
| Incidents | Internal vs reportable classification; workflow; no false “submitted to Commission” |
| Complaints | Full case workflow |
| Risk + CAPA | Register + corrective actions |
| Service agreements | Versioned commercial agreement |
| Support plans | Ops brief for workers; controlled access |
| Continuity | Missed support / replacement worker hooks |
| Privacy ops | Access/correction/export request workflows |

### Acceptance criteria

- [ ] Incident can be marked internal vs potentially reportable with attestation fields.  
- [ ] Complaint has intake → close evidence trail.  
- [ ] Service agreement version history + acknowledgement.  
- [ ] Support plan visible to assigned workers under access rules.  

### Test focus

Admin incident/complaint journeys; client/worker visibility boundaries; audit entries.

---

## Phase 3 — Rostering & HR

**Depends on:** Phase 1 eligibility + Phase 2 continuity concepts helpful.  
**Outcome:** Real scheduling + employment basics.

| Workstream | Deliverables |
|------------|--------------|
| Shifts | Create/assign/accept/cancel/replace |
| Rules | Overlap, rest, competency/screening checks, travel buffer |
| Utilisation | Available / assigned / worked KPIs |
| Employment types | Employee / contractor / other |
| Leave / supervision | Where applicable |
| SCHADS | **Assessment + configurable rules engine design/implementation** (auditable breakdown) — not timesheet hardcode |

### Acceptance criteria

- [ ] Shift assignment blocked if worker fails eligibility/competency for that shift.  
- [ ] Utilisation reportable for a sample workforce.  
- [ ] Award calculation (if enabled) shows line-item breakdown with effective rule version.  

### Test focus

Conflict detection; accept/decline; timesheet still links to delivered work.

---

## Phase 4 — Financial & business management

**Depends on:** Stable care delivery + agreements (Phase 2).  
**Outcome:** Provider business management (still no PRODA).

| Workstream | Deliverables |
|------------|--------------|
| Invoices | Generation tied to delivery/agreements |
| Payments | Status / reconciliation (rails as chosen) |
| Accounting hooks | Export/integration adapters |
| Analytics | Provider performance + utilisation |

### Acceptance criteria

- [ ] Invoice from delivered/approved sessions.  
- [ ] Payment status visible; no claim of NDIS payment lodgement.  

### Test focus

Billing prefs → invoice → download; finance role access.

---

## Phase 5 — Intelligence & ecosystem

**Depends on:** Stable ops data.  
**Outcome:** Assistive intelligence + mobile polish; government integration **assessment** only.

| Workstream | Deliverables |
|------------|--------------|
| OCR productisation | Prefill cert metadata; never auto-approve |
| Explainable matching | Factor breakdown UX |
| AI assist | Note structure/completeness; incident prompts — no invented clinical facts |
| Integrations | Email/SMS, e-sign, payroll/accounting adapters via integration layer |
| Mobile | Responsive polish |
| Government | Written assessment of PRODA / Commission portal — build only if separately approved |

### Acceptance criteria

- [ ] OCR suggestions require human confirm.  
- [ ] Match explanation visible to client/admin.  
- [ ] AI assist cannot submit notes without worker edit/confirm.  

---

## Future (explicitly deferred)

| Item | Note |
|------|------|
| Multi-tenant provider SaaS | Cross-provider isolation, `organisationId` walls |
| PRODA claim submission | Separate project |
| Live NDIS Commission incident filing from AecusCare | Until integration exists |
| Full AI autonomous decisions | Never for clearances / clinical invent |

---

## Dependency graph

```mermaid
flowchart TD
  P0[Phase0_Specs] --> P1[Phase1_Workforce_Compliance]
  P1 --> P2[Phase2_Safeguarding_ParticipantOps]
  P1 --> P3[Phase3_Rostering_HR]
  P2 --> P3
  P2 --> P4[Phase4_Finance]
  P3 --> P4
  P1 --> P5[Phase5_Intelligence]
  P4 --> P5
  P5 -.-> FutureMT[Future_MultiTenant]
  P5 -.-> FutureGov[Future_PRODA_Commission]
```

---

## Major enhancements that unlock matching quality

Implement as separate signals (Phase 1):

1. Registered  
2. Onboarding complete  
3. Documents verified  
4. Compliance requirements met (job-scoped)  
5. Competencies verified for support type  
6. Available + capacity + suitable  

Today the product partially collapses (2)–(4). Phase 1 success = they remain **distinct** in API and UI.

---

## Suggested next step after this document set

1. Product owner reviews and marks Phase 0 **accepted**.  
2. Open a Phase 1 implementation plan (tickets) from acceptance criteria above.  
3. Do **not** start rostering, complaints, or multi-tenant work until Phase 1 gates land.
