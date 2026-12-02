# Paste into OCR Cursor window — Admin Document Intelligence alignment

**Copy everything below this line into the OCR project chat** (`/Users/sajankoirala/Documents/Sajan Python/OCR`) and implement there with Superpowers / your agent.

---

## Mission

Keep **all OCR / extract / LLM / Postgres extraction work in this Python OCR repo**.  
SAASNDIS (Node/React) only **proxies** the same API the support-worker CV/cert flow already uses — matching your `FRONTEND_PROCESS_TWO_WAYS.md` (Extract = Way 1, Enhance = Way 2).

| Who | Calls | Does OCR? |
|-----|-------|-----------|
| Worker UI | `POST /api/v1/documents/process` (host) → `ocrClient` → **this service** `POST /api/v1/documents/process` | **Only here (Python)** |
| Admin UI | `POST /api/v1/admin/workers/:id/documents/process` (host) → **same** `ocrClient.processDocument` → **same** OCR endpoint | **Only here (Python)** |

Host adds: auth, target `worker_id` + registered name, URL ownership, Mongo review row, apply fields after human confirm.  
Host does **not** re-implement Tesseract, extractors, LLM, or Postgres extractions.

Right now SAASNDIS fails with:

```text
POST /api/v1/admin/workers/:workerId/documents/process → 503 "OCR service unavailable"
```

That means **this OCR process is not reachable** at `http://127.0.0.1:8001`. Start OCR + match API keys. Admin uses the **identical** process contract as worker CV extract.

---

## System split (do not violate)

| Repo | Owns |
|------|------|
| **OCR** (this folder) | Download Cloudinary URL → OCR → extract → Postgres `document_extractions` → optional LLM → `PATCH /fields` training |
| **SAASNDIS host** | Admin JWT/roles, URL ownership check, Mongo `DocumentIntelligenceReview`, field UI, apply to WorkerProfile, compliance Verified/Rejected, eligibility, AuditLog |

**Rules**

- Browser never gets `INTERNAL_API_KEY`.
- OCR must **never** invent admin endpoints that bind Mongo WorkerProfile.
- When host sends `worker_id` + `worker_registered_name`, those are the **target worker** (not the admin). Name match / `NAME_MISMATCH` must use that payload — **never** the API-key holder identity (there is none beyond the shared service key).

---

## What SAASNDIS already calls (frozen contract)

### 1) Process (admin Extract / Enhance)

Host: `POST http://127.0.0.1:8001/api/v1/documents/process`  
Auth: `X-API-Key: <same as OCR INTERNAL_API_KEY>`  
Source (host): `backend/services/documentIntelligenceReviewService.js` → `ocrClient.processDocument`

**Example body host sends for admin Extract (Way 1):**

```json
{
  "file_url": "https://res.cloudinary.com/.../cert.pdf",
  "external_document_id": "certifications:<certObjectId>:<publicIdOrHash>",
  "worker_id": "<TARGET_WORKER_USER_MONGO_ID>",
  "mime_type": "application/pdf",
  "file_type_hint": "application/pdf",
  "expected_document_type": "insurance_policy",
  "hinted_document_type": "insurance_policy",
  "certification_type_name": "Vehicle Insurance",
  "residency_status": "Citizen",
  "locale": "en-AU",
  "worker_registered_name": "Jane Doe",
  "worker_display_name": "Jane Doe",
  "force": false,
  "use_llm": false,
  "use_llm_rag": null,
  "compliance_profile": "aged_care",
  "target_fields": ["number", "issuer", "issuedDate", "expiryDate", "insuranceType"]
}
```

**Enhance with AI (Way 2)** — same body except:

```json
{
  "force": true,
  "use_llm": true,
  "use_llm_rag": true
}
```

CV admin path uses `expected_document_type` / `hinted_document_type` = `"cv"`, no `target_fields`, `force: true`.

### 2) PATCH fields (after admin Submit OCR review)

Host: `PATCH http://127.0.0.1:8001/api/v1/documents/{document_id}/fields`  
Auth: same `X-API-Key`

```json
{
  "fields": {
    "number": { "value": "ABC123" },
    "expiryDate": { "value": "21/01/2027" }
  },
  "reviewer_id": "<adminUserMongoId>"
}
```

Keys may be **Mongo camelCase** when the process ran with `target_fields` / `host_field_mode`. Accept both camelCase and snake_case (or map via existing host-field mode).

---

## What you must implement / verify in OCR

### A. Runtime (unblock the 503 first)

1. Start Postgres (OCR compose / local) so `DATABASE_URL` works.
2. Start API on **port 8001** (host default `OCR_SERVER_URL=http://127.0.0.1:8001`).
3. Ensure `INTERNAL_API_KEY` in OCR `.env` **exactly equals** SAASNDIS `backend/.env` → `OCR_INTERNAL_API_KEY`.
4. Prove health from terminal:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8001/docs
# or your /health if present
```

5. Smoke process with the shared key (use a real Cloudinary URL from ALLOWED_FILE_HOSTS):

```bash
curl -sS -X POST http://127.0.0.1:8001/api/v1/documents/process \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $INTERNAL_API_KEY" \
  -d '{"file_url":"https://res.cloudinary.com/...","worker_id":"TEST_WORKER","worker_registered_name":"Test Worker","worker_display_name":"Test Worker","expected_document_type":"insurance_policy","hinted_document_type":"insurance_policy","compliance_profile":"aged_care","force":true,"use_llm":false}'
```

If this fails, SAASNDIS admin Extract will keep returning 503/502.

### B. Contract guarantees (admin review UI depends on these)

Keep additive; do not break worker self-serve.

| Requirement | Why host needs it |
|-------------|-------------------|
| Persist extraction → return `document_id` (UUID) | Host stores as `ocrDocumentId` for PATCH + audit |
| Every field envelope includes `value`, `confidence`, `source`, optional `raw_text` | Admin field table + provenance |
| With `target_fields`, respond in **host camelCase** + `host_field_mode: true`; keep internals in `extras.fields_internal` | Host snapshot / apply keys (`number`, `issuedDate`, …) |
| `worker_registered_name` / `worker_display_name` drive name match | Admin opens **another** worker’s doc; wrong name = false `NAME_MISMATCH` |
| Persist `worker_id` from payload on the extraction row | Audit / training join |
| `extraction_status`: `completed` \| `needs_review` \| `failed` | Host review banner |
| `compliance.overall`: `pass` \| `review` \| `fail` + `name_match_score` | Host blocks silent verify on OCR fail |
| `issues[]` / `warnings[]` with `user_message` | Host `OcrReviewBanner` |
| Way 2: `extras.llm_assist` (no PII) when `use_llm: true` | Admin Enhance UI |
| `PATCH .../fields` merges corrections, appends corrections history, learns/RAG if enabled | Admin Submit training loop |
| `ALLOWED_FILE_HOSTS` includes `res.cloudinary.com` | Host only sends Cloudinary URLs |

### C. Optional but recommended (admin observability)

Add **optional** request fields (ignore if absent — keep worker clients working):

```json
{
  "caller_role": "admin",
  "caller_user_id": "<adminMongoId>"
}
```

If added:

- Log `caller_role` / `caller_user_id` in request logs **without** field values / full URLs.
- Do **not** use `caller_user_id` for name match — still use `worker_registered_name`.
- Store on extraction row if schema allows (nullable columns).

Host can start sending these later; OCR should accept them now (Pydantic extra ignore or explicit optional fields).

### D. Do **not** build in OCR

- No Mongo `DocumentIntelligenceReview`
- No admin JWT / RBAC
- No “apply to WorkerProfile”
- No separate `/admin/documents/process` unless you only alias the same handler (unnecessary — host already uses `/api/v1/documents/process`)

---

## Acceptance checklist (OCR side)

- [ ] `http://127.0.0.1:8001` reachable while SAASNDIS `npm run dev` backend is up
- [ ] `INTERNAL_API_KEY` matches host `OCR_INTERNAL_API_KEY`
- [ ] Process with **target** `worker_id` + name returns 200 + `document_id` + fields with confidence/source
- [ ] Process with `use_llm: true`, `force: true` returns `extras.llm_assist` when LLM enabled
- [ ] PATCH `/api/v1/documents/{id}/fields` with camelCase host keys succeeds
- [ ] Name match uses payload worker name (spot-check `NAME_MISMATCH` / `compliance.name_matches_worker`)
- [ ] Wrong API key → 401; unreachable service is the only remaining cause of host 503 network errors

---

## After OCR is healthy — SAASNDIS smoke

In the host app (admin logged in):

1. Worker Details → Certifications → open a cert with a Cloudinary doc
2. **Extract** → fields + review history appear (no 503)
3. Accept/correct fields → **Submit OCR review** → PATCH hits OCR; cert fields / compliance update on host

Host built doc: `SAASNDIS/docs/AECUSCARE_DOCUMENT_INTELLIGENCE_BUILT.md`

---

## Suggested OCR work order

1. Confirm server boot + key parity (fix 503).
2. Add/verify optional `caller_role` / `caller_user_id` on `ProcessDocumentRequest` + logging.
3. Regression: unit/integration tests that process stores `worker_id` and name-match uses `worker_registered_name`.
4. Confirm PATCH accepts host camelCase keys when `host_field_mode` was used.
5. Update OCR `docs/contract.md` with a short “Admin via host proxy” section (same endpoints; target worker in body).

Implement and verify in this OCR repo; do not change SAASNDIS unless the contract needs an additive field the host should start sending.
