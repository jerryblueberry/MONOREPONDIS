# AecusCare — Workforce Architecture (Phase 0)

**Date:** 2026-11-17  
**Stance:** Marketplace-plus — one talent pool, one platform datastore. **No** `organisationId` / multi-tenant provider isolation in Phase 0–1.  
**Related:** [AECUSCARE_GAP_ANALYSIS.md](./AECUSCARE_GAP_ANALYSIS.md), [AECUSCARE_COMPLIANCE_FRAMEWORK.md](./AECUSCARE_COMPLIANCE_FRAMEWORK.md), [AECUSCARE_PHASED_ROADMAP.md](./AECUSCARE_PHASED_ROADMAP.md)

---

## 1. Product intent

Evolve the talent pool from a **directory of profiles** into **workforce intelligence** that answers:

- Who is available?  
- Who is **eligible** to work?  
- Who is suitable for a participant / job?  
- Who is approaching certification expiry?  
- Who is underutilised / can take more hours?  
- Who has the right **verified** competencies?

Keep React/Vite + Express + MongoDB; introduce clear **domain boundaries** and shared services rather than ten disconnected modules that duplicate worker/participant data.

---

## 2. Shared platform services vs domains

```mermaid
flowchart TB
  subgraph portals [Portals]
    Client[ClientPortal]
    Worker[WorkerPortal]
    Admin[AdminOps]
  end
  subgraph shared [SharedServices]
    Identity[Identity_RoleRBAC]
    Docs[Documents_OCR]
    Notify[Notifications]
    Audit[Audit_Governance]
  end
  subgraph domains [Domains]
    Talent[Talent_Recruitment]
    Compliance[Compliance_Eligibility]
    Skills[Skills_Training]
    Roster[Rostering_HR]
    Care[Participant_CareRecords]
    Quality[Incidents_Quality]
    Finance[Billing]
  end
  portals --> Identity
  Identity --> domains
  Docs --> Compliance
  Docs --> Talent
  Audit --> domains
  Notify --> domains
```

| Shared service | Responsibility |
|----------------|----------------|
| Identity & role RBAC | admin / worker / client (+ org team helpers on a client account) |
| Documents & OCR | Upload, verify, classify assist — never auto-approve clearances |
| Notifications | Expiry, recruitment, shift, safeguarding alerts |
| Audit & governance | Change logs, access/export events, platform audit |

Domains own business rules; they **compose** shared services. Single Mongo database; logical collection ownership, not tenant DBs.

---

## 3. Six conditions (never collapse these)

Matching and hire must treat these as **independent**:

| # | Condition | Today | Target |
|---|-----------|-------|--------|
| 1 | Registered account | User exists | Same |
| 2 | Onboarding complete | `onboardingComplete` | Same + structured steps |
| 3 | Documents verified | Per-cert Verified | Requirement-level verification |
| 4 | Compliance met | `eligibilitySummary` + toggles | Hard gates + job context |
| 5 | Competencies verified | Mostly self-declared tags | Skills matrix levels |
| 6 | Available + suitable | Slots + match score | + capacity + continuity |

**Rule:** Onboarding-complete ≠ eligible ≠ competent for every support type ≠ available.

---

## 4. Worker lifecycle (explicit)

```mermaid
flowchart TD
  Registered --> EmailVerified
  EmailVerified --> Onboarding
  Onboarding --> DocumentsSubmitted
  DocumentsSubmitted --> Verification
  Verification --> EligibleGate{Eligible}
  EligibleGate -->|No| ActionRequired
  ActionRequired --> DocumentsSubmitted
  EligibleGate -->|Yes| ActiveTalentPool
  ActiveTalentPool --> MatchedAvailable
  MatchedAvailable --> Assigned
  Assigned --> Working
  Working --> PerformanceReview
  PerformanceReview --> ActiveTalentPool
  ActiveTalentPool --> InactiveSuspended
  InactiveSuspended --> ReactivationReview
  ReactivationReview --> Verification
```

| State | Meaning |
|-------|---------|
| Registered / Email verified | Account only |
| Onboarding / Documents submitted | Profile in progress |
| Verification | Admin reviewing evidence |
| Action required | Failed/expired/missing mandatory items |
| Active talent pool | Eligible for matching (subject to job gates) |
| Matched / Assigned / Working | Marketplace + delivery states |
| Performance review | Feedback loop (Phase 3 HR) |
| Inactive / Suspended | Not matchable |
| Reactivation review | Re-check compliance before pool return |

**Data model sketch:** add first-class `lifecycleStatus` (and reason codes) on WorkerProfile — do not overload `onboardingComplete` + `accountLocked` alone.

---

## 5. Talent pool module map

| Module | Capabilities |
|--------|----------------|
| Worker profiles | Skills, languages, quals, specialisations, experience |
| Verification | Identity, right to work, references, screening |
| Competencies | Verified competencies, training, assessments |
| Availability | Recurring slots, preferred hours, blackout/holidays |
| Capacity | Max hours, current workload, remaining capacity (**to build**) |
| Segmentation | Active, pending, unavailable, suspended, archived |
| Workforce search | Filters, geo radius, experience, skills (**deepen admin**) |
| Matching | Eligibility gates + suitability score + explainability |
| Recruitment | ATS pipeline beyond apply/hire (**Phase 1–2**) |
| Retention | Utilisation, inactivity, engagement metrics (**Phase 3**) |

**Foundation already:** `WorkerProfile`, matching, jobs applicants, certs, references, admin compliance centre.

---

## 6. Recruitment / ATS (separate from support authorisation)

Proposed pipeline (extend current register → onboard → apply → hire):

| Stage | Function |
|-------|----------|
| Registration | Account |
| Application to join pool | Optional provider application (or keep marketplace join = onboarding) |
| Initial screening | Admin review |
| Document collection | Requirements engine |
| Reference checking | **Already** digital questionnaire |
| Interview | Schedule + scorecards (**Missing**) |
| Competency assessment | Skills module |
| Compliance verification | Eligibility engine |
| Agreement | Employment/contractor (**Phase 3**) |
| Induction | Policies + training |
| Activation | Lifecycle → Active talent pool |

**Keep separate:** recruitment approval ≠ permission to deliver a specific support type (that is compliance + competency + job gate).

Current job pipeline (**Already**): apply → pending/shortlisted/rejected/hired → fill + compliance snapshot. Add worker **accept/decline** assignment as a first-class step when deepening ATS.

---

## 7. Skills, competencies & training

### Skills catalogue (examples — not automatic authorisations)

| Category | Examples |
|----------|----------|
| Personal care | Showering, dressing |
| Daily living | Meals, household |
| Community access | Transport, appointments |
| Communication | Aids, non-verbal |
| Disability experience | Autism, physical, intellectual |
| Complex / high-intensity | Competency-gated |
| Behaviour support | PBS awareness |
| Medication | Assistance training |
| Emergency | First Aid, CPR |
| Language | Profile languages |

### Competency levels

`self_declared` → `trained` → `verified` → `competency_assessed`  
Admin skills matrix shows per-worker × skill status (Verified / Pending / Expired / Not assessed).

### Training module (Missing → Phase 1)

Catalogue, assigned courses, materials, assessments, certificates, refreshers, trainer sign-off, history. Until then, training remains CertificationType uploads only.

---

## 8. Matching (marketplace core — enhance, don’t replace)

**Today:** location, skills, schedule, screening signals, eligibility cache/live eval, readiness, hire snapshot.

**Target extensions:**

- Participant preferences, language, continuity of care  
- Verified competencies required by job  
- Travel distance + worker workload/capacity  
- Explainable score breakdown (“why matched”)  

**Rules:** hard eligibility first; never use sensitive health/protected attributes for inappropriate automated decisions; OCR/AI assist only — never auto-approve clearances or invent progress-note observations.

---

## 9. Rostering layer (on top of availability + jobs + timesheets)

Do **not** pretend timesheets are a full roster. Introduce **Shift** (Phase 3) as the scheduling entity; timesheets remain evidence of delivery.

| Area | Design |
|------|--------|
| Shift management | Create, assign, recurring, emergency, cancel, replace, accept/reject, handover |
| Scheduling rules | Availability, max hours, overlap, competencies, screening, travel, rest, preferences |
| Utilisation | Available / assigned / worked / cancelled / unfilled % |
| Award / SCHADS | **Configurable rules engine** with effective dates + auditable breakdown — **not** hardcoded inside timesheet math |

Build utilisation admin views that already exist into true roster KPIs once Shift exists.

---

## 10. Participant / care linkage (workforce view)

Workers consume:

- Job / assignment context  
- Future: **Support plan** excerpt (ops brief) — distinct from commercial **Service agreement**  
- Care records: timesheets, notes, ack  

Clients already: preferences, workforce requests, messages, sessions. Service agreements + goal tracking are Phase 2 expansions (see roadmap).

---

## 11. Data model sketch (Phase 1–3, single marketplace)

| Concept | Notes |
|---------|-------|
| `WorkerProfile.lifecycleStatus` | Explicit enum |
| `WorkerComplianceRequirement` / ledger | Or embedded requirement statuses + screening history |
| `CompetencyAssertion` | worker + skill + level + evidence + expiry |
| `TrainingEnrolment` | course + completion |
| `Shift` / `ShiftAssignment` | Phase 3; links worker, participant/client, window |
| `Job` / applicants | Keep; optional link to Shift later |
| `Timesheet` / `ProgressNote` | Unchanged ownership; care domain |
| **No `tenantId`** | Marketplace-plus lock |

---

## 12. Admin / worker / client surfaces

| Role | Workforce-facing |
|------|------------------|
| Admin | Compliance centre, queues, matching, availability, utilization → later skills matrix, ATS, roster |
| Worker | Onboarding, profile, jobs, schedule, timesheets, messages, training inbox (future) |
| Client | Find workers, applicants, hire, messages, sessions |

---

## 13. Phase 1 workforce acceptance criteria

- Lifecycle status visible in admin worker views; suspended/inactive excluded from eligible match.  
- Job browse/apply use eligibility **with** service/jurisdiction context.  
- Competency v1: catalogue + assertion levels (even if training LMS is thin).  
- Expiry monitoring drives pool visibility.  
- No multi-tenant fields introduced.  
- Matching still explainable at least via score factors documented in UI or API.
