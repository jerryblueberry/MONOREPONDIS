# Worker talent pool — roadmap

Tags: **Already** | **Partial** | **Missing** | **Future**

## Profile inventory (`WorkerProfile`)

| Area | Fields / behaviour | Status |
|---|---|---|
| Identity | firstName, lastName, user ref | **Already** |
| Professional | biography, skillTags, expectedHourlyRate, languages | **Already** |
| Experience | workHistory[] | **Already** |
| Availability | customTimeSlots, suburb, kmWillingToTravel, GeoJSON location, holidays | **Already** |
| Residency | residencyStatus (drives mandatory certs) | **Already** |
| Typed certs | certifications[] + verificationStatus, expiry, reviewer | **Already** |
| Other certs | otherCertifications[] | **Already** (weaker expiry/overall sync) |
| Health | healthInformation (lift, vaccines) | **Already** (soft match signals) |
| References | references[] | **Already** |
| Onboarding | profileCompleteness, onboardingComplete | **Already** |
| Verification | overall + identityVerified / backgroundCheckPassed / skillsVerified | **Partial** (manual vs certs can diverge) |
| Match denorm | matchIndex (skills, days, screening booleans, expiries, score) | **Partial** (has* = presence, not verified) |
| DocumentTracking | separate isVerified boolean | **Partial** (duplicated; unused by cert workflow) |
| Workload / assignments | via Job selectedWorker only | **Partial** |
| Suspension reason/duration | accountLocked on User | **Partial** |
| Transport/driving as first-class | cert fields / skill tags only | **Partial** / **Missing** structured |
| Service capability taxonomy | skillTags free text | **Partial** → map via CertificationType / support categories **Future** |
| Worker notification prefs | — | **Missing** (Phase 2) |

## Compliance & eligibility layers

| Layer | Today | Phase |
|---|---|---|
| Account | User.isVerified, active, accountLocked | Already |
| Onboarding | completeness %, onboardingComplete | Already |
| Credential verification | per-cert Pending/Verified/Rejected | Already |
| Expiry | cron → Expiring Soon / Expired | Already; admin UI Phase 1 |
| Worker-level compliance | overall + manual flags | Partial → evaluateWorkerEligibility Phase 1 |
| Service-specific eligibility | — | Future Phase 4 ComplianceRequirement |
| Assignment-specific | — | Future Phase 3 snapshot |
| Manual restrictions | accountLocked / reject certs | Partial |

### Credential catalog (platform)

NDIS Worker Screening, WWCC, Police, First Aid/CPR, quals, licence, vehicle reg/insurance, PL insurance, right-to-work, NDIS orientation, other training — mostly via **CertificationType** flags/categories (**Already** configurable types; requirement matrix **Future**).

OCR: prefill / classify only; never auto-approve (**Already** principle).

## Matching inputs

| Input | Browse | Job match | Apply |
|---|---|---|---|
| Fully Verified + 80% complete | Yes (browse) | No | No |
| onboardingComplete | No | Yes | — |
| matchIndex screening | Optional query | Hard by job criteria | NDIS/police presence + screeningExpiry |

**Inconsistency → Phase 1 dual-run then Phase 2 enforce shared service.**

## Assignment lifecycle (today vs target)

Today: Job draft→open→fill/cancel; applicants embedded; hire API incomplete.  
Target Phase 3: shortlist → accept/decline → confirm + **compliance snapshot**.

## Recommended structure (no duplication)

- Keep embedded certifications in Phase 1  
- Single evaluation service as source of truth for “eligible”  
- Cache optional `eligibilitySummary` on profile in Phase 2  
- Dedicated DocumentVerification collection only if aggregations cannot scale (Phase 4 assessment)

## Phase mapping

- **P1:** Compliance Centre, doc queue, evaluateWorkerEligibility  
- **P2:** Dimension display/cache, worker notif prefs, applicant HTTP APIs  
- **P3:** Admin matching, snapshots, utilization  
- **P4:** ComplianceRequirement by service/jurisdiction  
- **P5:** Advanced recommendations
