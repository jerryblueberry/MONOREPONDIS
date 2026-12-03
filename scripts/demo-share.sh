#!/usr/bin/env bash
# Share the local stack (frontend + API + OCR) through ONE Cloudflare tunnel, fronted by nginx.
#
#   browser -> https://<random>.trycloudflare.com -> cloudflared -> nginx (127.0.0.1:8088)
#                                                                    |- static build (frontend/dist-demo)
#                                                                    '- /api -> demo backend (:8100) -> OCR (:8001, loopback only)
#
# Only the web origin is public. The API and OCR stay on localhost; the backend
# reaches OCR server-side, so OCR never needs a public URL.
#
# Normally run through the control script:   scripts/demo.sh up | down | restart | status | url | logs
# Foreground (Ctrl+C stops everything):      bash scripts/demo-share.sh
#
# Optional config (kept OUTSIDE the repo): ~/.config/saasndis-demo.env
#   CF_TUNNEL_NAME=saasndis-demo            # named tunnel (stable URL; needs a Cloudflare domain)
#   CF_TUNNEL_HOSTNAME=demo.example.com     # hostname routed to that tunnel
#   OCR_DIR=/path/to/OCR  DEMO_API_PORT=8100  REBUILD=1  SKIP_BUILD=1
set -euo pipefail

CONFIG_FILE="${DEMO_CONFIG_FILE:-$HOME/.config/saasndis-demo.env}"
# shellcheck disable=SC1090
[ -f "$CONFIG_FILE" ] && . "$CONFIG_FILE"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="${DEMO_LOG_DIR:-$HOME/Library/Logs/saasndis-demo}"
RUN_DIR="$LOG_DIR/run"
API_PORT="${DEMO_API_PORT:-8100}"
WEB_PORT="${DEMO_WEB_PORT:-8088}"
OCR_PORT=8001
OCR_DIR="${OCR_DIR:-$HOME/Documents/Sajan Python/OCR}"
DEMO_DIST="dist-demo"
STARTED_PIDS=""

mkdir -p "$LOG_DIR" "$RUN_DIR/tmp"
# Keep logs bounded: truncate anything over ~5 MB from a previous run.
for f in "$LOG_DIR"/*.log "$RUN_DIR"/*.log; do
  # BSD stat (macOS) and GNU stat (Linux) differ
  [ -f "$f" ] && [ "$(stat -c %s "$f" 2>/dev/null || stat -f %z "$f")" -gt 5242880 ] && : >"$f"
done

log() { printf '[demo %s] %s\n' "$(date +%H:%M:%S)" "$*"; }
fail() { printf '[demo %s] ERROR: %s\n' "$(date +%H:%M:%S)" "$*" >&2; exit 1; }
notify() { osascript -e "display notification \"$1\" with title \"SAASNDIS demo\"" >/dev/null 2>&1 || true; }

port_open() { nc -z 127.0.0.1 "$1" >/dev/null 2>&1; }

wait_for_port() {
  local name="$1" port="$2" tries="${3:-40}"
  for _ in $(seq 1 "$tries"); do
    port_open "$port" && return 0
    sleep 1
  done
  fail "$name did not open :$port. See logs in $LOG_DIR"
}

cleanup() {
  trap - EXIT INT TERM
  log "Stopping demo processes..."
  rm -f "$LOG_DIR/url.txt"   # the link is dead once the tunnel stops
  for pid in $STARTED_PIDS; do kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
  # Exit now: otherwise the supervisor loop resumes and reports the stopped tunnel as a failure.
  exit 0
}
trap cleanup EXIT INT TERM

# --- preflight --------------------------------------------------------------
command -v cloudflared >/dev/null || fail "cloudflared missing. Install: brew install cloudflared"
command -v nginx >/dev/null || fail "nginx missing. Install: brew install nginx"
command -v node >/dev/null || fail "node missing from PATH ($PATH)"
for entry in "API:$API_PORT" "web:$WEB_PORT"; do
  port_open "${entry##*:}" && fail "${entry%%:*} port ${entry##*:} is busy. Run 'scripts/demo.sh down' or: lsof -nP -iTCP:${entry##*:} -sTCP:LISTEN"
done
[ -f "$ROOT/backend/.env" ] || fail "backend/.env missing (copy backend/.env.example)"
rm -f "$LOG_DIR/url.txt"

# --- keep the host awake while the demo runs (macOS only) ---------------------
if command -v caffeinate >/dev/null 2>&1; then
  caffeinate -i -s -w $$ >/dev/null 2>&1 &
  STARTED_PIDS="$STARTED_PIDS $!"
fi

# --- OCR: reuse if up, else start via the OCR repo's own runner ---------------
if port_open "$OCR_PORT"; then
  log "OCR already running on :$OCR_PORT (reusing)"
else
  if [ -x "$OCR_DIR/scripts/run-local.sh" ]; then
    log "Starting OCR via $OCR_DIR/scripts/run-local.sh"
    (cd "$OCR_DIR" && exec ./scripts/run-local.sh >"$LOG_DIR/ocr.log" 2>&1 </dev/null) &
  elif [ -x "$OCR_DIR/.venv/bin/uvicorn" ]; then
    log "Starting OCR (fallback uvicorn)"
    (cd "$OCR_DIR" && exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port "$OCR_PORT" >"$LOG_DIR/ocr.log" 2>&1 </dev/null) &
  else
    fail "OCR is not running and was not found at $OCR_DIR (set OCR_DIR)"
  fi
  STARTED_PIDS="$STARTED_PIDS $!"
  wait_for_port "OCR" "$OCR_PORT" 240
fi

# --- frontend: dedicated same-origin build (never clobbers frontend/dist) -----
FRONT="$ROOT/frontend"
stale_build() {
  [ ! -f "$FRONT/$DEMO_DIST/index.html" ] && return 0
  [ -n "$(find "$FRONT/src" "$FRONT/index.html" "$FRONT/package.json" "$FRONT/vite.config.js" \
    -newer "$FRONT/$DEMO_DIST/index.html" -print -quit 2>/dev/null)" ]
}
if [ "${SKIP_BUILD:-0}" = "1" ] && [ -f "$FRONT/$DEMO_DIST/index.html" ]; then
  log "Skipping build (SKIP_BUILD=1)"
elif [ "${REBUILD:-0}" = "1" ] || stale_build; then
  log "Building frontend into $DEMO_DIST (API base = /api/v1)"
  (cd "$FRONT" && VITE_API_URL=/api/v1 VITE_API_BASE_URL=/api/v1 \
    npm run build -- --outDir "$DEMO_DIST" --emptyOutDir >"$LOG_DIR/build.log" 2>&1) \
    || fail "Frontend build failed. See $LOG_DIR/build.log"
else
  log "Frontend build is up to date"
fi

# --- nginx: render config for this run, validate, start ------------------------
log "Starting nginx on 127.0.0.1:$WEB_PORT"
MIME_TYPES="$(brew --prefix 2>/dev/null || echo /opt/homebrew)/etc/nginx/mime.types"
[ -f "$MIME_TYPES" ] || MIME_TYPES="/usr/local/etc/nginx/mime.types"
[ -f "$MIME_TYPES" ] || fail "nginx mime.types not found"
sed -e "s#__RUN_DIR__#$RUN_DIR#g" \
    -e "s#__MIME_TYPES__#$MIME_TYPES#g" \
    -e "s#__WEB_PORT__#$WEB_PORT#g" \
    -e "s#__API_PORT__#$API_PORT#g" \
    -e "s#__DIST_DIR__#$FRONT/$DEMO_DIST#g" \
    -e "s#__SNIPPETS__#$ROOT/deploy/nginx#g" \
    "$ROOT/deploy/nginx/demo.conf.template" >"$RUN_DIR/nginx.conf"
nginx -t -c "$RUN_DIR/nginx.conf" -p "$RUN_DIR/" >"$LOG_DIR/nginx-test.log" 2>&1 \
  || fail "nginx config invalid. See $LOG_DIR/nginx-test.log"

# --- tunnel first: the backend needs the public URL for CORS and email links ---
if [ -n "${CF_TUNNEL_NAME:-}" ] && [ -n "${CF_TUNNEL_HOSTNAME:-}" ]; then
  log "Starting named tunnel $CF_TUNNEL_NAME -> https://$CF_TUNNEL_HOSTNAME"
  cloudflared tunnel --no-autoupdate --protocol http2 run --url "http://127.0.0.1:$WEB_PORT" "$CF_TUNNEL_NAME" \
    >"$LOG_DIR/tunnel.log" 2>&1 </dev/null &
  TUNNEL_PID=$!
  PUBLIC_URL="https://$CF_TUNNEL_HOSTNAME"
else
  log "Opening Cloudflare quick tunnel -> http://127.0.0.1:$WEB_PORT"
  cloudflared tunnel --no-autoupdate --protocol http2 --url "http://127.0.0.1:$WEB_PORT" \
    >"$LOG_DIR/tunnel.log" 2>&1 </dev/null &
  TUNNEL_PID=$!
  PUBLIC_URL=""
  for _ in $(seq 1 45); do
    PUBLIC_URL="$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG_DIR/tunnel.log" | head -1 || true)"
    [ -n "$PUBLIC_URL" ] && break
    kill -0 "$TUNNEL_PID" 2>/dev/null || fail "cloudflared exited. See $LOG_DIR/tunnel.log"
    sleep 1
  done
  [ -n "$PUBLIC_URL" ] || fail "No tunnel URL after 45s. See $LOG_DIR/tunnel.log"
fi
STARTED_PIDS="$STARTED_PIDS $TUNNEL_PID"

# --- demo backend on its own port; a dev backend on :8000 is untouched --------
log "Starting demo API on :$API_PORT"
(cd "$ROOT/backend" && PORT="$API_PORT" FRONTEND_URL="$PUBLIC_URL" BACKEND_URL="$PUBLIC_URL" COOKIE_SAMESITE=lax \
  exec node index.js >"$LOG_DIR/api.log" 2>&1 </dev/null) &
API_PID=$!
STARTED_PIDS="$STARTED_PIDS $API_PID"
wait_for_port "API" "$API_PORT" 60

# --- nginx serves the build and proxies /api ----------------------------------
(exec nginx -c "$RUN_DIR/nginx.conf" -p "$RUN_DIR/" >"$LOG_DIR/nginx.log" 2>&1 </dev/null) &
WEB_PID=$!
STARTED_PIDS="$STARTED_PIDS $WEB_PID"
wait_for_port "nginx" "$WEB_PORT" 30

# --- verify through the public URL (new hostnames can take a few seconds) ---
log "Verifying $PUBLIC_URL (DNS for a new link can take up to ~2 min) ..."
HEALTH_OK=0
for _ in $(seq 1 30); do
  # Liveness, not health: the site must serve and the API must answer. /api/v1/health returns 503
  # when it reports "degraded" (error-rate based), which still proves the API is reachable.
  web_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 6 "$PUBLIC_URL/" || true)"
  api_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 6 "$PUBLIC_URL/api/v1/health" || true)"
  if [ "$web_code" = "200" ] && { [ "$api_code" = "200" ] || [ "$api_code" = "503" ]; }; then HEALTH_OK=1; break; fi
  sleep 4
done

echo "$PUBLIC_URL" >"$LOG_DIR/url.txt"
command -v pbcopy >/dev/null && printf '%s' "$PUBLIC_URL" | pbcopy || true

echo
echo "  Share this link:  $PUBLIC_URL"
if [ "$HEALTH_OK" = "1" ]; then
  echo "  Public health check: OK (link copied to clipboard)"
  notify "Demo is live: $PUBLIC_URL (copied to clipboard)"
else
  echo "  Public health check: not reachable yet. Wait ~10s and retry; logs in $LOG_DIR"
  notify "Demo started but not reachable yet: $PUBLIC_URL"
fi
echo "  Logs: $LOG_DIR"
echo "  Notes: quick-tunnel links change every start; Google sign-in needs a stable domain (use email login)."
echo

# --- supervise: exit if any core process dies ----------------------------------
while true; do
  for entry in "tunnel:$TUNNEL_PID" "api:$API_PID" "nginx:$WEB_PID"; do
    name="${entry%%:*}"; pid="${entry##*:}"
    kill -0 "$pid" 2>/dev/null || { notify "Demo process '$name' stopped"; fail "$name process exited. See $LOG_DIR/$name.log"; }
  done
  sleep 5
done
