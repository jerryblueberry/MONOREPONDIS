/**
 * Pure expiry calculation (Australia/Sydney date-only by default).
 * Does not send notifications or touch Mongo.
 */
const {
  EXPIRY_STATUS,
  DEFAULT_THRESHOLDS,
  DEFAULT_TIMEZONE,
  REMINDER_THRESHOLDS,
  legacyToVerificationAxis,
  toLegacyVerificationStatus,
  VERIFICATION_STATUS,
} = require('../constants/documentExpiry');

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Calendar YYYY-MM-DD in IANA timezone */
function calendarDateInTz(date, timeZone = DEFAULT_TIMEZONE) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!y || !m || !day) return null;
  return `${y}-${m}-${day}`;
}

function parseYmd(ymd) {
  if (!ymd || typeof ymd !== 'string') return null;
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return null;
  return { y, m, d };
}

/** Whole days from `fromYmd` to `toYmd` (to - from). */
function diffCalendarDays(fromYmd, toYmd) {
  const a = parseYmd(fromYmd);
  const b = parseYmd(toYmd);
  if (!a || !b) return null;
  const utcA = Date.UTC(a.y, a.m - 1, a.d);
  const utcB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((utcB - utcA) / 86400000);
}

function normalizeThresholds(overrides = {}) {
  return {
    advance: Number(overrides.advance) || DEFAULT_THRESHOLDS.advance,
    followUp: Number(overrides.followUp) || DEFAULT_THRESHOLDS.followUp,
    important: Number(overrides.important) || DEFAULT_THRESHOLDS.important,
    urgent: Number(overrides.urgent) || DEFAULT_THRESHOLDS.urgent,
    expired: 0,
  };
}

/**
 * @param {object} opts
 * @param {Date|string|null} opts.expiryDate
 * @param {boolean} [opts.requiresExpiry=true]
 * @param {Date} [opts.now]
 * @param {string} [opts.timeZone]
 * @param {object} [opts.thresholds]
 */
function calculateExpiryStatus({
  expiryDate,
  requiresExpiry = true,
  now = new Date(),
  timeZone = DEFAULT_TIMEZONE,
  thresholds: rawThresholds,
} = {}) {
  const thresholds = normalizeThresholds(rawThresholds);

  if (!requiresExpiry && !expiryDate) {
    return {
      expiryStatus: EXPIRY_STATUS.NO_EXPIRY,
      daysRemaining: null,
      dueThresholds: [],
      todayYmd: calendarDateInTz(now, timeZone),
      expiryYmd: null,
    };
  }

  if (!expiryDate) {
    return {
      expiryStatus: requiresExpiry ? EXPIRY_STATUS.DATE_REQUIRED : EXPIRY_STATUS.NO_EXPIRY,
      daysRemaining: null,
      dueThresholds: [],
      todayYmd: calendarDateInTz(now, timeZone),
      expiryYmd: null,
    };
  }

  const todayYmd = calendarDateInTz(now, timeZone);
  const expiryYmd = calendarDateInTz(expiryDate, timeZone);
  const daysRemaining = diffCalendarDays(todayYmd, expiryYmd);

  if (daysRemaining == null) {
    return {
      expiryStatus: EXPIRY_STATUS.DATE_REQUIRED,
      daysRemaining: null,
      dueThresholds: [],
      todayYmd,
      expiryYmd,
    };
  }

  let expiryStatus = EXPIRY_STATUS.VALID;
  // Day-of and past expiry are EXPIRED (threshold 0 inclusive)
  if (daysRemaining <= 0) {
    expiryStatus = EXPIRY_STATUS.EXPIRED;
  } else if (daysRemaining <= thresholds.urgent) {
    expiryStatus = EXPIRY_STATUS.EXPIRING_URGENT;
  } else if (daysRemaining <= thresholds.important) {
    expiryStatus = EXPIRY_STATUS.EXPIRING_SOON;
  } else if (daysRemaining <= thresholds.advance) {
    // Still "soon" window for 90/60 dashboard buckets; status stays EXPIRING_SOON for ≤90
    expiryStatus = EXPIRY_STATUS.EXPIRING_SOON;
  }

  // Due reminder thresholds: every milestone where daysRemaining <= threshold
  // (idempotency ensures each is sent once)
  const dueThresholds = REMINDER_THRESHOLDS.filter((t) => daysRemaining <= t);

  return {
    expiryStatus,
    daysRemaining,
    dueThresholds,
    todayYmd,
    expiryYmd,
  };
}

function resolveVerificationAxis(cert) {
  if (cert.verificationAxis) return cert.verificationAxis;
  return legacyToVerificationAxis(cert.verificationStatus);
}

/**
 * Apply calculated expiry onto a cert subdoc (mutates). Dual-writes legacy verificationStatus.
 */
function applyExpiryToCert(cert, calc, { requiresExpiry = true } = {}) {
  const verificationAxis = resolveVerificationAxis(cert);
  cert.verificationAxis = verificationAxis;
  cert.expiryStatus = calc.expiryStatus;
  cert.expiryEvaluatedAt = new Date();
  if (calc.daysRemaining != null) {
    cert.daysRemaining = calc.daysRemaining;
  }

  // Dual-write legacy field for existing UIs
  cert.verificationStatus = toLegacyVerificationStatus(verificationAxis, calc.expiryStatus);

  if (!requiresExpiry && !cert.expiryDate) {
    cert.expiryStatus = EXPIRY_STATUS.NO_EXPIRY;
  }

  return cert;
}

function certStableId(cert) {
  if (cert?._id) return String(cert._id);
  if (cert?.documentKey) return String(cert.documentKey);
  return null;
}

function ensureDocumentKey(cert) {
  if (!cert.documentKey) {
    const crypto = require('crypto');
    cert.documentKey = crypto.randomBytes(12).toString('hex');
  }
  return cert.documentKey;
}

function isSuperseded(cert) {
  return Boolean(cert?.supersededAt || cert?.supersededBy);
}

function hasVerifiedReplacement(certs, cert) {
  const id = certStableId(cert);
  if (!id || !Array.isArray(certs)) return false;
  return certs.some((c) => {
    if (isSuperseded(c)) return false;
    const replaces = c.replacementFor ? String(c.replacementFor) : null;
    if (!replaces) return false;
    if (replaces !== id && replaces !== String(cert.documentKey || '')) return false;
    const axis = resolveVerificationAxis(c);
    return axis === VERIFICATION_STATUS.VERIFIED;
  });
}

/**
 * When a replacement cert is verified, mark the prior cert superseded so reminders stop
 * and overall verification ignores the historical row.
 */
function markSupersededIfReplacementVerified(certs, verifiedCert) {
  if (!Array.isArray(certs) || !verifiedCert) return null;
  const axis = resolveVerificationAxis(verifiedCert);
  if (axis !== VERIFICATION_STATUS.VERIFIED && verifiedCert.verificationStatus !== 'Verified') {
    return null;
  }
  const targetId = verifiedCert.replacementFor ? String(verifiedCert.replacementFor) : null;
  if (!targetId) return null;
  const old = certs.find(
    (c) => String(c._id) === targetId || String(c.documentKey || '') === targetId,
  );
  if (!old || isSuperseded(old)) return null;
  old.supersededAt = new Date();
  old.supersededBy = certStableId(verifiedCert) || String(verifiedCert.documentKey || '');
  return old;
}

function isActiveCert(cert) {
  return Boolean(cert) && !isSuperseded(cert);
}

module.exports = {
  calendarDateInTz,
  diffCalendarDays,
  normalizeThresholds,
  calculateExpiryStatus,
  resolveVerificationAxis,
  applyExpiryToCert,
  certStableId,
  ensureDocumentKey,
  isSuperseded,
  hasVerifiedReplacement,
  markSupersededIfReplacementVerified,
  isActiveCert,
  DEFAULT_TIMEZONE,
  EXPIRY_STATUS,
};
