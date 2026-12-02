const DEFAULT_WORKER_NOTIFICATIONS = Object.freeze({
  email: {
    jobAlerts: true,
    applicationUpdates: true,
    certificationExpiry: true,
    documentVerification: true,
    timesheetUpdates: true,
    progressNoteUpdates: true,
    matchingInvites: true,
    shiftOffers: true,
    rosterUpdates: true,
    marketing: false,
  },
  sms: {
    urgentAlerts: true,
    certificationExpiry: false,
  },
  inApp: {
    enabled: true,
  },
  quietHours: {
    enabled: false,
    start: '21:00',
    end: '07:00',
  },
  updatedAt: null,
});

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object') return { ...base };
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof base[k] === 'object' && base[k]) {
      out[k] = deepMerge(base[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function mergeWorkerNotificationPreferences(stored) {
  const merged = deepMerge(
    JSON.parse(JSON.stringify(DEFAULT_WORKER_NOTIFICATIONS)),
    stored && typeof stored === 'object' ? stored : {},
  );
  merged.updatedAt = stored?.updatedAt || merged.updatedAt || new Date();
  return merged;
}

/** Map notification type / event to worker preference keys. */
function workerPreferenceAllows(prefs, eventKind) {
  const p = mergeWorkerNotificationPreferences(prefs);
  if (p.inApp?.enabled === false) return false;
  const email = p.email || {};
  const kind = String(eventKind || '').toLowerCase();
  if (kind.includes('cert') || kind.includes('expir')) return email.certificationExpiry !== false;
  if (kind.includes('document') || kind.includes('verif')) return email.documentVerification !== false;
  if (kind.includes('timesheet')) return email.timesheetUpdates !== false;
  if (kind.includes('progress') || kind.includes('note')) return email.progressNoteUpdates !== false;
  if (kind.includes('shift') && kind.includes('offer')) {
    return email.shiftOffers !== false;
  }
  if (kind.includes('roster') || kind.includes('assignment') || kind.includes('shift')) {
    return email.rosterUpdates !== false;
  }
  if (kind.includes('job') || kind.includes('match') || kind.includes('invite')) {
    return email.jobAlerts !== false && email.matchingInvites !== false;
  }
  if (kind.includes('application') || kind.includes('applicant')) {
    return email.applicationUpdates !== false;
  }
  if (kind.includes('market')) return email.marketing === true;
  return true;
}

module.exports = {
  DEFAULT_WORKER_NOTIFICATIONS,
  mergeWorkerNotificationPreferences,
  workerPreferenceAllows,
  deepMerge,
};
