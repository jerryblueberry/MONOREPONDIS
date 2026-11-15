/**
 * Care-record integrity unit checks (no DB / no HTTP).
 * Run: node scripts/test-care-record-integrity.js
 */

const assert = require('assert');
const {
  computeComplianceState,
  applyForceOverride,
  computeHoursFingerprint,
  buildComplianceSnapshot,
  isAckStale,
  validateBreaks,
  toListFlags,
} = require('../services/careRecordIntegrityService');
const {
  COMPLIANCE_BLOCKERS,
  COMPLIANCE_WARNINGS,
  isStrictApproveEnabled,
  isNoteRequiredBeforeApprove,
} = require('../constants/careRecordBlockers');
const {
  canTransition,
  TIMESHEET_TRANSITIONS,
  NOTE_TRANSITIONS,
} = require('../constants/careRecordTransitions');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    throw error;
  }
}

function baseTimesheet(overrides = {}) {
  return {
    status: 'submitted',
    clockIn: new Date('2026-01-01T09:00:00Z'),
    clockOut: new Date('2026-01-01T17:00:00Z'),
    breaks: [],
    participantAcknowledgement: { signedAt: new Date() },
    ...overrides,
  };
}

function run() {
  console.log('\nCare-record integrity unit checks\n');

  check('missing ack blocks', () => {
    const c = computeComplianceState(baseTimesheet({ participantAcknowledgement: undefined }), [
      { _id: 'n1', status: 'submitted', submittedAt: new Date() },
    ]);
    assert.ok(c.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.ACK_REQUIRED));
    assert.strictEqual(c.canApprove, false);
  });

  check('draft-only note blocks', () => {
    const c = computeComplianceState(baseTimesheet(), [{ _id: 'n1', status: 'draft' }]);
    assert.ok(c.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.NOTE_REQUIRED));
  });

  check('locked + draft extra warns and allows', () => {
    const c = computeComplianceState(baseTimesheet(), [
      { _id: 'n1', status: 'submitted', submittedAt: new Date() },
      { _id: 'n2', status: 'draft' },
    ]);
    assert.strictEqual(c.canApprove, true);
    assert.ok(c.warnings.some((w) => w.code === COMPLIANCE_WARNINGS.DRAFT_NOTES_PRESENT));
  });

  check('legacy reviewed counts as locked', () => {
    const c = computeComplianceState(baseTimesheet(), [{ _id: 'n1', status: 'reviewed' }]);
    assert.strictEqual(c.hasLockedNote, true);
    assert.strictEqual(c.canApprove, true);
  });

  check('legacy pending_review is approvable status', () => {
    const c = computeComplianceState(baseTimesheet({ status: 'pending_review' }), [
      { _id: 'n1', status: 'approved' },
    ]);
    assert.strictEqual(c.canApprove, true);
  });

  check('rejected not approvable', () => {
    const c = computeComplianceState(baseTimesheet({ status: 'rejected' }), [
      { _id: 'n1', status: 'submitted' },
    ]);
    assert.ok(c.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.INVALID_STATUS));
  });

  check('returned not approvable', () => {
    const c = computeComplianceState(baseTimesheet({ status: 'returned' }), [
      { _id: 'n1', status: 'submitted' },
    ]);
    assert.ok(c.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.INVALID_STATUS));
  });

  check('already approved blocks', () => {
    const c = computeComplianceState(baseTimesheet({ status: 'approved' }), [
      { _id: 'n1', status: 'submitted' },
    ]);
    assert.ok(c.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.ALREADY_APPROVED));
  });

  check('invalid breaks block', () => {
    const c = computeComplianceState(
      baseTimesheet({
        breaks: [
          {
            startTime: new Date('2026-01-01T08:00:00Z'),
            endTime: new Date('2026-01-01T08:30:00Z'),
            duration: 30,
          },
        ],
      }),
      [{ _id: 'n1', status: 'submitted' }],
    );
    assert.ok(c.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.BREAKS_INVALID));
  });

  check('overlapping breaks invalid', () => {
    const result = validateBreaks(
      baseTimesheet({
        breaks: [
          {
            startTime: new Date('2026-01-01T12:00:00Z'),
            endTime: new Date('2026-01-01T12:30:00Z'),
            duration: 30,
          },
          {
            startTime: new Date('2026-01-01T12:15:00Z'),
            endTime: new Date('2026-01-01T12:45:00Z'),
            duration: 30,
          },
        ],
      }),
    );
    assert.strictEqual(result.ok, false);
  });

  check('force without permission blocked', () => {
    const base = computeComplianceState(baseTimesheet(), []);
    const { compliance } = applyForceOverride(base, {
      forceWithoutNote: true,
      forceReason: 'urgent',
      user: { role: 'admin' },
    });
    assert.ok(compliance.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.FORCE_NOT_PERMITTED));
  });

  check('force missing reason blocked', () => {
    process.env.CARE_RECORD_FORCE_APPROVE_FOR_ADMINS = 'true';
    const base = computeComplianceState(baseTimesheet(), []);
    const { compliance } = applyForceOverride(base, {
      forceWithoutNote: true,
      forceReason: '',
      user: { role: 'admin' },
    });
    assert.ok(compliance.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.FORCE_REASON_REQUIRED));
    delete process.env.CARE_RECORD_FORCE_APPROVE_FOR_ADMINS;
  });

  check('force with permission + reason allows', () => {
    process.env.CARE_RECORD_FORCE_APPROVE_FOR_ADMINS = 'true';
    const base = computeComplianceState(baseTimesheet(), []);
    const { compliance, forceApplied } = applyForceOverride(base, {
      forceWithoutNote: true,
      forceReason: 'documented override',
      user: { role: 'admin' },
    });
    assert.strictEqual(forceApplied, true);
    assert.strictEqual(compliance.canApprove, true);
    delete process.env.CARE_RECORD_FORCE_APPROVE_FOR_ADMINS;
  });

  check('force via permissions array', () => {
    const base = computeComplianceState(baseTimesheet(), []);
    const { forceApplied, compliance } = applyForceOverride(base, {
      forceWithoutNote: true,
      forceReason: 'ok',
      user: { role: 'admin', permissions: ['timesheet:forceApprove'] },
    });
    assert.strictEqual(forceApplied, true);
    assert.strictEqual(compliance.canApprove, true);
  });

  check('fingerprint changes with hours', () => {
    const a = computeHoursFingerprint(baseTimesheet());
    const b = computeHoursFingerprint(
      baseTimesheet({ clockOut: new Date('2026-01-01T18:00:00Z') }),
    );
    assert.notStrictEqual(a, b);
  });

  check('ack stale when fingerprint mismatches', () => {
    const ts = baseTimesheet({
      acknowledgementFingerprint: 'deadbeef',
    });
    assert.strictEqual(isAckStale(ts), true);
    const c = computeComplianceState(ts, [{ _id: 'n1', status: 'submitted' }]);
    assert.ok(c.blockers.some((b) => b.code === COMPLIANCE_BLOCKERS.ACK_STALE));
  });

  check('snapshot freezes decision state', () => {
    const notes = [{ _id: 'n1', status: 'submitted' }];
    const compliance = computeComplianceState(baseTimesheet(), notes);
    const snap = buildComplianceSnapshot(baseTimesheet(), notes, compliance, {
      forced: true,
      forceReason: 'x',
      policyVersion: '3',
    });
    assert.strictEqual(snap.forced, true);
    assert.strictEqual(snap.policyVersion, '3');
    assert.deepStrictEqual(snap.lockedNoteIds, ['n1']);
    assert.ok(snap.at instanceof Date);
  });

  check('toListFlags shape', () => {
    const flags = toListFlags(computeComplianceState(baseTimesheet(), [
      { _id: 'n1', status: 'submitted' },
    ]));
    assert.strictEqual(flags.canApprove, true);
    assert.ok(Array.isArray(flags.blockers));
  });

  check('timesheet transitions', () => {
    assert.ok(canTransition(TIMESHEET_TRANSITIONS, 'returned', 'submitted'));
    assert.ok(canTransition(TIMESHEET_TRANSITIONS, 'submitted', 'returned'));
    assert.ok(canTransition(TIMESHEET_TRANSITIONS, 'submitted', 'rejected'));
    assert.ok(canTransition(TIMESHEET_TRANSITIONS, 'submitted', 'approved'));
    assert.ok(!canTransition(TIMESHEET_TRANSITIONS, 'rejected', 'submitted'));
    assert.ok(!canTransition(TIMESHEET_TRANSITIONS, 'approved', 'returned'));
  });

  check('note transitions', () => {
    assert.ok(canTransition(NOTE_TRANSITIONS, 'draft', 'submitted'));
    assert.ok(canTransition(NOTE_TRANSITIONS, 'submitted', 'approved'));
    assert.ok(canTransition(NOTE_TRANSITIONS, 'submitted', 'draft'));
    assert.ok(canTransition(NOTE_TRANSITIONS, 'reviewed', 'draft'));
    assert.ok(!canTransition(NOTE_TRANSITIONS, 'approved', 'draft'));
  });

  check('strict + note-required defaults true', () => {
    delete process.env.CARE_RECORD_STRICT_APPROVE;
    delete process.env.NOTE_REQUIRED_BEFORE_APPROVE;
    assert.strictEqual(isStrictApproveEnabled(), true);
    assert.strictEqual(isNoteRequiredBeforeApprove(), true);
  });

  check('strict off turns missing note into warning', () => {
    process.env.CARE_RECORD_STRICT_APPROVE = 'false';
    const c = computeComplianceState(baseTimesheet(), []);
    assert.strictEqual(c.canApprove, true);
    assert.ok(c.warnings.some((w) => w.code === COMPLIANCE_WARNINGS.NOTE_MISSING_WARN));
    delete process.env.CARE_RECORD_STRICT_APPROVE;
  });

  console.log(`\n${passed} checks passed.\n`);
}

run();
