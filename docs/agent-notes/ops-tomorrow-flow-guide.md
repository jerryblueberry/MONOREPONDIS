# NDIS Ops — Status, Flow & Tomorrow Guide

Last updated: 2026-11-15  
Purpose: one place to resume tomorrow — what shipped, how the real flow works, what to do next, and the design rules to keep things clean.

Related (deeper history, not required to start):
- `docs/agent-notes/ndis-ops-console-architecture.md` — Phase 1 lock
- `docs/agent-notes/ndis-platform-implementation-roadmap.md` — phase plan
- `docs/agent-notes/e2e-test-accounts.md` — account source of truth

---

## 1. Start here tomorrow (5 minutes)

```bash
# terminals
cd backend && npm run dev          # :8000
cd frontend && npm run dev         # :5173

# refresh demo data (idempotent)
cd backend && npm run seed:ops
```

| Role | Email | Password | Login |
|------|-------|----------|-------|
| Admin | `sajan2121089@iimscollege.edu.np` | `<E2E_PASSWORD>` | `/login` → `/admin-dashboard` |
| Worker | `frodorabaque-6588@yopmail.com` | `<E2E_PASSWORD>` | `/login` → `/overview` |
| Client | `calunnougreze-9010@yopmail.com` | `<E2E_PASSWORD>` | `/client/login` → `/client-dashboard` |

Extras from seed: `ops.demo.worker1–3@yopmail.com`, `ops.demo.client1–2@yopmail.com` (same password).

Seeded fixtures to look for:
- Jobs titled `[Ops demo] …` (one **open**, one **filled**)
- Incident: **Ops demo: late shift handover**
- Compliance requirements: `NDIS-AU-CORE`, `NDIS-VIC-PC`
- Worker has NDIS + Police + WWCC; eligibility/readiness caches filled

---

## 2. What has been done

### Product phases (ops console)

| Phase | Theme | Status |
|-------|--------|--------|
| **1** | Operational queues, worker compliance, document verification, eligibility v1 | Done |
| **2** | Correction queues / care-record ops hooks (admin resolve path) | Done (queue surface) |
| **3** | Matching assignments, utilization, availability | Done |
| **4** | Platform settings, compliance requirements, consent versions, incidents, audit | Done |
| **5** | Marketplace insights (overview + related) | Done |

### Hardening & polish shipped

- Admin response shape consistency (`sendAdminSuccess`)
- Eligibility + readiness **summary caches** on profiles
- `adminOpsCache` TTL for hot admin reads (queues / insights warm ≈ 1ms)
- Shared ops UI: drawers, pagination footer, empty states
- Root mobile typography via `responsive-type.css` (not per-page hacks)
- Auth: `busy` ≠ `loading` so PublicRoute does not hang on “Checking authentication…”
- Login refresh tokens: **atomic** `$set` write (no concurrent `VersionError`)
- Local seed: `backend/scripts/seed-ops-demo.js` → `npm run seed:ops`

### Verified in browser (2026-11-15)

- Admin: queues → compliance → incidents drawer → matching (open + filled jobs) → insights / audit / platform
- Worker: `/available-jobs` shows open ops-demo job (~90% match, readiness ~95)
- Client: `/client/workforce/requests` shows both jobs + matched workers with screening badges

### API perf snapshot (local)

| Endpoint | Cold | Warm |
|----------|------|------|
| `GET /api/v1/admin/insights/overview` | ~2.3s | ~1ms (cache) |
| `GET /api/v1/admin/queues` | ~1.2s | ~1ms (cache) |
| Most other ops GETs | ~300–700ms | similar / cached |
| `GET /api/v1/admin/matching/unmatched-clients` | ~1.2s | ~1.2s (**no cache yet**) |

---

## 3. The real system flow (read this first)

Think in **three portals + one admin ops layer**, all sharing the same Mongo data.

```
                    ┌─────────────────────────┐
                    │     Platform rules      │
                    │ settings · requirements │
                    │ consent · audit         │
                    └───────────┬─────────────┘
                                │
     ┌──────────────────────────┼──────────────────────────┐
     ▼                          ▼                          ▼
┌─────────┐              ┌────────────┐              ┌─────────┐
│ Client  │  posts jobs  │   Match    │  applies /   │ Worker  │
│ portal  │─────────────▶│  pipeline  │◀─────────────│ portal  │
│ verified│  preferences │ open→hire  │  eligibility │ certs   │
└────┬────┘              └─────┬──────┘              └────┬────┘
     │                         │                          │
     │         ┌───────────────┴───────────────┐          │
     │         ▼                               ▼          │
     │   Admin Ops Console              Care records      │
     │   queues · compliance            notes · timesheets│
     │   matching · incidents           compliance gates  │
     └────────────────────────────────────────────────────┘
```

### Eligibility dimensions (do not collapse)

Worker matching eligibility is **not** a single boolean in product thinking. Evaluate / cache along:

1. **account** — active / locked  
2. **onboarding** — completeness + `onboardingComplete`  
3. **compliance** — NDIS / police / WWCC / verification  
4. **availability** — slots / suburb / travel  
5. **matching** — can appear in pool / apply  

Cached on worker as `eligibilitySummary`. Client side uses `readinessSummary` / preferences for browse.

### Happy path (demo data)

1. **Seed** sets admin + client (verified) + worker (Fully Verified + certs) + open/filled jobs + incident + requirements.  
2. **Client** opens Workforce → sees job requests + ranked matches.  
3. **Worker** opens Available Jobs → sees open ops-demo role with match %.  
4. **Admin** opens Matching → sees open (applicants/shortlist) + filled (snapshot).  
5. **Admin** opens Queues → attention counts (docs, onboarding, incidents, pipeline…).  
6. **Admin** opens Incidents → internal register only (explicitly **not** NDIS Commission filing).

### Care-record gate (already in product)

Session approval can block until progress-note / acknowledgement gates clear. That path is separate from marketplace matching but appears in Compliance & quality + queues. Do not mix “ops matching” with “care-record statutory gates” in UI copy.

---

## 4. Admin map (where to click)

| UI route | Job | Primary API |
|----------|-----|-------------|
| `/admin-dashboard` | KPIs + entry | `/admin/dashboard/*` |
| `/admin/queues` | What needs attention today | `GET /admin/queues` |
| `/admin/compliance/workers` | Worker compliance centre | `GET /admin/compliance/workers/summary` (+ eligibility) |
| `/admin/compliance/documents` | Doc verification queue | `GET /admin/compliance/documents` |
| `/admin/compliance/requirements` | Service-type rules | `GET/POST/PATCH /admin/platform/compliance-requirements` |
| `/admin/matching` | Job pipeline / hire snapshot | `GET /admin/matching/assignments` |
| `/admin/matching/utilization` | Unmatched + utilization | `…/utilization`, `…/unmatched-clients` |
| `/admin/availability` | Worker availability grid | `GET /admin/matching/availability` |
| `/admin/insights` | Marketplace insights | `GET /admin/insights/overview` (+ forecast/quality/geo) |
| `/admin/incidents` | Internal incident register | `GET/POST /admin/platform/incidents` |
| `/admin/platform-audit` | Platform audit trail | `GET /admin/platform/audit` |
| `/admin/settings/platform` | Matching / incident policy knobs | `GET/PATCH /admin/platform/settings` |
| `/admin/settings/consent` | Consent versions | `…/platform/consent-versions` |
| `/admin/care-record-*` | Care-record compliance / policy / logs | care-record + admin care APIs |

FE client for ops: `frontend/src/api/adminOps.js`  
FE pages: `frontend/src/pages/AdminPages/OpsConsole/*`

### Worker / client touchpoints for ops data

| Portal | Route | What you should see with seed |
|--------|-------|-------------------------------|
| Worker | `/available-jobs` | Open `[Ops demo]` job + match readiness |
| Worker | `/overview` | Profile / onboarding state |
| Client | `/client/workforce/requests` | Open + filled jobs, matches, applicants |
| Client | `/client-dashboard` | Verified profile |

---

## 5. Code map (find things fast)

| Concern | Location |
|---------|----------|
| Admin ops routes | `backend/routes/admin-routes.js` (top: insights → governance → matching → compliance) |
| Compliance / queues controllers | `backend/controllers/admin-compliance-controller.js` |
| Matching controllers | `backend/controllers/admin-matching-controller.js` |
| Governance (settings, incidents, audit) | `backend/controllers/admin-governance-controller.js` |
| Insights | `backend/controllers/admin-insights-controller.js` |
| Eligibility evaluate + cache | `backend/services/workerComplianceEvaluationService.js` |
| Client readiness cache | `backend/services/clientReadinessService.js` |
| Admin list cache | `backend/services/adminOpsCache.js` (or equivalent util used by controllers) |
| Models | `backend/models/Platform/*` (settings, requirements, consent, incident) |
| Seed | `backend/scripts/seed-ops-demo.js` |
| Auth login (atomic refresh) | `backend/services/authService.js` |
| Auth busy/loading | `frontend/src/context/AuthContext.jsx` |
| Root type scale | `frontend/src/…/responsive-type.css` + `index.css` |

---

## 6. Design & engineering approach (keep this bar)

### Product / UX

- **One job per screen** — queues aggregate; detail lives in drawer or deep page.  
- **Reuse, don’t fork** — ops tables share pagination / empty / drawer patterns.  
- **Honest copy** — incidents = internal register ≠ NDIS Commission report.  
- **No per-page font hacks** — root responsive type only.  
- **Busy ≠ loading** — never block the whole public shell on in-flight login alone.

### Backend

- Prefer **cached summaries** (`eligibilitySummary`, `readinessSummary`, `adminOpsCache`) over recomputing heavy joins on every admin GET.  
- Return admin payloads through one success helper so FE stays boring.  
- Prefer **atomic updates** for session/token arrays (login pattern).  
- Seed must be **idempotent** and respect real validators (cert required fields, GeoJSON Point coords, health clearance date).

### Performance posture

1. Measure cold vs warm before “optimizing.”  
2. Cache only read-mostly aggregates (queues, insights).  
3. Next candidate: cache or slim `unmatched-clients` (~1.2s warm).  
4. Avoid new N+1 in matching assignment detail drawers.

### What not to do

- Don’t invent a second matching engine beside eligibility + matchIndex.  
- Don’t treat incident UI as statutory reporting.  
- Don’t add purple/cream “AI default” styling on branded surfaces; follow existing admin shell.  
- Don’t commit secrets; accounts stay in e2e fixtures / this guide for local only.

---

## 7. What can be done next (prioritized)

### P0 — worth doing soon

1. **Cache or slim `GET /admin/matching/unmatched-clients`** (only warm miss left at ~1.2s).  
2. **Invalidate caches** on hire / cert verify / platform settings change (confirm all write paths bust TTL).  
3. **Worker overview nag** — seed now marks health complete; confirm UI no longer shows “2 steps remaining” after hard refresh.  
4. Smoke E2E: `frontend/e2e/phase1-ops-console.spec.ts` + phase3/5 specs against seeded DB.

### P1 — product depth

- Stronger hire → compliance snapshot UX (confirm every filled job has snapshot).  
- Correction-request resolve/decline end-to-end with real notes (queue empty in seed today).  
- Admin notification when client profile submitted.  
- Worker settings parity with client (locale / notify / password).

### P2 — later

- Roles & permissions UI, retention / legal-hold UI.  
- Insights forecast/quality/geo polish if overview is the only surface used.  
- Reduce cold start on insights (~2.3s) via precompute or narrower first paint.

---

## 8. Tomorrow checklist (suggested order)

1. Run backend + frontend + `npm run seed:ops`.  
2. Admin login → `/admin/queues` → note counts.  
3. `/admin/matching` → open job drawer → filled job snapshot.  
4. `/admin/incidents` → view seeded incident (acknowledge non-statutory banner).  
5. `/admin/compliance/requirements` → see seeded codes.  
6. Worker login → `/available-jobs` → Apply path if testing apply gates.  
7. Client login → `/client/workforce/requests` → Matches / Applicants.  
8. If changing APIs: check cold/warm timings; only add cache where warm stays slow.  
9. If shipping UI: reuse Ops drawer/pagination; one purpose per section.

---

## 9. Quick mental model

```
Rules (platform)  →  People readiness (eligibility / readiness caches)
                  →  Marketplace (jobs · apply · hire · snapshot)
                  →  Ops attention (queues · docs · incidents · audit)
                  →  Care delivery (notes · timesheets · compliance gates)
```

Everything new should plug into one of those four layers — not invent a fifth.

---

## 10. Commands cheat sheet

```bash
cd backend && npm run seed:ops          # refresh demo
cd backend && npm run dev
cd frontend && npm run dev
cd frontend && npm run test:e2e:install # once
cd frontend && npm run test:e2e         # Playwright
```

Password for all local fixtures: `<E2E_PASSWORD>` (set via `E2E_PASSWORD` in your local env).
