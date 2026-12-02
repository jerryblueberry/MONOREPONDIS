#!/usr/bin/env bash
# Run on the Ubuntu VM as root (push.sh calls this). Installs systemd units and starts the stack.
# Idempotent: safe to run on every deploy.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  exec sudo -E bash "$0" "$@"
fi

APP_USER="${APP_USER:-sajankoirala}"
UNIT_SRC_DIR="${UNIT_SRC_DIR:-/opt/saasndis/app/deploy/ubuntu/systemd}"

# The units live in the deployed app; fall back to the staged copy on first run.
[ -d "$UNIT_SRC_DIR" ] || UNIT_SRC_DIR="/home/$APP_USER/deploy-staging/systemd"

install -d -o "$APP_USER" -g "$APP_USER" -m 755 /var/log/saasndis

for unit in saasndis-ocr.service saasndis-demo.service; do
  install -m 644 "$UNIT_SRC_DIR/$unit" "/etc/systemd/system/$unit"
done

systemctl daemon-reload
systemctl enable saasndis-ocr.service saasndis-demo.service >/dev/null
systemctl restart saasndis-ocr.service
systemctl restart saasndis-demo.service
echo "units installed and restarted"
systemctl --no-pager --plain is-active saasndis-ocr saasndis-demo || true
