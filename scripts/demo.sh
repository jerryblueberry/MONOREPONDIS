#!/usr/bin/env bash
# One command to start, stop and re-run the shared demo (SAASNDIS + OCR behind nginx + Cloudflare tunnel).
#
#   scripts/demo.sh run       start in THIS terminal: shows the link and streams live activity; Ctrl+C stops all
#   scripts/demo.sh up        start in the background, wait until the link works, print + copy it
#   scripts/demo.sh down      stop everything it started (the link dies)
#   scripts/demo.sh restart   down + up  -> a NEW random link
#   scripts/demo.sh status    what is running + current link
#   scripts/demo.sh url       print the current link
#   scripts/demo.sh logs      follow the logs
set -euo pipefail

# Resolve the real script path so a symlink (e.g. ~/bin/ndis-demo) works.
SELF="${BASH_SOURCE[0]}"
while [ -L "$SELF" ]; do
  TARGET="$(readlink "$SELF")"
  case "$TARGET" in /*) SELF="$TARGET" ;; *) SELF="$(dirname "$SELF")/$TARGET" ;; esac
done
HERE="$(cd "$(dirname "$SELF")" && pwd)"
LOG_DIR="${DEMO_LOG_DIR:-$HOME/Library/Logs/saasndis-demo}"
PID_FILE="$LOG_DIR/demo.pid"
LAUNCHER_LOG="$LOG_DIR/launcher.log"
WEB_PORT="${DEMO_WEB_PORT:-8088}"
API_PORT="${DEMO_API_PORT:-8100}"

mkdir -p "$LOG_DIR"

running_pid() {
  [ -f "$PID_FILE" ] || return 1
  local pid; pid="$(cat "$PID_FILE")"
  kill -0 "$pid" 2>/dev/null && echo "$pid"
}

cmd_up() {
  if pid="$(running_pid)"; then
    echo "Already running (pid $pid)."; cmd_url; return 0
  fi
  : >"$LAUNCHER_LOG"
  # nohup + background: survives this terminal closing; stop it with `down`.
  nohup bash "$HERE/demo-share.sh" >"$LAUNCHER_LOG" 2>&1 </dev/null &
  echo $! >"$PID_FILE"
  echo "Starting (OCR, API, nginx, tunnel). A new link can take up to ~2 minutes to resolve..."
  for _ in $(seq 1 300); do
    if grep -q "Share this link" "$LAUNCHER_LOG" 2>/dev/null; then
      sed -n '/Share this link/,/Notes:/p' "$LAUNCHER_LOG"
      return 0
    fi
    kill -0 "$(cat "$PID_FILE")" 2>/dev/null || { echo "Failed to start:"; tail -n 15 "$LAUNCHER_LOG"; rm -f "$PID_FILE"; exit 1; }
    sleep 1
  done
  echo "Still starting after 5 minutes. Check: scripts/demo.sh logs"; exit 1
}

cmd_down() {
  if pid="$(running_pid)"; then
    kill -TERM "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
    kill -0 "$pid" 2>/dev/null && kill -KILL "$pid" 2>/dev/null || true
    echo "Stopped."
  else
    echo "Not running."
  fi
  rm -f "$PID_FILE" "$LOG_DIR/url.txt"
}

cmd_status() {
  if pid="$(running_pid)"; then echo "supervisor: running (pid $pid)"; else echo "supervisor: stopped"; fi
  for entry in "nginx:$WEB_PORT" "api:$API_PORT" "ocr:8001"; do
    nc -z 127.0.0.1 "${entry##*:}" >/dev/null 2>&1 && s="up" || s="down"
    printf '  %-6s :%-5s %s\n' "${entry%%:*}" "${entry##*:}" "$s"
  done
  cmd_url || true
}

cmd_url() {
  if [ -f "$LOG_DIR/url.txt" ]; then echo "link: $(cat "$LOG_DIR/url.txt")"; else echo "link: (none yet)"; return 1; fi
}

cmd_logs() {
  tail -n 40 -f "$LAUNCHER_LOG" "$LOG_DIR/api.log" "$LOG_DIR/tunnel.log" "$LOG_DIR/run/nginx-error.log" 2>/dev/null
}

# Live, readable feed of what the demo is doing. Each source gets a short label.
# Timestamps come from the shell's `date`: macOS awk has no strftime.
with_time() { while IFS= read -r line; do printf '%s %s\n' "$(date +%H:%M:%S)" "$line"; done; }

stream_api_requests() {
  tail -n 0 -F "$LOG_DIR/api.log" 2>/dev/null | awk '
    /"method":/      { m = $2; gsub(/[",]/, "", m) }
    /"url":/         { u = $0; sub(/.*"url": "/, "", u); sub(/".*/, "", u); if (length(u) > 80) u = substr(u, 1, 80) "..." }
    /"status":/      { s = $2; gsub(/,/, "", s) }
    /"durationMs":/  { d = $2; gsub(/,/, "", d); if (u !~ /\/api\/v1\/health/) { printf "[api]    %-6s %3s %6sms  %s\n", m, s, d, u; fflush() } }
  ' | with_time
}

stream_tunnel() {
  tail -n 0 -F "$LOG_DIR/tunnel.log" 2>/dev/null \
    | grep --line-buffered -E 'Registered tunnel|ERR|error|Unable' \
    | sed -u 's/^/[tunnel] /' | with_time
}

stream_nginx() {
  tail -n 0 -F "$LOG_DIR/run/nginx-error.log" 2>/dev/null | sed -u 's/^/[nginx]  /' | with_time
}

stream_ocr() {
  tail -n 0 -F "$LOG_DIR/ocr.log" 2>/dev/null \
    | grep --line-buffered -E 'HTTP/1\.1" [0-9]|ERROR|Traceback' \
    | grep --line-buffered -v '/api/v1/health' \
    | sed -u 's/^/[ocr]    /' | with_time
}

# Foreground: start the stack in this terminal, show the link, stream activity, Ctrl+C stops all.
cmd_run() {
  if pid="$(running_pid)"; then
    echo "A background demo is running (pid $pid). Stopping it so this terminal owns the stack."
    cmd_down
  fi
  rm -f "$LOG_DIR/url.txt"

  cleanup_run() {
    trap - EXIT INT TERM
    echo; echo "Stopping demo..."
    pkill -f "tail -n 0 -F $LOG_DIR" 2>/dev/null || true
    [ -n "${LAUNCHER:-}" ] && kill "$LAUNCHER" 2>/dev/null || true
    wait 2>/dev/null || true
    rm -f "$PID_FILE" "$LOG_DIR/url.txt"
    echo "Stopped. Start again with: ndis-demo run"
  }
  trap cleanup_run EXIT INT TERM

  bash "$HERE/demo-share.sh" &
  LAUNCHER=$!
  echo "$LAUNCHER" >"$PID_FILE"

  stream_api_requests &
  stream_tunnel &
  stream_nginx &
  stream_ocr &

  wait "$LAUNCHER" || true
}

case "${1:-}" in
  up) cmd_up ;;
  run) cmd_run ;;
  down) cmd_down ;;
  restart) cmd_down; cmd_up ;;
  status) cmd_status ;;
  url) cmd_url ;;
  logs) cmd_logs ;;
  *) sed -n '2,12p' "$SELF"; exit 1 ;;
esac
