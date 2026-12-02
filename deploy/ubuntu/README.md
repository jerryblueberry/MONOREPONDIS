# Deploy to the Ubuntu VM (OrbStack)

Runs the demo stack as systemd services on the Linux machine, so it keeps running when the Mac sleeps, logs out, or restarts (as long as the VM is up).

```
Cloudflare quick tunnel -> vite preview :4173 -> /api -> backend :8000 -> OCR 127.0.0.1:8001 (loopback only)
Postgres 18 + pgvector on the VM (127.0.0.1:5432) for OCR
```

## Layout on the VM

| Path | Contents |
| --- | --- |
| `/opt/saasndis/app` | Committed SAASNDIS code (from `git archive`) |
| `/opt/ocr/app` | Committed OCR code + its `.venv` |
| `/opt/saasndis/secrets/*.env` | Secrets, mode 600. Never in git. |
| `/var/log/saasndis` | Demo launcher logs |

## One-time setup

Run from the Mac. The VM is `ubuntu` (OrbStack).

```bash
bash deploy/ubuntu/push.sh          # ships committed code + copies secrets to /opt
orb -m ubuntu sudo bash -s < deploy/ubuntu/bootstrap.sh
```

`bootstrap.sh` installs the systemd units and enables them at boot.

## Redeploy after a commit

```bash
bash deploy/ubuntu/push.sh          # re-archives HEAD of the branch, re-extracts, reinstalls deps
orb -m ubuntu sudo systemctl restart saasndis-ocr saasndis-demo
```

## Operate

```bash
orb -m ubuntu systemctl status saasndis-ocr saasndis-demo --no-pager
orb -m ubuntu journalctl -u saasndis-demo -n 50 --no-pager    # contains the current public link
orb -m ubuntu cat /var/log/saasndis/url.txt                   # the current public link
```

## Notes

- Quick-tunnel links change on every restart. The restart also posts the new link to the journal and `url.txt`.
- Secrets are copied from the Mac with `orb push`. Rotate `INTERNAL_API_KEY` and any shared-DB credentials before sharing this beyond the demo.
- The database for OCR is a fresh `aecuscare` database on the VM. The old data stays in Docker Desktop on the Mac until it is migrated on purpose.
