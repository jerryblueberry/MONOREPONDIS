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

## Local setup

See each package’s own README / `.env.example`. Never commit `.env` files.
