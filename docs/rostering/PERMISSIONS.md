# Rostering Permissions

| Action | Admin | Worker | Client |
|--------|-------|--------|--------|
| Search talent pool | Yes | No | No |
| Create / edit shift | Yes | No | Request only |
| Send offer | Yes | No | No |
| Accept / decline offer | No | Own offers | No |
| Approve assignment | Yes | No | No |
| View roster | All authorised | Own | Own (worker PII only after CONFIRMED) |
| Cancel CONFIRMED | Yes + reasonCode | Change-request | Change-request |
| Check-in/out | Monitor | Own CONFIRMED | View status |
| Handover notes | Yes | Confirmed assignee only | No |
| Auditor export | Yes | No | No |
