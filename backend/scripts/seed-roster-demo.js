/**
 * Demo seed notes for rostering edge cases (run manually against staging).
 * Does not write secrets. Enable with ROSTERING_ENABLED=true.
 *
 * Covers: DST window, leave exception, unfilled urgency, expired compliance scenario (via eligibility).
 */
console.log(`
Rostering demo checklist (manual / staging):
1. Set ROSTERING_ENABLED=true (and VITE_ROSTERING_ENABLED=true for UI)
2. Create SupportRequirement + ServiceRelationship for a participant/worker pair
3. Create OPEN shift starting within 24h (unfilled board)
4. Create LeaveException overlapping another candidate
5. Offer → accept → approve path; confirm eligibilitySnapshot on assignment
6. Patch shift time to withdraw offers
7. Confirm DST shift around Australia/Sydney spring-forward
8. Run POST /api/v1/cron/roster/compliance-recheck with CRON_SECRET
`);
