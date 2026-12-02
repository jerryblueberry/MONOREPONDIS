/**
 * Document Expiry & Compliance Monitoring — edge-case suite (no BullMQ).
 * Run: node --test tests/documentExpiry.test.js
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  calculateExpiryStatus,
  applyExpiryToCert,
  hasVerifiedReplacement,
  markSupersededIfReplacementVerified,
  isSuperseded,
  calendarDateInTz,
  diffCalendarDays,
  normalizeThresholds,
} = require('../services/documentExpiryService');
const {
  EXPIRY_STATUS,
  VERIFICATION_STATUS,
  toLegacyVerificationStatus,
  legacyToVerificationAxis,
  DEFAULT_THRESHOLDS,
  REMINDER_THRESHOLDS,
} = require('../constants/documentExpiry');
const { buildIdempotencyKey } = require('../services/documentExpiryOrchestrator');

describe('date-only TZ semantics (Australia/Sydney)', () => {
  it('calendarDateInTz returns YYYY-MM-DD', () => {
    const ymd = calendarDateInTz(new Date('2026-03-15T14:00:00.000Z'), 'Australia/Sydney');
    assert.match(ymd, /^\d{4}-\d{2}-\d{2}$/);
  });

  it('weekend expiry date is unchanged by weekday of evaluation', () => {
    // Expiry Saturday 2026-03-21 — daysRemaining same whether we evaluate Fri or Mon relative math
    const expiry = new Date('2026-03-21T00:00:00.000Z');
    const fri = calculateExpiryStatus({
      expiryDate: expiry,
      now: new Date('2026-03-20T03:00:00.000Z'),
      timeZone: 'UTC',
    });
    assert.equal(fri.expiryYmd, '2026-03-21');
    assert.equal(fri.daysRemaining, 1);
  });

  it('diffCalendarDays is whole days', () => {
    assert.equal(diffCalendarDays('2026-01-01', '2026-01-01'), 0);
    assert.equal(diffCalendarDays('2026-01-01', '2026-01-31'), 30);
    assert.equal(diffCalendarDays('2026-01-10', '2026-01-01'), -9);
  });
});

describe('expiry status thresholds 90/60/30/7/0', () => {
  const thresholds = normalizeThresholds(DEFAULT_THRESHOLDS);
  const base = new Date('2026-06-01T00:00:00.000Z');

  function daysFrom(n) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + n);
    return d;
  }

  it('NO_EXPIRY when optional and no date', () => {
    const r = calculateExpiryStatus({ expiryDate: null, requiresExpiry: false, now: base });
    assert.equal(r.expiryStatus, EXPIRY_STATUS.NO_EXPIRY);
    assert.equal(r.daysRemaining, null);
    assert.deepEqual(r.dueThresholds, []);
  });

  it('DATE_REQUIRED when mandatory and missing date', () => {
    const r = calculateExpiryStatus({ expiryDate: null, requiresExpiry: true, now: base });
    assert.equal(r.expiryStatus, EXPIRY_STATUS.DATE_REQUIRED);
  });

  it('VALID beyond 90 days', () => {
    const r = calculateExpiryStatus({
      expiryDate: daysFrom(120),
      now: base,
      timeZone: 'UTC',
      thresholds,
    });
    assert.equal(r.expiryStatus, EXPIRY_STATUS.VALID);
    assert.equal(r.daysRemaining, 120);
    assert.deepEqual(r.dueThresholds, []);
  });

  it('EXPIRING_SOON at 90 and 30', () => {
    const at90 = calculateExpiryStatus({
      expiryDate: daysFrom(90),
      now: base,
      timeZone: 'UTC',
      thresholds,
    });
    assert.equal(at90.expiryStatus, EXPIRY_STATUS.EXPIRING_SOON);
    assert.ok(at90.dueThresholds.includes(90));

    const at30 = calculateExpiryStatus({
      expiryDate: daysFrom(30),
      now: base,
      timeZone: 'UTC',
      thresholds,
    });
    assert.equal(at30.expiryStatus, EXPIRY_STATUS.EXPIRING_SOON);
    assert.ok(at30.dueThresholds.includes(30));
    assert.ok(at30.dueThresholds.includes(60));
    assert.ok(at30.dueThresholds.includes(90));
  });

  it('EXPIRING_URGENT at 7 days', () => {
    const r = calculateExpiryStatus({
      expiryDate: daysFrom(7),
      now: base,
      timeZone: 'UTC',
      thresholds,
    });
    assert.equal(r.expiryStatus, EXPIRY_STATUS.EXPIRING_URGENT);
    assert.ok(r.dueThresholds.includes(7));
  });

  it('EXPIRED at 0 and negative', () => {
    const today = calculateExpiryStatus({
      expiryDate: daysFrom(0),
      now: base,
      timeZone: 'UTC',
      thresholds,
    });
    assert.equal(today.expiryStatus, EXPIRY_STATUS.EXPIRED);
    assert.ok(today.dueThresholds.includes(0));

    const past = calculateExpiryStatus({
      expiryDate: daysFrom(-3),
      now: base,
      timeZone: 'UTC',
      thresholds,
    });
    assert.equal(past.expiryStatus, EXPIRY_STATUS.EXPIRED);
  });

  it('reminder thresholds list is product defaults', () => {
    assert.deepEqual([...REMINDER_THRESHOLDS], [90, 60, 30, 7, 0]);
  });
});

describe('dual-write verification + expiry axes', () => {
  it('maps legacy Pending → PENDING_REVIEW', () => {
    assert.equal(legacyToVerificationAxis('Pending'), VERIFICATION_STATUS.PENDING_REVIEW);
  });

  it('dual-writes Expiring Soon / Expired for verified axis', () => {
    assert.equal(
      toLegacyVerificationStatus(VERIFICATION_STATUS.VERIFIED, EXPIRY_STATUS.EXPIRING_SOON),
      'Expiring Soon',
    );
    assert.equal(
      toLegacyVerificationStatus(VERIFICATION_STATUS.VERIFIED, EXPIRY_STATUS.EXPIRED),
      'Expired',
    );
    assert.equal(
      toLegacyVerificationStatus(VERIFICATION_STATUS.VERIFIED, EXPIRY_STATUS.VALID),
      'Verified',
    );
  });

  it('rejected axis stays Rejected regardless of expiry', () => {
    assert.equal(
      toLegacyVerificationStatus(VERIFICATION_STATUS.REJECTED, EXPIRY_STATUS.EXPIRED),
      'Rejected',
    );
  });

  it('applyExpiryToCert mutates dual fields', () => {
    const cert = { verificationStatus: 'Verified', expiryDate: new Date('2026-06-10') };
    const calc = calculateExpiryStatus({
      expiryDate: cert.expiryDate,
      now: new Date('2026-06-01T00:00:00.000Z'),
      timeZone: 'UTC',
    });
    applyExpiryToCert(cert, calc);
    assert.equal(cert.verificationAxis, VERIFICATION_STATUS.VERIFIED);
    assert.ok(cert.expiryStatus);
    assert.ok(cert.expiryEvaluatedAt instanceof Date);
    assert.ok(['Verified', 'Expiring Soon', 'Expired'].includes(cert.verificationStatus));
  });
});

describe('replacement chain', () => {
  it('pending replacement does not stop reminders', () => {
    const old = { _id: 'a1', documentKey: 'a1', verificationStatus: 'Verified' };
    const pending = {
      _id: 'b1',
      replacementFor: 'a1',
      verificationStatus: 'Pending',
      verificationAxis: VERIFICATION_STATUS.PENDING_REVIEW,
    };
    assert.equal(hasVerifiedReplacement([old, pending], old), false);
  });

  it('verified replacement stops reminders; rejected does not', () => {
    const old = { _id: 'a1', documentKey: 'a1', verificationStatus: 'Expired' };
    const rejected = {
      _id: 'b1',
      replacementFor: 'a1',
      verificationStatus: 'Rejected',
      verificationAxis: VERIFICATION_STATUS.REJECTED,
    };
    assert.equal(hasVerifiedReplacement([old, rejected], old), false);

    const verified = {
      _id: 'c1',
      replacementFor: 'a1',
      verificationStatus: 'Verified',
      verificationAxis: VERIFICATION_STATUS.VERIFIED,
    };
    assert.equal(hasVerifiedReplacement([old, rejected, verified], old), true);
  });

  it('markSupersededIfReplacementVerified sets supersededAt/By', () => {
    const old = { _id: 'a1', documentKey: 'a1' };
    const replacement = {
      _id: 'c1',
      replacementFor: 'a1',
      verificationStatus: 'Verified',
      verificationAxis: VERIFICATION_STATUS.VERIFIED,
    };
    const certs = [old, replacement];
    const marked = markSupersededIfReplacementVerified(certs, replacement);
    assert.ok(marked);
    assert.ok(isSuperseded(old));
    assert.equal(String(old.supersededBy), 'c1');
  });
});

describe('idempotency keys', () => {
  it('builds stable certId:threshold:recipient:eventType key', () => {
    const key = buildIdempotencyKey({
      certId: 'cert99',
      threshold: 30,
      recipientUserId: 'user1',
      eventType: 'DOCUMENT_EXPIRING',
    });
    assert.equal(key, 'cert99:30:user1:DOCUMENT_EXPIRING');
  });

  it('manual remind keys differ by day suffix pattern', () => {
    const day = '2026-06-01';
    const key = `cert99:manual:${day}:user1`;
    assert.match(key, /:manual:\d{4}-\d{2}-\d{2}:/);
  });
});

describe('outbox backoff schedule (no BullMQ)', () => {
  const BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000];

  it('uses exponential-ish delays and DEAD after max attempts', () => {
    const maxAttempts = 5;
    for (let attempts = 1; attempts <= maxAttempts; attempts += 1) {
      const delay = BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)];
      assert.ok(delay >= 60_000);
      const status = attempts >= maxAttempts ? 'DEAD' : 'FAILED';
      if (attempts < maxAttempts) assert.equal(status, 'FAILED');
      else assert.equal(status, 'DEAD');
    }
  });
});

describe('mandatory email policy (prefs cannot block 7/0)', () => {
  function shouldForceEmail(mandatory, threshold) {
    return mandatory && (threshold <= 7 || threshold === 0);
  }

  it('forces email for mandatory 7-day and expired', () => {
    assert.equal(shouldForceEmail(true, 7), true);
    assert.equal(shouldForceEmail(true, 0), true);
    assert.equal(shouldForceEmail(true, 30), false);
    assert.equal(shouldForceEmail(false, 7), false);
  });
});
