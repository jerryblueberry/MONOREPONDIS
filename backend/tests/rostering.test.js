/**
 * Central rostering — unit suite (no Mongo for pure helpers).
 * Run: npm run test:rostering
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  SHIFT_STATUS,
  OFFER_STATUS,
  ASSIGNMENT_STATUS,
  REASON_CODES,
  DISPLAY_STATUS,
  RESTRICTED_PAYLOAD_KEYS,
} = require('../constants/rostering');
const {
  assertShiftTransition,
  assertOfferTransition,
  assertAssignmentTransition,
  mapDisplayStatus,
  SHIFT_TRANSITIONS,
  OFFER_TRANSITIONS,
  ASSIGNMENT_TRANSITIONS,
} = require('../services/rostering/rosterStateMachine');
const {
  rangesOverlap,
  computeOfferDeadline,
  zonedLocalToUtc,
  formatLocalDateTime,
  isLateCancel,
} = require('../services/rostering/rosterTimeUtils');
const {
  assertNoRestrictedFields,
  stripRestrictedKeys,
  serializeClientRosterItem,
  serializeWorkerOfferCard,
} = require('../services/rostering/rosterPrivacySerializers');
const { isRosteringEnabled, isRosteringAllowedForUser } = require('../config/rosteringFeature');

describe('roster feature flag', () => {
  it('defaults disabled', () => {
    const prev = process.env.ROSTERING_ENABLED;
    delete process.env.ROSTERING_ENABLED;
    assert.equal(isRosteringEnabled(), false);
    if (prev != null) process.env.ROSTERING_ENABLED = prev;
  });

  it('allows all users when enabled without pilot list', () => {
    const prev = process.env.ROSTERING_ENABLED;
    const prevPilot = process.env.ROSTERING_PILOT_USER_IDS;
    process.env.ROSTERING_ENABLED = 'true';
    delete process.env.ROSTERING_PILOT_USER_IDS;
    assert.equal(isRosteringAllowedForUser('abc'), true);
    process.env.ROSTERING_ENABLED = prev;
    if (prevPilot != null) process.env.ROSTERING_PILOT_USER_IDS = prevPilot;
    else delete process.env.ROSTERING_PILOT_USER_IDS;
  });
});

describe('state machine transitions', () => {
  for (const row of SHIFT_TRANSITIONS) {
    it(`shift ${row.from} → ${row.to} (${row.actor})`, () => {
      assert.doesNotThrow(() =>
        assertShiftTransition(row.from, row.to, row.actor, {
          reasonCode: row.requiresReasonCode ? REASON_CODES.ADMIN_OPERATIONAL : undefined,
        }),
      );
    });
  }

  for (const row of OFFER_TRANSITIONS) {
    it(`offer ${row.from} → ${row.to} (${row.actor})`, () => {
      assert.doesNotThrow(() =>
        assertOfferTransition(row.from, row.to, row.actor, {
          reasonCode: row.requiresReasonCode ? REASON_CODES.PERSONAL : undefined,
        }),
      );
    });
  }

  for (const row of ASSIGNMENT_TRANSITIONS) {
    it(`assignment ${row.from} → ${row.to} (${row.actor})`, () => {
      assert.doesNotThrow(() =>
        assertAssignmentTransition(row.from, row.to, row.actor, {
          reasonCode: row.requiresReasonCode ? REASON_CODES.ADMIN_OPERATIONAL : undefined,
        }),
      );
    });
  }

  it('illegal shift transition throws', () => {
    assert.throws(
      () => assertShiftTransition(SHIFT_STATUS.COMPLETED, SHIFT_STATUS.OPEN, 'admin'),
      /Illegal transition/,
    );
  });

  it('cancel without reasonCode throws', () => {
    assert.throws(
      () => assertShiftTransition(SHIFT_STATUS.CONFIRMED, SHIFT_STATUS.CANCELLED, 'admin'),
      /reasonCode/,
    );
  });
});

describe('display status', () => {
  it('maps pending approval', () => {
    assert.equal(
      mapDisplayStatus(SHIFT_STATUS.PENDING_ADMIN_APPROVAL),
      DISPLAY_STATUS.AWAITING_APPROVAL,
    );
  });

  it('maps needs review to needs replacement', () => {
    assert.equal(mapDisplayStatus(SHIFT_STATUS.NEEDS_REVIEW), DISPLAY_STATUS.NEEDS_REPLACEMENT);
  });
});

describe('overlap helper', () => {
  it('detects overlap', () => {
    assert.equal(
      rangesOverlap(
        '2026-12-01T09:00:00.000Z',
        '2026-12-01T13:00:00.000Z',
        '2026-12-01T12:00:00.000Z',
        '2026-12-01T15:00:00.000Z',
      ),
      true,
    );
  });

  it('adjacent windows do not overlap', () => {
    assert.equal(
      rangesOverlap(
        '2026-12-01T09:00:00.000Z',
        '2026-12-01T12:00:00.000Z',
        '2026-12-01T12:00:00.000Z',
        '2026-12-01T15:00:00.000Z',
      ),
      false,
    );
  });
});

describe('timezone / DST Australia/Sydney', () => {
  it('formats local datetime', () => {
    const local = formatLocalDateTime(new Date('2026-01-15T03:00:00.000Z'), 'Australia/Sydney');
    assert.match(local, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it('handles AEDT spring-forward window (2026-10-04)', () => {
    // 2026-10-04 clocks spring forward 2am → 3am in Sydney
    const before = zonedLocalToUtc('2026-10-04', '01:30', 'Australia/Sydney');
    const after = zonedLocalToUtc('2026-10-04', '03:30', 'Australia/Sydney');
    assert.ok(after.getTime() > before.getTime());
    const spanHours = (after.getTime() - before.getTime()) / 3600000;
    assert.ok(spanHours >= 1 && spanHours <= 3);
  });

  it('midnight-crossing shift: end after start in UTC', () => {
    const start = zonedLocalToUtc('2026-06-01', '22:00', 'Australia/Sydney');
    const end = zonedLocalToUtc('2026-06-02', '02:00', 'Australia/Sydney');
    assert.ok(end.getTime() > start.getTime());
  });

  it('offer deadline caps before shift', () => {
    const now = new Date('2026-06-01T00:00:00.000Z');
    const shiftStart = new Date('2026-06-01T05:00:00.000Z');
    const deadline = computeOfferDeadline(shiftStart, now);
    assert.ok(deadline.getTime() < shiftStart.getTime());
  });

  it('late cancel within 24h', () => {
    const now = new Date('2026-06-01T10:00:00.000Z');
    const start = new Date('2026-06-01T20:00:00.000Z');
    assert.equal(isLateCancel(start, now, 24), true);
  });
});

describe('privacy serializers', () => {
  it('strips restricted keys', () => {
    const cleaned = stripRestrictedKeys({
      firstName: 'Ada',
      clearanceNumber: 'SECRET',
      nested: { publicId: 'abc', ok: 1 },
    });
    assert.equal(cleaned.firstName, 'Ada');
    assert.equal(cleaned.clearanceNumber, undefined);
    assert.equal(cleaned.nested.publicId, undefined);
    assert.equal(cleaned.nested.ok, 1);
  });

  it('assertNoRestrictedFields throws', () => {
    assert.throws(
      () => assertNoRestrictedFields({ documentUrl: 'https://x' }),
      /Restricted field/,
    );
  });

  it('client serializer hides worker before confirm', () => {
    const open = serializeClientRosterItem(
      { _id: '1', status: 'OPEN', displayStatus: 'OPEN', startAt: new Date(), endAt: new Date() },
      { confirmedWorker: { firstName: 'Sam', photoUrl: null } },
    );
    assert.equal(open.worker, undefined);

    const confirmed = serializeClientRosterItem(
      {
        _id: '2',
        status: 'CONFIRMED',
        displayStatus: 'CONFIRMED',
        startAt: new Date(),
        endAt: new Date(),
      },
      { confirmedWorker: { firstName: 'Sam', photoUrl: null } },
    );
    assert.equal(confirmed.worker.firstName, 'Sam');
    for (const key of RESTRICTED_PAYLOAD_KEYS) {
      assert.equal(Object.prototype.hasOwnProperty.call(confirmed, key), false);
    }
  });

  it('worker offer card has suburb not clearance', () => {
    const card = serializeWorkerOfferCard(
      { _id: 'o1', status: OFFER_STATUS.PENDING, responseDeadline: new Date() },
      {
        _id: 's1',
        startAt: new Date(),
        endAt: new Date(),
        timezone: 'Australia/Sydney',
        location: { suburb: 'Melbourne' },
        serviceType: 'COMMUNITY_ACCESS',
        clearanceNumber: 'NOPE',
      },
    );
    assert.equal(card.shift.suburb, 'Melbourne');
    assert.equal(card.shift.clearanceNumber, undefined);
  });
});

describe('enums locked', () => {
  it('required assignment statuses exist', () => {
    assert.ok(ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL);
    assert.ok(ASSIGNMENT_STATUS.CONFIRMED);
  });
});
