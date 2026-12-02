# Paste into OCR Cursor window — Client Driving Licence alignment

**Copy everything below this line into the OCR project chat** (`/Users/sajankoirala/Documents/Sajan Python/OCR`).

---

## Mission

Align **client document** process with worker/admin contract for `drivers_licence` (Kenya DL / `kenya_dl`).  
SAASNDIS host now sends type-scoped `target_fields` and persists licence fields. OCR owns extraction quality; host owns Mongo + UI.

| Repo | Owns |
|------|------|
| **OCR (this folder)** | Classify, specialised extract, date roles, host projection, compliance, LLM gap-fill |
| **SAASNDIS host** | Client JWT, Cloudinary URL, `Driving_Licence` Mongo fields, review banner, save |

---

## What SAASNDIS host already changed (do not re-implement)

1. Client type enum: **`Driving_Licence`** → OCR slug `drivers_licence`.
2. Persist on save: `number`, `issuer`, `country`, `holderName`, `issuedAt`, `expiresAt`.
3. Process proxy **no longer** kitchen-sink `expandOcrTargetFields` for clients.
4. Type-scoped `target_fields` for `Driving_Licence` / `ID`:

```json
["licenseNo", "number", "issuer", "issuedDate", "expiryDate", "country"]
```

5. When client type is `Other` / unknown: host **omits** `expected_document_type`, `hinted_document_type`, and `certification_type_name` so `"Other"` does **not** alias to `training_certificate`.
6. Host UI maps `document_title_detected` + classified type → form; filters meta/`FIELD_MISSING` noise.

---

## Expected process body from host (Driving Licence)

```json
{
  "file_url": "https://res.cloudinary.com/.../licence.pdf",
  "external_document_id": "SAAS(Client Documents)/...",
  "worker_id": "<clientUserMongoId>",
  "worker_registered_name": "<client legal name>",
  "worker_display_name": "<client legal name>",
  "expected_document_type": "drivers_licence",
  "hinted_document_type": "drivers_licence",
  "certification_type_name": "Driving Licence",
  "target_fields": ["licenseNo", "number", "issuer", "issuedDate", "expiryDate", "country"],
  "locale": "en-AU",
  "force": true,
  "use_llm": true,
  "use_llm_rag": true,
  "compliance_profile": "aged_care",
  "caller_role": "client",
  "caller_user_id": "<clientUserMongoId>"
}
```

---

## What OCR should confirm / finish

### A. Host projection (critical)

| Requirement | Why |
|-------------|-----|
| Project **only** requested `target_fields` (+ safe aliases `number`↔`licenseNo`/`document_number`) | Stop DL number → `workerScreeningId` / `policeRefNo` bleed |
| Never invent missing host keys as empty required → spam `FIELD_MISSING` for insurance/degree/WWCC | Host banner stays clean |
| Keep internals in `extras.fields_internal` (`full_name`, `date_of_birth`, `national_id_number`, …) | Host maps `holderName` from `full_name` |

### B. Kenya DL dates (`matched_variant: kenya_dl`)

| Requirement | Why |
|-------------|-----|
| Assign roles correctly: DOB ≠ `issuedDate`; issue ≠ expiry | Host previously saw expiry=`27/02/2023` while `21/02/2026` sat in `extras.dates` with `role: "other"` |
| Put canonical `DD/MM/YYYY` in host `issuedDate` / `expiryDate` | Avoid `DATE_UNPARSEABLE` when value is already known |
| Prefer labelled bands (“DATE OF ISSUE” / “DATE OF EXPIRY”) over unsorted date lists | Matches card layout |
| Do **not** wipe good OCR dates when LLM repair rate-limits | Already partly fixed in OCR chat — keep regression tests |

### C. Issues / warnings UX copy

| Requirement | Why |
|-------------|-----|
| Skip meta in `issues[]`: `TEXT_SOURCE`, `PAGES`, raw `DATE_UNPARSEABLE` when dates are filled | Host filters some of this, but source of truth should be OCR |
| Dedupe `EXPIRED` vs `DOC_EXPIRED` (one fail message) | Host already drops duplicate `EXPIRED` |
| Soften certificate-only copy on ID docs (“upload a current **document**”) | Client audience |
| When no host hint was sent, **do not** invent `hinted_document_type: training_certificate` | Avoid false `HINT_MISMATCH` |

### D. Name match for clients

Host sends the **client** legal name in `worker_registered_name` / `worker_display_name` (same fields as worker contract).  
OCR should keep using those for `NAME_MISMATCH` — never invent a worker profile. Optional later: accept `subject_role: client` for message wording only.

### E. Optional future (not blocking)

- Per-page DPI escalate / multi-variant OCR for phone scans (already planned in OCR chat).
- `eng+swa` language pack when `country_profile=KE`.
- Typed crop bands for Kenya DL.

---

## Smoke checklist (OCR)

1. Process Kenya DL PDF with body above → `document_type: drivers_licence`, `host_field_mode: true`.
2. `fields.expiryDate` / `fields.issuedDate` filled with correct roles (not DOB as issue).
3. `fields.number` or `fields.licenseNo` = licence number; `issuer` = NTSA; `country` = Kenya.
4. No `workerScreeningId` / `policeRefNo` / `degree` envelopes unless requested.
5. `extras.fields_internal.full_name` = person name (not “Jamhuri Ya Kenya”).
6. Re-run with `force: true` after reload; dates survive LLM rate-limit.

---

## Out of scope for OCR

- Mongo `ClientProfile.documents[]` schema / save API
- React upload drawer / `Driving_Licence` enum
- Admin client verify UI polish

Those live only in SAASNDIS.
