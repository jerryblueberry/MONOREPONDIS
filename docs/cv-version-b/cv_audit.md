# CV audit — current CV against implementation

Audited CV: `docs/Sajan_Koirala_Full_Stack_Engineer_CV.docx` and `docs/Sajan_Koirala_CV_MID_FULLSTACK_AI.md` (the version written before this pass).

Evidence sources are listed in `technical_evidence.md`. Status values:

- **VERIFIED** — the implementation supports the claim
- **PARTIALLY VERIFIED** — the direction is right, the wording is broader than the code
- **UNVERIFIED** — no supporting implementation in the repositories that were available
- **OUTDATED** — the claim describes a design that is not the current code

No project source was modified.

## Repositories inspected

| Product | Path | Result |
|---|---|---|
| AecusCare | `SAASNDIS` | Inspected. This repo is the host app. The document-intelligence engine is a separate HTTP service and is not in this repo. |
| Yatra Himalaya | `Documents/Sajan Personal/Tourism_WebApp` | Inspected. RAG, CMS, and deployment config are in this repo. |
| WholesaleDAI | `Downloads/Wholesaledai`, `Downloads/wholesaledai-frontend`, `Downloads/dashboard-wholesale-dai`, recovered Expo app on the Desktop | Inspected. `Development/WholesaleDaiMobileApp` is an empty directory. |
| Hi-Tech Group Nepal | `Documents/Sajan Personal/UPVC/frontend` | Inspected. |
| Pet community app | Not on disk | **UNVERIFIED.** Omitted from Version B. |
| Amnil, Encodes | Not on disk | Employment lines kept from the existing CV. Implementation **UNVERIFIED**. |

`Development/LangChain` is an empty scaffold. It is not the Yatra assistant.

Git history for WholesaleDAI is a single transfer commit under `jerryblueberry <sajankoi46@gmail.com>`. That shows custody of the snapshot, not line-by-line authorship. The dashboard `package.json` credits `kabir0st`, which matches a commercial Next.js admin template. Version B describes the integrated product and does not claim the dashboard skin was written from scratch.

Yatra commits in the local repo run Oct 2025–Mar 2026 under the same author email. Hi-Tech commits start Aug 2026. Aecus, Wholesale, Amnil, and Encodes dates are carried from the existing CV. Wholesale’s 2024 start is not recoverable from the squashed git history.

## Claim by claim

### Summary and headline

| Claim | Status | What to do |
|---|---|---|
| Production web, mobile, ecommerce, and SaaS | VERIFIED | Keep. Four products support it. |
| React, Next.js, Node.js, Django | VERIFIED | Aecus is React + Vite, not Next.js. Next.js is Yatra, Hi-Tech, and the Wholesale dashboard. |
| Parametric Three.js studio at real scale | PARTIALLY VERIFIED | Geometry is generated in code at metre-scale presets per opening type. Quote width and height do not drive the mesh. Profiles are simplified extrusions, not factory CAD. |
| AI document processing and RAG | PARTIALLY VERIFIED | RAG is implemented in Yatra. Aecus integrates a document service and a human review workflow. The OCR/LLM models are not in the Aecus repo. |

### Skills that should leave or be narrowed

| Skill on the current CV | Status | Replacement |
|---|---|---|
| BullMQ, job queues | UNVERIFIED | No `bullmq` usage in Aecus or Wholesale. Aecus states in code that expiry email uses a Mongo outbox, not BullMQ. Wholesale has a broken Celery stub and no worker. |
| Socket.IO | OUTDATED | Wholesale realtime is Django Channels and a browser WebSocket. The storefront polls. No Socket.IO server. |
| AWS S3, IAM | UNVERIFIED | Media in Aecus goes through Cloudinary. No S3 or IAM configuration was found. |
| Vercel as a delivery skill | UNVERIFIED as production | Yatra production config is Docker Compose and Caddy. Aecus has a `vercel.json` wrapper; cron notes also mention a Render-style host. Do not list Vercel as a platform you operate. |
| PostgreSQL and Prisma on Aecus | UNVERIFIED for that job | Aecus data is MongoDB. Prisma and PostgreSQL are real on Yatra. PostgreSQL is real on Wholesale, via the Django ORM, not Prisma. |
| Docker on Aecus | UNVERIFIED for that job | No Dockerfile in SAASNDIS. Docker is real for Yatra and Wholesale. |

### Aecus Tech

| Claim | Status |
|---|---|
| Multi-role platform: worker, client, employer, admin | VERIFIED in `user-model.js` |
| React, Vite, Tailwind, TanStack Query, Zustand | VERIFIED |
| Python FastAPI document service | PARTIALLY VERIFIED | The Node client calls `POST {OCR_SERVER_URL}/api/v1/documents/process` with an internal API key. This repository does not contain that service, so “FastAPI” and the model stack inside it are not verified here. |
| LLM-assisted extraction | PARTIALLY VERIFIED | The host sends `use_llm` and `use_llm_rag` and renders `extras.llm_assist`, confidence, and source (`groq`, `local_llm`). Prompting and the model call are outside this repo. |
| Human review before profile update | PARTIALLY VERIFIED | True on the admin path: `accept` / `correct` / `reject` / `skip`, then `applyToProfile`. Worker and client flows pre-fill a form for the user to save. They do not use the admin review record. |
| Extracted suggestions kept apart from verified data | VERIFIED for the admin path | `DocumentIntelligenceReview.fieldSnapshot` vs `fieldDecisions`, then a later write onto the certificate. |
| Audit log | VERIFIED | `ocr_processed`, `ocr_review_submitted`, `ocr_fields_applied` |
| AWS, Nginx, SSL, media on the VPS | UNVERIFIED in this repo | Cloudinary uploads are implemented. Docker, Nginx, and EC2 are not. |
| Tourism chatbot delivered as part of this job | UNVERIFIED as Aecus work | Yatra is a separate repository. It is a project, not an Aecus bullet. |

Missing from the old CV, and now included because the code supports it:

- Google sign-in on the host app (token exchange, not Passport, even though Passport is an unused dependency).
- Certificate expiry orchestration with `CronLock` and a Mongo email outbox with backoff.
- Client organisation roles (`owner`, `manager`, `staff`, `viewer`) in addition to platform roles.
- The host never logs raw document field values in the OCR client.

Not claimed, because they are not in this repo: embeddings, a vector database, LangChain, or an in-process OCR engine. Legacy `demo-ocr` (Tesseract) and `demo-mindee` exist and are not the production path.

### Hi-Tech Group Nepal

| Claim | Status |
|---|---|
| Live site on Cloudflare Workers at hitechgroupnepal.com | VERIFIED (`wrangler.jsonc`, HTTP 200) |
| Parametric Three.js, no downloaded GLB | VERIFIED (`geometry.ts`, no `useGLTF`) |
| Opening animations, handle before leaf | VERIFIED in `UpvcUnit.tsx` for swing, slide, tilt-turn, fold, and fixed |
| Finish, hardware, and glazing configurator | VERIFIED | Opening type and dimensions are not user-editable on the product viewer. |
| On-demand rendering, device tiers, WebGL and reduced-motion fallbacks | VERIFIED |
| Catalogue, quote, gallery, guides, service areas, canonical SEO and JSON-LD | VERIFIED |
| Quote as a backend order | OUTDATED if read that way | The quote builder stores a draft locally and opens WhatsApp. The contact form’s submit is a timer, not an API. |

### WholesaleDAI

| Claim | Status |
|---|---|
| Django APIs and PostgreSQL | VERIFIED |
| React storefront | VERIFIED (Create React App, not Next.js) |
| Vendor dashboard | VERIFIED as a separate Next.js static export for seller and staff |
| Expo mobile app | VERIFIED in the recovered transfer repo, calling `api.wholesaledai.com`. Not present in the empty Development folder. |
| Shared catalog and order workflows | VERIFIED | Seller `b2b_status` on line items, staff `status` on the order. |
| Socket.IO notifications | OUTDATED | Channels consumer on `ws/global/`. Per-user push from the notification service was not found. Global alerts are pushed. The buyer site polls every 30 seconds. |
| Redis | VERIFIED for cache, JWT storage, and the channel layer |
| BullMQ background jobs | UNVERIFIED | Celery settings and `@celery_app.task` exist, but Celery is not installed, `celery_app` is not defined, and no worker is in Compose. |
| Nginx, SSL, VPS / EC2 | VERIFIED as deployment config and an EC2 runbook for `api.wholesaledai.com` | Version B does not repeat host addresses from that runbook. |
| AI features | UNVERIFIED | None in the application source. |

### Yatra Himalaya

The previous CV was directionally right and too thin.

| Claim | Status |
|---|---|
| Next.js site, admin CMS, live URL | VERIFIED |
| LangChain RAG | VERIFIED | `@langchain/groq`, prompt templates, runnable chains |
| Knowledge-grounded answers | VERIFIED | Generation receives retrieved chunks. Empty retrieval returns a fixed low-confidence reply. |
| Vector database, embeddings | The old CV did not claim these. They are implemented: Xenova `all-MiniLM-L6-v2` locally, pgvector in PostgreSQL, in-memory store for tests. | Safe to add. |
| LangGraph | UNVERIFIED as a library in the request path | `@langchain/langgraph` is installed. `graph.js` is a handwritten loop described as “LangGraph-style” and does not import `StateGraph`. Do not list LangGraph. |
| Deployed on Vercel | UNVERIFIED | Production compose file uses Caddy and `pgvector/pgvector:pg16`. |

Also implemented and now used carefully: follow-up query rewrite, reciprocal rank fusion of vector and keyword hits, a token-overlap diversity pass (not embedding MMR), Groq fallback on HTTP 429, rate-limit configuration, and a guided appointment flow. A cross-encoder reranker is config-off by default. Version B does not call that an evaluation platform.

### Pet community

Source repository still **UNVERIFIED** on disk. Candidate clarified the product: a final-year Expo social app for pet owners (wellbeing posts, interaction, share, chat, lost-and-found) with MongoDB `2dsphere` nearby-post filtering. Version B restores a short project block from that description and the earlier CV stack (Expo, Node.js, Express, MongoDB geospatial). Do not treat SAASNDIS care-profile `2dsphere` indexes as evidence for this app.

### Amnil and Encodes

UNVERIFIED against code. Dates and bullets are unchanged from the existing CV and kept short, as requested. They should be confirmed against your own memory before an interview. Nothing was added.

## What Version B changes

- Removes BullMQ, Socket.IO, S3, IAM, and Vercel.
- Stops attributing PostgreSQL, Prisma, Docker, and Next.js to the Aecus job.
- Describes the document pipeline as an integration plus human review, not as an in-repo model.
- Moves Yatra out of the Aecus job and describes the retrieval path that is actually in `Tourism_WebApp`.
- Rewrites Wholesale realtime and background processing to match Channels, Redis, polling, and Docker on EC2.
- Narrows the Three.js claim to generated geometry, preset scale, and visual configuration.
- Drops the pet project.
- Adds the expiry outbox, because it is a real concurrency control and it was missing.
