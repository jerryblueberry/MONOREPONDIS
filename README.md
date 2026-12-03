# MONOREPONDIS (AecusCare)

Monorepo for the AecusCare NDIS SaaS product.

## Layout

- `frontend/` — React app (worker, client, admin)
- `backend/` — Express API (MongoDB, Cloudinary)

## Stable restore point

Branch `stable/pre-ocr` is the freeze **before OCR / document-intelligence integration**.

```bash
git checkout stable/pre-ocr   # inspect or restore
git checkout -b feature/your-work main
```

## Share the demo (tunnel from this Mac)

Runs the frontend, API and OCR on this Mac and gives a public random HTTPS link through a Cloudflare quick tunnel. OCR stays private. Details: [`docs/DEMO_TUNNEL.md`](docs/DEMO_TUNNEL.md).

```bash
ndis-demo run       # start in this terminal: shows the link and streams live activity; Ctrl+C stops all
ndis-demo up        # start in the background and print the link
ndis-demo restart   # stop and start again (new random link; picks up code changes)
ndis-demo down      # stop everything (the link dies)
ndis-demo status    # what is running + current link
ndis-demo url       # print the current link
ndis-demo logs      # follow the logs
```

`ndis-demo` is a symlink to `scripts/demo.sh`. If it is missing, run `ln -sf "$PWD/scripts/demo.sh" ~/bin/ndis-demo` from the repo root, or call `scripts/demo.sh <command>` directly.

Needs `brew install cloudflared nginx`, Docker running (for OCR's Postgres), and `backend/.env`. The OCR repo runs through its own `scripts/run-local.sh`.

## Local setup

See each package’s own README / `.env.example`. Never commit `.env` files.
