# Demo on this Mac via Cloudflare tunnel

Share the frontend, API and OCR from a laptop (no paid VPS) until production hosting is chosen.

```
browser -> https://<random>.trycloudflare.com -> cloudflared
              -> vite preview :4173  (static build in frontend/dist-demo)
                   '-> /api -> demo backend :8100 -> OCR 127.0.0.1:8001 (never public)
```

Only the web origin is public. `/api` is proxied same-origin, so cookies stay first-party and CORS is not involved for browsers. OCR is only reachable by the backend on loopback.

## Run

```bash
bash scripts/demo-share.sh            # foreground; prints + copies the link; Ctrl+C stops it
bash scripts/demo-autostart.sh install   # start at every login (macOS LaunchAgent)
bash scripts/demo-autostart.sh url|status|logs|restart|uninstall
```

Logs, PID state and the current link live in `~/Library/Logs/saasndis-demo/` (`url.txt`).

## Auto-start permission (one time)

The repo lives under `~/Documents`, which macOS protects from background jobs. `install` detects this and prints the fix: **System Settings > Privacy & Security > Full Disk Access > add `/bin/bash`**, then re-run `install`. Moving the repo outside `~/Documents` also avoids it.

Docker Desktop must start at login (Settings > General) because OCR needs its Postgres container; `OCR_DIR/scripts/run-local.sh` starts the container when needed.

## Behaviour and limits

- Quick-tunnel links change on every start. A new link is shown in a macOS notification and copied to the clipboard.
- The Mac must be awake (`caffeinate` is held while running), on AC power and online. Closing the lid sleeps it; it resumes on wake and the supervisor/launchd restarts anything that died.
- Google sign-in needs a fixed authorised origin, so use email login on quick-tunnel links.
- The demo uses the same MongoDB Atlas database as dev: use seeded demo accounts only (`E2E_PASSWORD` is required by `npm run seed:ops` and the Playwright fixtures; it is never committed).
- `/api/v1/health` returns 503 when it reports `degraded` (error-rate based); the launcher treats any API answer as "up".

## Stable link (when you have a Cloudflare domain)

```bash
cloudflared tunnel login
cloudflared tunnel create saasndis-demo
cloudflared tunnel route dns saasndis-demo demo.example.com
mkdir -p ~/.config && cat > ~/.config/saasndis-demo.env <<'EOF'
CF_TUNNEL_NAME=saasndis-demo
CF_TUNNEL_HOSTNAME=demo.example.com
EOF
bash scripts/demo-autostart.sh restart
```

That config lives outside the repo. For Google sign-in, add `https://demo.example.com` to the OAuth client's authorised origins.

## Moving to production later

Replace the tunnel with real hosting: frontend as static assets (set `VITE_API_URL`), API on a Node host with `NODE_ENV=production`, `FRONTEND_URL` set to the real origin (also used for CORS), and OCR deployed privately with a strong `INTERNAL_API_KEY`. See `docs/AECUSCARE_PHASED_ROADMAP.md`.
