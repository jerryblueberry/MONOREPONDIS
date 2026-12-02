#!/usr/bin/env bash
# Run on the Mac. Ships the COMMITTED code of this repo (HEAD) and the OCR repo
# to the Ubuntu VM, copies secrets, and installs dependencies there.
#
#   bash deploy/ubuntu/push.sh [OCR_REPO_DIR]
#
# Only committed content is shipped (git archive). Uncommitted edits are never deployed.
set -euo pipefail

VM="${DEPLOY_VM:-ubuntu}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OCR_DIR="${1:-$HOME/Documents/Sajan Python/OCR}"
STAGE="$(mktemp -d /tmp/saasndis-push.XXXXXX)"
trap 'rm -rf "$STAGE"' EXIT

log() { printf '[push %s] %s\n' "$(date +%H:%M:%S)" "$*"; }

[ -z "$(git -C "$ROOT" status --porcelain --untracked-files=no)" ] \
  || log "WARNING: uncommitted tracked changes exist; they will NOT be deployed (only HEAD)."

log "Archiving SAASNDIS HEAD ($(git -C "$ROOT" rev-parse --short HEAD))"
git -C "$ROOT" archive --format=tar.gz -o "$STAGE/saasndis.tgz" HEAD
log "Archiving OCR HEAD ($(git -C "$OCR_DIR" rev-parse --short HEAD))"
git -C "$OCR_DIR" archive --format=tar.gz -o "$STAGE/ocr.tgz" HEAD

# Secrets stay local to the VM (mode 600). Copy only the files the services need.
cp "$ROOT/backend/.env" "$STAGE/backend.env"
cp "$OCR_DIR/.env" "$STAGE/ocr.env"
chmod 600 "$STAGE"/*.env

# Ship everything to a staging folder inside the VM home (orb push lands in the Linux home).
orb push -m "$VM" "$STAGE"/saasndis.tgz "$STAGE"/ocr.tgz "$STAGE"/backend.env "$STAGE"/ocr.env deploy-staging/
cp "$ROOT/deploy/ubuntu/bootstrap.sh" "$STAGE/bootstrap.sh"
orb push -m "$VM" "$STAGE/bootstrap.sh" deploy-staging/

log "Extracting on VM and installing dependencies"
orb -m "$VM" bash -lc '
  set -euo pipefail
  export PATH="$HOME/.local/bin:$PATH"
  S=~/deploy-staging
  sudo chown -R "$USER:$USER" "$S"
  sudo mkdir -p /opt/saasndis/secrets /opt/ocr /opt/saasndis
  sudo chown -R "$USER:$USER" /opt/saasndis /opt/ocr
  chmod 700 /opt/saasndis/secrets

  # Stop services before swapping code
  sudo systemctl stop saasndis-demo saasndis-ocr 2>/dev/null || true

  cp "$S/backend.env" /opt/saasndis/secrets/backend.env
  cp "$S/ocr.env" /opt/saasndis/secrets/ocr.env
  chmod 600 /opt/saasndis/secrets/*.env

  # Keep the OCR venv across deploys (only swap code), so pip does not re-download everything.
  OCR_VENV_KEEP=""
  [ -d /opt/ocr/app/.venv ] && mv /opt/ocr/app/.venv /tmp/ocr-venv-keep && OCR_VENV_KEEP=1
  rm -rf /opt/saasndis/app /opt/ocr/app
  mkdir -p /opt/saasndis/app /opt/ocr/app
  tar -xzf "$S/saasndis.tgz" -C /opt/saasndis/app
  tar -xzf "$S/ocr.tgz" -C /opt/ocr/app
  if [ -n "$OCR_VENV_KEEP" ]; then mv /tmp/ocr-venv-keep /opt/ocr/app/.venv; fi

  cp /opt/saasndis/secrets/backend.env /opt/saasndis/app/backend/.env
  cp /opt/saasndis/secrets/ocr.env /opt/ocr/app/.env
  chmod 600 /opt/saasndis/app/backend/.env /opt/ocr/app/.env

  # The VM runs Postgres on 5432 (not the Mac Docker port 5433).
  sed -i -E "s#127\.0\.0\.1:5433#127.0.0.1:5432#; s#^POSTGRES_HOST_PORT=.*#POSTGRES_HOST_PORT=5432#" /opt/ocr/app/.env

  (cd /opt/saasndis/app/backend && npm ci --omit=dev --no-audit --no-fund >/tmp/be-npm.log 2>&1)
  (cd /opt/saasndis/app/frontend && npm ci --no-audit --no-fund >/tmp/fe-npm.log 2>&1)
  if [ ! -x /opt/ocr/app/.venv/bin/python ]; then
    (cd /opt/ocr/app && uv venv --python 3.12 .venv >/tmp/uvvenv.log 2>&1)
  fi
  (cd /opt/ocr/app && uv pip install --python .venv/bin/python -r requirements.txt >/tmp/ocr-pip.log 2>&1)

  rm -f "$S"/*.tgz "$S"/*.env
  echo "deployed saasndis + ocr"
'

log "Installing or refreshing systemd units"
orb -m "$VM" bash -lc 'bash ~/deploy-staging/bootstrap.sh'
log "Done. Current public link: orb -m $VM cat /var/log/saasndis/url.txt"
