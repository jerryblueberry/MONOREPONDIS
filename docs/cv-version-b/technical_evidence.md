# Technical evidence for CV Version B

Read-only inspection. Paths are absolute. Claims in `cv_version_b.md` are limited to what is listed here.

## AecusCare — `SAASNDIS`

Host application. The document-intelligence process itself is not in this repository.

**Stack.** React 18 and Vite (`frontend/package.json`, `frontend/src/main.jsx`). Tailwind v4. TanStack Query and Zustand are imported from the app entry and stores such as `frontend/src/stores/useOnboardingStore.js`. Most UI code is JavaScript. TypeScript is limited to shared UI components and Playwright tests. Backend is Express 4 and Mongoose (`backend/index.js`, `backend/models/`).

**Access.** Platform roles `worker`, `client`, `employer`, `admin` in `backend/models/user-model.js`. `restrictTo` in `backend/middlewares/authMiddleware.js`. JWT access and refresh in `backend/services/tokenService.js`. Google sign-in exchanges a token in `backend/controllers/auth-controller.js`. Client organisations also have `owner`, `manager`, `staff`, and `viewer` on `backend/models/client-profile-model.js`.

**Document workflow.** `backend/services/ocr/ocrClient.js` POSTs to `{OCR_SERVER_URL}/api/v1/documents/process` with `X-API-Key`, and can PATCH reviewed fields back. The worker proxy builds `file_url`, expected document type, worker name, `use_llm`, and `use_llm_rag` in `backend/controllers/document-ocr-controller.js`. The client does not log field values.

Admin review lives in `backend/services/documentIntelligenceReviewService.js` and `backend/models/Platform/document-intelligence-review-model.js`. Extraction is stored as `fieldSnapshot`. A person chooses `accept`, `correct`, `reject`, or `skip`. Only accept and correct are written onto the certificate when `applyToProfile` is set. Audit actions are `ocr_processed`, `ocr_review_submitted`, and `ocr_fields_applied`.

The UI reads `extras.llm_assist`, confidence, and sources including `groq` and `local_llm` in `frontend/src/lib/documentOcr/ocrReview.js`. There is no LangChain, embedding, or vector-store code in this repo. `backend/demo-ocr` and `backend/demo-mindee` are demos, not the production call.

**Async work.** No BullMQ, Redis, or Socket.IO in application code. `backend/services/notificationOutboxService.js` claims outbox rows with `findOneAndUpdate` and retries on a backoff. `backend/models/Platform/cron-lock-model.js` stops overlapping runs. Routes are HTTP endpoints in `backend/routes/cron-routes.js`, not an in-process scheduler. Tests: `backend/tests/documentExpiry.test.js`. There is no OCR test suite.

**Delivery in this repo.** Cloudinary uploads. `backend/vercel.json` can wrap the Express app. No Dockerfile, Nginx config, or EC2/S3/IAM definitions. Do not describe this job as an AWS or Docker deployment.

## Yatra Himalaya — `Tourism_WebApp`

pnpm monorepo. Next.js frontend, Express API, Prisma, PostgreSQL. Local commits run Oct 2025–Mar 2026. Remote: `github.com/jerryblueberry/MONOREPO-TOURISM`.

**Ingestion.** `backend/scripts/ingest-chatbot.js` and `backend/src/modules/chatbot/ingest/pipeline.js` load CMS entities through Prisma loaders (treks, tours, blog, company, and related records), split them, and embed them.

**Embeddings and store.** `backend/src/modules/chatbot/embeddings.js` runs Xenova `all-MiniLM-L6-v2` locally (384 dimensions in `config.js`). Groq is not used for embeddings. `stores/pgvectorStore.js` is the production store. `memoryStore.js` is the fallback. Config key `CHATBOT_VECTOR_BACKEND` defaults to `pgvector`.

**Retrieval.** `retrieval/retriever.js` rewrites a follow-up into a standalone query, embeds it, runs vector search and keyword search, and fuses them with reciprocal rank fusion in `retrieval/rrf.js`. A later diversity pass compares token overlap. It is not an embedding-based cross-encoder. `CHATBOT_RERANK` defaults to false.

**Generation.** `llm.js` uses `@langchain/groq` and retries with a fallback model on rate limit or 5xx. `generation/generate.js` validates a JSON shape (answer, sources, confidence, follow-ups) and, when no chunks come back, returns a fixed low-confidence answer. `guardrails.js` wraps retrieved text before it is placed in the prompt.

**Appointment path.** `rag.js` sends booking turns to `agent/appointmentFlow.js`. `agent/graph.js` is a handwritten loop. The file comment says “LangGraph-style”. The package `@langchain/langgraph` is installed and is not imported by that file. Default `CHATBOT_MODE` is `rag`.

**Product surface.** Public chat widget: `frontend/src/components/chat/ChatWidget.js`. Admin routes under `frontend/src/app/admin/`. Schema: `backend/prisma/schema.prisma`. Production compose: `docker-compose.prod.yml` (Caddy and the pgvector Postgres image).

This is application RAG. It is not model training.

## WholesaleDAI

**Backend.** `Downloads/Wholesaledai/backend`. Django 5.1, Django REST Framework, PostgreSQL (`src/core/settings/connections.py`, `docker-compose.yml`). Buyer and seller are `user_type` values on `src/system/models/user.py`, plus Django staff. Catalog models are under `src/inventory/models/`. Orders and seller line status are under `src/orders/`.

**Clients.** Storefront: `Downloads/wholesaledai-frontend` (React, Create React App). Dashboard: `Downloads/dashboard-wholesale-dai` (Next.js static export). Expo app: `Desktop/WholesaleDaiMobileApp_RECOVERED/mobileApp`, default API host `https://api.wholesaledai.com`. `Development/WholesaleDaiMobileApp` contains no source. Local git for these trees is one transfer commit, so it does not prove every file was written by one person. Dashboard `package.json` author is `kabir0st`.

**Realtime.** `src/core/asgi.py`, `src/core/routing.py` (`ws/global/`), `src/core/consumers/`. Redis is the cache, the JWT store, and the Channels layer. Dashboard client: `dashboard-wholesale-dai/src/utils/notification-client.js` (native WebSocket, not Socket.IO). Storefront `useBuyerNotifications.js` polls. No BullMQ. `src/core/tasks.py` references Celery, Celery is not in `requirements.txt`, and Compose does not run a worker.

**Delivery.** `docker-compose.yml` runs Postgres, Redis, and Daphne. Nginx samples and an EC2 runbook in the backend tree describe HTTPS for `api.wholesaledai.com`. Version B cites that deployment and does not copy host addresses from the runbook. No application LLM code.

## Hi-Tech Group Nepal — `UPVC/frontend`

Next.js 16, TypeScript, Tailwind v4, Three.js, React Three Fiber, GSAP, Framer Motion. Deployed with OpenNext on Cloudflare. Worker name `hitech-upvc`. Site URL `https://www.hitechgroupnepal.com` in `wrangler.jsonc`.

**Geometry.** `components/three/geometry.ts` builds frames with `THREE.ExtrudeGeometry`. Specs in metres live in `lib/upvc3d.ts` (`casement`, `sliding`, `tilt-turn`, `folding`, `french`, `hinged`, `fixed`). No GLB or GLTF loader in app source.

**Motion and configuration.** `components/three/UpvcUnit.tsx` moves the lever before the swinging leaf. Slide, tilt-then-turn, and fold are separate rigs. `components/products/UpvcConfigurator.tsx` changes finish, hardware, and glazing on that model. It does not take custom millimetre sizes. `components/quote/QuoteBuilder.tsx` builds a message and opens WhatsApp. `components/ui/ContactForm.tsx` does not post to a server.

**Performance and SEO.** `components/three/UpvcStage.tsx` uses `frameloop="demand"`. `components/three/quality.ts` picks a device tier. Low tier home sequences are pre-rendered. `hooks.ts` checks WebGL and reduced motion. Canonical metadata, JSON-LD, sitemap, and robots are implemented in `lib/seo.ts`, `lib/schema.ts`, `app/sitemap.ts`, and `app/robots.ts`. Content is static JSON via `lib/getData.ts`. There is no product database.

## Pet community (final-year project)

No local repository found under Documents, Desktop, Development, or Downloads. Product description provided by the candidate for Version B:

- Social mobile app for pet owners
- Wellbeing posts, interaction, share, and chat
- Lost-and-found posts
- Nearby post filtering with MongoDB geospatial (`2dsphere`)

Stack carried from the earlier CV and that description: Expo, React Native, Node.js, Express, MongoDB geospatial. SAASNDIS also has `2dsphere` indexes on care profiles and jobs; those belong to AecusCare, not this project.

## Not used as CV evidence

- Amnil Technologies and Encodes Technologies: no local code. Bullets stay as previously written.
- `Development/LangChain`: empty directories, not a product.
