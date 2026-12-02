# Rostering Test Plan

## Unit (`npm run test:rostering`)

- State machine: every transition row + illegal throws
- Overlap helper
- Timezone / DST (Australia/Sydney) + midnight cross
- Display status mapping
- Privacy serializers (restricted fields absent)

## Integration

- Concurrent approve cannot double-book
- IDOR per role
- Edit invalidates offers
- Idempotent respond / approve

## Playwright

- Offer → accept → approve → check-in (feature flag on)
