#!/usr/bin/env bash
# Start the tunnel demo automatically when you log in to this Mac (macOS LaunchAgent).
#
#   bash scripts/demo-autostart.sh install     register + start now
#   bash scripts/demo-autostart.sh status      is it loaded / running?
#   bash scripts/demo-autostart.sh url         print the current public link
#   bash scripts/demo-autostart.sh logs        tail the logs
#   bash scripts/demo-autostart.sh restart     restart (new quick-tunnel link)
#   bash scripts/demo-autostart.sh uninstall   stop + remove
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LABEL="com.saasndis.demo"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG_DIR="${DEMO_LOG_DIR:-$HOME/Library/Logs/saasndis-demo}"
DOMAIN="gui/$(id -u)"

write_plist() {
  mkdir -p "$(dirname "$PLIST")" "$LOG_DIR"
  cat >"$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$ROOT/scripts/demo-share.sh</string>
  </array>
  <key>WorkingDirectory</key><string>$ROOT</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>HOME</key><string>$HOME</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$LOG_DIR/launchd.log</string>
  <key>StandardErrorPath</key><string>$LOG_DIR/launchd.log</string>
</dict>
</plist>
EOF
  plutil -lint "$PLIST" >/dev/null
}

loaded() { launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; }

case "${1:-}" in
  install)
    write_plist
    loaded && launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    : >"$LOG_DIR/launchd.log"
    launchctl bootstrap "$DOMAIN" "$PLIST"
    launchctl kickstart -k "$DOMAIN/$LABEL"
    sleep 8
    # macOS TCC silently blocks background jobs from reading ~/Documents, ~/Desktop, ~/Downloads.
    if grep -q "Operation not permitted" "$LOG_DIR/launchd.log" 2>/dev/null; then
      launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
      rm -f "$PLIST"
      cat >&2 <<MSG

macOS blocked background access to this project folder (it lives under ~/Documents).
One-time fix (needs your approval in System Settings):
  1. System Settings > Privacy & Security > Full Disk Access
  2. Click +, press Cmd+Shift+G, enter /bin/bash, add it, and switch it on
  3. Re-run: bash scripts/demo-autostart.sh install
(Alternative with no permission change: move the repo outside ~/Documents, e.g. ~/Developer.)
The agent was unloaded and removed so it does not retry in a loop.
MSG
      exit 2
    fi
    echo "Installed. It now starts at every login. Link will appear in a notification and: $LOG_DIR/url.txt"
    ;;
  uninstall)
    loaded && launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Uninstalled."
    ;;
  restart)
    loaded || { echo "Not installed. Run: $0 install"; exit 1; }
    launchctl kickstart -k "$DOMAIN/$LABEL"
    ;;
  status)
    if loaded; then
      launchctl print "$DOMAIN/$LABEL" | grep -E "state =|pid =|last exit code" || true
      [ -f "$LOG_DIR/url.txt" ] && echo "url = $(cat "$LOG_DIR/url.txt")"
    else
      echo "Not loaded."
    fi
    ;;
  url)
    cat "$LOG_DIR/url.txt" 2>/dev/null || { echo "No URL yet. Check: $0 logs" >&2; exit 1; }
    ;;
  logs)
    tail -n 50 -f "$LOG_DIR"/launchd.log "$LOG_DIR"/api.log "$LOG_DIR"/tunnel.log
    ;;
  *)
    sed -n '2,10p' "${BASH_SOURCE[0]}"
    exit 1
    ;;
esac
