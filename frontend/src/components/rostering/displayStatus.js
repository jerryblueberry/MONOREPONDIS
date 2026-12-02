export const DISPLAY_STATUS_META = {
  OPEN: { label: 'Open', variant: 'gray', icon: 'dashed' },
  OFFERED: { label: 'Offered', variant: 'brand', icon: 'send' },
  AWAITING_APPROVAL: { label: 'Awaiting approval', variant: 'warning', icon: 'clock' },
  CONFIRMED: { label: 'Confirmed', variant: 'success', icon: 'check' },
  IN_PROGRESS: { label: 'In progress', variant: 'brand', icon: 'pulse' },
  COMPLETED: { label: 'Completed', variant: 'success', icon: 'check' },
  NEEDS_REPLACEMENT: { label: 'Needs replacement', variant: 'error', icon: 'alert' },
  CANCELLED: { label: 'Cancelled', variant: 'gray', icon: 'strike' },
  NO_SHOW: { label: 'No show', variant: 'error', icon: 'alert' },
};

export const resolveDisplayStatus = (shift) =>
  shift?.displayStatus || shift?.status || 'OPEN';
