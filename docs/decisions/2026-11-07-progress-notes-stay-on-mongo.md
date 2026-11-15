# Decision: Progress-note guide applied without stack migration

**Date:** 2026-11-07  
**Status:** Accepted  

## Context

The Progress Notes Agent Guide assumes PostgreSQL, SQL migrations, and permission-string RBAC. This codebase is MongoDB/Mongoose, Express, React, Tailwind v4/Paubha, and role-based `restrictTo`.

## Decision

1. Do **not** migrate the database or rewrite auth to implement the guide.
2. Treat the guide as a **functional / integrity checklist**.
3. Implement enhancements by **extending** `ProgressNote`, `AuditLog`, `AuditService`, timesheet-linked FormDrawer UI, and existing roles.
4. Map guide SQL concepts to Mongoose collections/subdocuments as needed.

## Consequences

- Faster delivery aligned with current product.
- Some guide items (org-scoped tenancy, fine-grained `note:*` permissions, industry profiles) wait until those platform primitives exist.
- Integrity items (lock after submit, soft-delete, fail-closed audit, addenda) remain mandatory and are prioritized in the roadmap.
