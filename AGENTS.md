# Agent guide — SAASNDIS

Marketplace-plus NDIS care SaaS (`frontend/` React + `backend/` Express/Mongo). No BullMQ, no multi-tenant `organisationId`.

## System docs (shareable)

| Need | Document |
|------|----------|
| Architecture + E2E role flows | [`docs/AECUSCARE_SYSTEM_ARCHITECTURE_AND_E2E.md`](docs/AECUSCARE_SYSTEM_ARCHITECTURE_AND_E2E.md) |
| Short product map | [`docs/system-overview.md`](docs/system-overview.md) |
| Gaps / roadmap | [`docs/AECUSCARE_GAP_ANALYSIS.md`](docs/AECUSCARE_GAP_ANALYSIS.md), [`docs/AECUSCARE_PHASED_ROADMAP.md`](docs/AECUSCARE_PHASED_ROADMAP.md) |

## Use these first

| Need | Source |
|------|--------|
| Tooling / subagent choice | Rule `fullstack-agent-workflow` + skill `/fullstack-agent-workflow` |
| Express routes | `/express-api-route` |
| Mongoose models / outbox | `/mongo-model` |
| Document expiry system | `/document-expiry` |
| Document OCR / Enhance with AI | `/document-ocr` |
| Central rostering | `/rostering` |
| Admin users directory | `/admin-user-directory` |
| UI / Paubha | `/frontend-design` + frontend rules |
| Privacy | Rule `ndis-privacy` (always on) |

## Slash commands

- `/explore-feature` — map touchpoints before coding
- `/ship-check` — release readiness pass

## MCP (project `.cursor/mcp.json`)

- **mongodb** — reads `MONGO_URI` from `backend/.env` (prefer staging)
- **context7** — current library docs

Also keep marketplace plugins enabled: **Playwright**, **GitHub**, **MongoDB**, **Context7**, **Sentry** (optional OAuth), **Docker**, **Compound Engineering**.

## Hooks

Destructive shell and Mongo write MCP calls ask for approval (see `.cursor/hooks.json`).
