# Demo on this Mac: nginx + Cloudflare quick tunnel

Share the whole system (frontend, API and OCR) with reviewers through one random HTTPS link, from this Mac, with no VPS. Use it until the product is deployed to a dedicated host.

```
browser -> https://<random>.trycloudflare.com -> cloudflared -> nginx 127.0.0.1:8088
             |- static build  (frontend/dist-demo, gzip, immutable asset caching, SPA fallback)
             '- /api  -> demo backend :8100 -> OCR 127.0.0.1:8001 (loopback only, never public)
```

Only the web origin is public. `/api` is same-origin through nginx, so cookies stay first-party and the browser never needs CORS. OCR has no public route; the backend calls it server-side.

## Commands

```bash
scripts/demo.sh up        # start OCR (if needed), API, nginx, tunnel; prints and copies the link
scripts/demo.sh down      # quit everything it started; the link dies
scripts/demo.sh restart   # down + up  -> a NEW random link
scripts/demo.sh status    # what is up + the current link
scripts/demo.sh url       # print the current link
scripts/demo.sh logs      # follow logs
```

Short form from any folder: `ndis-demo up|down|restart|status|url|logs` (a symlink in `~/bin`; recreate with `ln -sf "$PWD/scripts/demo.sh" ~/bin/ndis-demo`).

A new link can take up to ~2 minutes to resolve (new hostname DNS). `up` waits until the link works.

## Requirements

- `brew install cloudflared nginx` (nginx runs as a private, per-run instance: no root, no system service).
- Docker running for OCR's Postgres (OrbStack or Docker Desktop); OCR starts through its own `scripts/run-local.sh` when port 8001 is closed. See the OCR repo's `docs/LOCAL_RUN.md`.
- `backend/.env` present. The demo API runs on its own port (8100), so your dev servers on 5173/8000 are untouched.

## What nginx adds (best practice)

- gzip for JS/CSS/JSON, long-lived immutable caching for hashed `/assets/`, `no-cache` on the app shell so a new build is picked up.
- SPA fallback for deep links, `client_max_body_size 25m` for document uploads, 120s proxy timeouts for slow OCR.
- Security headers (`nosniff`, `Referrer-Policy`, `X-Frame-Options`, `noindex`).
- Config lives in `deploy/nginx/` and is rendered per run into `~/Library/Logs/saasndis-demo/run/`.

## Behaviour and limits

- Quick-tunnel links change on every start and have no uptime guarantee. The Mac must stay awake (`caffeinate` is held while running), powered and online. Closing the lid sleeps it.
- Anyone with the link can reach the login page. Share it only with reviewers and run `down` when finished.
- Google sign-in needs a fixed authorised origin, so use email login on quick-tunnel links.
- The demo uses the same MongoDB Atlas database as dev: use seeded demo accounts only (`E2E_PASSWORD` is required by `npm run seed:ops` and the Playwright fixtures; it is never committed).
- `/api/v1/health` returns 503 when it reports `degraded` (error-rate based); the launcher treats any API answer as "up".

## Stable link later (needs a domain on Cloudflare)

The connected Cloudflare account currently has no zones (domains), so a named tunnel with a fixed hostname is not possible yet. Once a domain is added:

```bash
cloudflared tunnel login
cloudflared tunnel create saasndis-demo
cloudflared tunnel route dns saasndis-demo demo.example.com
mkdir -p ~/.config && cat > ~/.config/saasndis-demo.env <<'EOF'
CF_TUNNEL_NAME=saasndis-demo
CF_TUNNEL_HOSTNAME=demo.example.com
EOF
scripts/demo.sh restart
```

That config lives outside the repo. For Google sign-in, add `https://demo.example.com` to the OAuth client's authorised origins.

## Moving to production later

Replace the tunnel with real hosting: frontend as static assets (`VITE_API_URL`), API on a Node host with `NODE_ENV=production` and `FRONTEND_URL` set to the real origin (also used for CORS), nginx or a platform router in front (the same `deploy/nginx` rules apply), and OCR deployed privately with a strong `INTERNAL_API_KEY`. See `docs/AECUSCARE_PHASED_ROADMAP.md`.
