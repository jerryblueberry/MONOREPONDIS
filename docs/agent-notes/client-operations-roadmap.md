# Client operations — roadmap

Tags: **Already** | **Partial** | **Missing** | **Future**

## Profile inventory (`ClientProfile`)

| Area | Status |
|---|---|
| Account type individual/org, ABN, org name | **Already** |
| NDIS number, address (+ optional coords), emergency contact | **Already** |
| Status workflow draft→submitted→verified/rejected/active | **Already** |
| Preferences (support categories, regions, worker prefs, availability, cultural) | **Already** (orgs ignore prefs) |
| Consents + consentVersion string | **Already** |
| Notification preferences + quiet hours | **Already** (enforced on in-app create) |
| Documents[] with verify metadata | **Already** |
| Team / memberships / invitations | **Already** |
| Soft delete / reactivate | **Already** |
| Flags (manualReviewRequired, etc.) | **Already** |
| Engagement metrics / subscription | **Partial** |
| Computed “ready for matching” | **Missing** |
| Service arrangements / assignment list | **Partial** (Jobs) |
| Risk / clinical notes with ACL | **Missing** (do not dump into unrestricted admin) |

## Client readiness model (target)

Separate from `status` and `User.isVerified`:

```
readiness = {
  profileComplete,
  consentsCurrent,
  supportRequirementsPresent,
  preferencesSufficient,  // individuals
  documentsOk,
  adminApproved,          // status in verified|active
  readyForMatching        // AND of above
}
```

- **Portal:** client edits profile, prefs, consents, docs  
- **Admin:** verify/reject, document verify, flags, soft delete; least privilege for sensitive support fields (**Future** permission keys)

## Admin vs portal

| Capability | Portal | Admin today |
|---|---|---|
| Edit profile / prefs / consents | Yes | Read + PATCH fields |
| Submit for verification | Yes | List submitted queue |
| Document verify | — | Yes |
| Reject with reason | — | Yes |
| Bulk status | — | API only (**Partial** FE) |
| Talent-pool browse | Yes (verified gate) | No admin matching UI |
| Messages / jobs | Yes | — |
| Care sessions / corrections | Yes | Note review; correction list **Missing** → Phase 1 |

## Lifecycle

`Register → Onboard → Submit → Admin verify → Ready → Matching/Jobs → Active service → Care records`

Notifications: status change (**Already**); submitted→admin alert **Partial**/open; matching invites **Future**.

## Phase mapping

- **P1:** Queues include client_onboarding; no readiness schema change  
- **P2:** Computed readiness flags + admin visibility  
- **P3:** Unmatched clients, assignment oversight  
- **P4:** ConsentVersion registry, retention, sensitive-field ACL  
- **P5:** Multi-org only if product requires
