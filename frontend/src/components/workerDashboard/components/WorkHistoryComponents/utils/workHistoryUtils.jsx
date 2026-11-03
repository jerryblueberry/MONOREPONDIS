export const formatDisplayDate = (dateValue) => {
  if (!dateValue) return 'Present';
  try {
    const date = new Date(dateValue);
    return Number.isNaN(date.getTime())
      ? 'Present'
      : date.toLocaleDateString('en-AU', { year: 'numeric', month: 'short' });
  } catch {
    return 'Present';
  }
};

export const calculateDuration = (startDate, endDate) => {
  if (!startDate) return '0m';
  try {
    const start = new Date(startDate);
    const end = endDate ? new Date(endDate) : new Date();
    if (Number.isNaN(start.getTime())) return '0m';
    if (endDate && Number.isNaN(end.getTime())) return '0m';
    const months = Math.max(0, Math.floor(Math.abs(end - start) / (1000 * 60 * 60 * 24 * 30)));
    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;
    if (years > 0) return `${years}y ${remainingMonths}m`;
    return `${months}m`;
  } catch {
    return '0m';
  }
};

export const getStatusLabel = (status) => {
  if (!status) return 'Pending';
  return String(status).replace(/([a-z])([A-Z])/g, '$1 $2');
};

export const getStatusVariant = (status) => {
  const key = String(status || '').toLowerCase();
  if (['completed', 'verified'].includes(key)) return 'success';
  if (['rejected', 'expired', 'bounced'].includes(key)) return 'error';
  if (['emailsent', 'viewed', 'inprogress', 'pending'].includes(key)) return 'warning';
  return 'gray';
};
