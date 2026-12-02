/**
 * Document expiry & verification axes (marketplace-plus).
 * Product defaults — not statutory NDIS deadlines.
 */

const VERIFICATION_STATUS = Object.freeze({
  UPLOADED: 'UPLOADED',
  PENDING_REVIEW: 'PENDING_REVIEW',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
  REPLACEMENT_REQUIRED: 'REPLACEMENT_REQUIRED',
});

/** Legacy verificationStatus values still stored / shown in older UI */
const LEGACY_VERIFICATION = Object.freeze({
  Pending: 'Pending',
  Verified: 'Verified',
  Rejected: 'Rejected',
  ExpiringSoon: 'Expiring Soon',
  Expired: 'Expired',
});

const EXPIRY_STATUS = Object.freeze({
  NO_EXPIRY: 'NO_EXPIRY',
  DATE_REQUIRED: 'DATE_REQUIRED',
  VALID: 'VALID',
  EXPIRING_SOON: 'EXPIRING_SOON',
  EXPIRING_URGENT: 'EXPIRING_URGENT',
  EXPIRED: 'EXPIRED',
});

/** Reminder milestones in days before expiry (0 = on/after expiry day) */
const DEFAULT_THRESHOLDS = Object.freeze({
  advance: 90,
  followUp: 60,
  important: 30,
  urgent: 7,
  expired: 0,
});

const REMINDER_THRESHOLDS = Object.freeze([90, 60, 30, 7, 0]);

const DEFAULT_TIMEZONE = 'Australia/Sydney';

const EVENT_TYPES = Object.freeze({
  DOCUMENT_EXPIRING: 'DOCUMENT_EXPIRING',
  DOCUMENT_EXPIRED: 'DOCUMENT_EXPIRED',
  DOCUMENT_REJECTED: 'DOCUMENT_REJECTED',
  MANUAL_REMIND: 'MANUAL_REMIND',
});

const DELIVERY_STATUS = Object.freeze({
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  SENT_TO_PROVIDER: 'SENT_TO_PROVIDER',
  FAILED: 'FAILED',
  DEAD: 'DEAD',
});

const CHANNELS = Object.freeze({
  IN_APP: 'IN_APP',
  EMAIL: 'EMAIL',
});

function legacyToVerificationAxis(legacy) {
  switch (legacy) {
    case 'Verified':
    case 'Expiring Soon':
    case 'Expired':
      return VERIFICATION_STATUS.VERIFIED;
    case 'Rejected':
      return VERIFICATION_STATUS.REJECTED;
    case 'Pending':
    default:
      return VERIFICATION_STATUS.PENDING_REVIEW;
  }
}

/**
 * Dual-write: map expiry + verification axes back to legacy verificationStatus
 * so existing admin/worker UIs keep working.
 */
function toLegacyVerificationStatus(verificationAxis, expiryStatus) {
  if (verificationAxis === VERIFICATION_STATUS.REJECTED) {
    return LEGACY_VERIFICATION.Rejected;
  }
  if (
    verificationAxis === VERIFICATION_STATUS.PENDING_REVIEW ||
    verificationAxis === VERIFICATION_STATUS.UPLOADED ||
    verificationAxis === VERIFICATION_STATUS.REPLACEMENT_REQUIRED
  ) {
    return LEGACY_VERIFICATION.Pending;
  }
  // VERIFIED axis
  if (expiryStatus === EXPIRY_STATUS.EXPIRED) return LEGACY_VERIFICATION.Expired;
  if (
    expiryStatus === EXPIRY_STATUS.EXPIRING_URGENT ||
    expiryStatus === EXPIRY_STATUS.EXPIRING_SOON
  ) {
    return LEGACY_VERIFICATION.ExpiringSoon;
  }
  return LEGACY_VERIFICATION.Verified;
}

module.exports = {
  VERIFICATION_STATUS,
  LEGACY_VERIFICATION,
  EXPIRY_STATUS,
  DEFAULT_THRESHOLDS,
  REMINDER_THRESHOLDS,
  DEFAULT_TIMEZONE,
  EVENT_TYPES,
  DELIVERY_STATUS,
  CHANNELS,
  legacyToVerificationAxis,
  toLegacyVerificationStatus,
};
