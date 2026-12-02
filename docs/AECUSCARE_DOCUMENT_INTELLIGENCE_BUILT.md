# AecusCare — Document Intelligence (what we built)

**Status:** Implemented (Phase 1 admin governance)  
**Date:** 2026-11-23  
**Audience:** Product, ops, engineers sharing current OCR/admin review behaviour

This replaces the Phase 1 planning pack. It describes **what ships in this repo today**.

---

## 1. Boundaries (unchanged)

| System | Owns |
|--------|------|
| **OCR FastAPI** (`Sajan Python/OCR`) | Download, OCR, classify, extract, Postgres `document_extractions`, `PATCH /documents/{id}/fields` for training |
| **Host (this repo)** | Auth, Cloudinary URLs, WorkerProfile, admin UI, Mongo `DocumentIntelligenceReview`, AuditLog, eligibility |

- **No OCR processing in SAASNDIS.** Same pattern as worker CV/cert extract: Node only builds payload + calls `ocrClient.processDocument` → Python `:8001`.
- Worker: `POST /api/v1/documents/process` → OCR. Admin: `POST /api/v1/admin/workers/:workerId/documents/process` → **same OCR endpoint**.
- **Admin always `use_llm: true` + `use_llm_rag: true`** (cleaner ops path). **Extract** keeps cache (`force: false`); **Enhance with AI** forces a fresh run (`force: true`). FE uses shared `buildOcrProcessPayload`.
- Body carries **target** `worker_id` / `worker_display_name`; optional `caller_role: admin` / `caller_user_id` for OCR logs only.
- Browser never holds `OCR_INTERNAL_API_KEY`.
- Cloudinary remains file storage; OCR Postgres stays extraction storage.
- Confirmed business values live on **Mongo WorkerProfile** after human confirm.

---

## 2. Three-state model

| Axis | Where | Meaning |
|------|-------|---------|
| **Extraction** | OCR + `DocumentIntelligenceReview.extractionStatus` | Machine output (`completed` / `needs_review` / `failed`) |
| **Human review** | `humanReviewStatus` + `fieldDecisions` | Admin accept / correct / reject / skip / dismiss |
| **Compliance** | Cert `verificationStatus` (+ optional `verificationAxis`) | Pending / Verified / Rejected / expiry states |

OCR compliance hints (`complianceFromOcr`) inform the admin; they do **not** auto-verify the worker.

---

## 3. Admin flow (built)

```text
Admin → Worker Details → Certifications
  → open cert / other cert drawer
  → select document URL owned by that worker
  → Extract (OCR-only) or Enhance with AI
  → Node enriches TARGET worker_id + registered name
  → OCR process → Mongo DocumentIntelligenceReview (snapshot)
  → field table (confidence / provenance / decisions)
  → Submit OCR review
      → PATCH OCR fields (training)
      → optional apply → WorkerProfile cert fields
      → optional compliance Verified/Rejected
      → eligibilitySummary refresh
      → AuditLog ocr_*
```

**URL ownership:** process rejects file URLs not present on that worker’s certifications, otherCertifications, CV, or DocumentTracking.

---

## 4. APIs (admin)

| Method | Path | Role |
|--------|------|------|
| `POST` | `/api/v1/admin/workers/:workerId/documents/process` | Run extract for **target** worker |
| `GET` | `/api/v1/admin/workers/:workerId/document-reviews` | Review history |
| `GET` | `/api/v1/admin/document-reviews/:reviewId` | Single review |
| `POST` | `/api/v1/admin/document-reviews/:reviewId/submit` | Field decisions + apply + compliance |

Controller: `backend/controllers/admin-document-intelligence-controller.js`  
Service: `backend/services/documentIntelligenceReviewService.js`  
OCR client: `backend/services/ocr/ocrClient.js` (`processDocument`, `patchDocumentFields`)

`GET /api/v1/admin/workers/:workerId` now returns:

- `certifications[]` (incl. `lastOcr*`)
- `otherCertifications[]` (incl. `lastOcr*`)
- `documentTracking.documents[]`

---

## 5. Mongo model

**Collection / model:** `DocumentIntelligenceReview`  
`backend/models/Platform/document-intelligence-review-model.js`

Stores: worker pointers, Cloudinary `documentRef` + URL hash, OCR `document_id`, field snapshot (value / confidence / source), human decisions, compliance applied, enhance-with-AI flag, patch sync time.

Cert / otherCert subdocs carry lightweight pointers: `lastOcrReviewId`, `lastOcrDocumentId`, `lastOcrAt`.

**AuditLog actions:** `ocr_processed`, `ocr_review_submitted`, `ocr_fields_applied`.

---

## 6. Frontend (admin)

| Piece | Path |
|-------|------|
| API client | `frontend/src/api/adminDocumentIntelligence.js` |
| Field review table | `frontend/src/components/documentOcr/AdminOcrFieldReviewTable.jsx` |
| Review drawer | `frontend/src/components/workerDetails/AdminCertificationReviewDrawer.jsx` |
| Certs + other + tracking tab | `frontend/src/components/workerDetails/WorkerDetailTabContent.jsx` |
| Wiring (workerId, refetch) | `frontend/src/pages/AdminPages/WorkerDetails/WorkerDetails.jsx` |

Worker Details **Certifications** tab shows mandatory certs, other certifications, and DocumentTracking uploads. Opening a cert runs Extract / Enhance, field-level review, submit, and history. User Detail embeds the same Worker Details shell when the account is a worker.

---

## 7. Acceptance checklist (smoke)

1. Admin opens a worker with Cloudinary cert docs → Extract returns fields + creates a review row.
2. Enhance with AI sets `enhanceWithAi` and may surface `llmAssist`.
3. Foreign Cloudinary URL → `403` not owned.
4. Accept/correct fields + Submit → profile updates (when apply on) + OCR PATCH attempted.
5. Verified/Rejected updates cert compliance; rejection requires reason; OCR-fail + Verified requires notes.
6. Eligibility cache refreshes after verify / applied fields.
7. Other certifications + DocumentTracking visible on the Certifications tab.
8. AuditLog shows `ocr_*` for the worker subject.

---

## 8. Out of scope (still later)

- Client / care-document OCR governance
- Multi-tenant provider isolation
- Replacing worker self-serve OCR UX
- Full PRODA / claims submission

Broader product phasing remains in [AECUSCARE_PHASED_ROADMAP.md](./AECUSCARE_PHASED_ROADMAP.md).
