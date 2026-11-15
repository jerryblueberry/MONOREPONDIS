#!/usr/bin/env node
/**
 * DB-backed integrity integration (services, no HTTP login).
 *
 * Creates ephemeral User/Timesheet/ProgressNote docs, exercises approve gates,
 * atomic race, return, ack fingerprint, note return block, bulk dry-run,
 * then deletes the fixtures.
 *
 * Usage (backend running not required):
 *   node scripts/test-care-record-integrity-db.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const assert = require('assert');

const User = require('../models/user-model');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const ProgressNote = require('../models/ProgressNote/progress-note-model');
const TimesheetCompliance = require('../services/timesheetComplianceService');
const ProgressNoteService = require('../services/progressNoteService');
const { COMPLIANCE_BLOCKERS } = require('../constants/careRecordBlockers');

const stamp = Date.now();
const created = {
  users: [],
  timesheets: [],
  notes: [],
};

let passed = 0;
function ok(msg) {
  passed += 1;
  console.log(`  ✓ ${msg}`);
}

async function cleanup() {
  if (created.notes.length) {
    await ProgressNote.deleteMany({ _id: { $in: created.notes } }).setOptions({ includeInactive: true });
  }
  if (created.timesheets.length) {
    await Timesheet.deleteMany({ _id: { $in: created.timesheets } }).setOptions({ includeInactive: true });
  }
  if (created.users.length) {
    await User.deleteMany({ _id: { $in: created.users } });
  }
}

async function makeUser(role, label) {
  const email = `integrity.${role}.${stamp}.${label}@example.test`;
  // Minimal fields — avoid unique collisions with production emails
  const doc = await User.create({
    firstName: 'Integrity',
    lastName: `${role}-${label}`,
    email,
    password: `TmpPass${stamp}Aa1!`,
    role,
    isVerified: true,
    active: true,
  });
  created.users.push(doc._id);
  return doc;
}

async function makeTimesheet(worker, client, overrides = {}) {
  const clockIn = new Date(Date.now() - 3 * 3600_000);
  const clockOut = new Date(Date.now() - 3600_000);
  const doc = await Timesheet.create({
    workerId: worker._id,
    clientId: client._id,
    clientName: `${client.firstName} ${client.lastName}`,
    clockIn,
    clockOut,
    workType: 'support',
    status: 'submitted',
    createdBy: worker._id,
    updatedBy: worker._id,
    totalHours: 2,
    ...overrides,
  });
  created.timesheets.push(doc._id);
  return doc;
}

async function makeNote(worker, client, timesheet, overrides = {}) {
  const doc = await ProgressNote.create({
    workerId: worker._id,
    clientId: client._id,
    clientName: `${client.firstName} ${client.lastName}`,
    timesheetId: timesheet._id,
    title: `Integrity note ${stamp}`,
    content: 'Integrity test note content for locked status paths.',
    category: 'daily_activities',
    status: 'submitted',
    submittedAt: new Date(),
    lockedAt: new Date(),
    createdBy: worker._id,
    updatedBy: worker._id,
    ...overrides,
  });
  created.notes.push(doc._id);
  return doc;
}

async function expectCode(promise, code) {
  try {
    await promise;
    throw new Error(`expected throw ${code}`);
  } catch (error) {
    assert.strictEqual(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
  }
}

async function run() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGO_URI / MONGODB_URI required');
  }

  console.log('\nCare-record integrity DB integration\n');
  await mongoose.connect(uri);

  const admin = await makeUser('admin', 'a');
  const worker = await makeUser('worker', 'w');
  const client = await makeUser('client', 'c');
  // Mimic req.user shape
  const adminUser = { ...admin.toObject(), id: String(admin._id), role: 'admin' };
  const workerUser = { ...worker.toObject(), id: String(worker._id), role: 'worker' };

  // --- Approve blocked without ack ---
  {
    const ts = await makeTimesheet(worker, client);
    await makeNote(worker, client, ts);
    await expectCode(
      TimesheetCompliance.approveTimesheet(adminUser, ts._id, {}),
      COMPLIANCE_BLOCKERS.ACK_REQUIRED,
    );
    ok('approve blocked without ack');
  }

  // --- Approve blocked without locked note ---
  {
    const ts = await makeTimesheet(worker, client, {
      participantAcknowledgement: {
        signedByRole: 'participant',
        signatureMethod: 'typed',
        signerName: 'Client Test',
        signedAt: new Date(),
      },
    });
    await makeNote(worker, client, ts, {
      status: 'draft',
      submittedAt: undefined,
      lockedAt: undefined,
    });
    await expectCode(
      TimesheetCompliance.approveTimesheet(adminUser, ts._id, {}),
      COMPLIANCE_BLOCKERS.NOTE_REQUIRED,
    );
    ok('approve blocked with draft-only note');
  }

  // --- Happy approve + complianceSnapshot ---
  let approvedId;
  {
    const ts = await makeTimesheet(worker, client, {
      participantAcknowledgement: {
        signedByRole: 'participant',
        signatureMethod: 'typed',
        signerName: 'Client Test',
        signedAt: new Date(),
      },
    });
    const fingerprint = TimesheetCompliance.computeHoursFingerprint(ts);
    ts.acknowledgementFingerprint = fingerprint;
    await ts.save();
    await makeNote(worker, client, ts);

    const result = await TimesheetCompliance.approveTimesheet(adminUser, ts._id, {});
    assert.strictEqual(result.timesheet.status, 'approved');
    assert.ok(result.timesheet.complianceSnapshot);
    assert.ok(result.timesheet.complianceSnapshot.hasAck);
    assert.ok(Array.isArray(result.timesheet.complianceSnapshot.lockedNoteIds));
    assert.ok(result.timesheet.statusHistory?.some((h) => h.to === 'approved'));
    approvedId = ts._id;
    ok('approve succeeds with snapshot + history');
  }

  // --- Atomic race: second approve fails ---
  {
    await expectCode(
      TimesheetCompliance.approveTimesheet(adminUser, approvedId, {}),
      COMPLIANCE_BLOCKERS.ALREADY_APPROVED,
    );
    ok('second approve rejected (already approved)');
  }

  // --- Note return blocked after timesheet approved ---
  {
    const note = await ProgressNote.findOne({ timesheetId: approvedId, status: 'submitted' });
    // Ensure a submitted note exists on approved timesheet for return test
    let target = note;
    if (!target) {
      target = await makeNote(worker, client, { _id: approvedId });
    }
    await expectCode(
      ProgressNoteService.review(adminUser, target._id, { decision: 'return', comment: 'nope' }),
      'INVALID_TRANSITION',
    );
    ok('note return blocked when timesheet approved');
  }

  // --- Return timesheet + resubmit ---
  {
    const ts = await makeTimesheet(worker, client, {
      participantAcknowledgement: {
        signedByRole: 'participant',
        signatureMethod: 'typed',
        signerName: 'Client Test',
        signedAt: new Date(),
      },
    });
    await makeNote(worker, client, ts);
    const returned = await TimesheetCompliance.returnTimesheet(adminUser, ts._id, 'Fix hours');
    assert.strictEqual(returned.timesheet.status, 'returned');
    assert.strictEqual(returned.timesheet.returnReason, 'Fix hours');
    ok('timesheet returned with reason');

    const fresh = await Timesheet.findById(ts._id);
    const resub = await TimesheetCompliance.submitTimesheetForReview(workerUser, fresh, {
      previousSnapshot: {
        clockIn: fresh.clockIn,
        clockOut: fresh.clockOut,
        breaks: fresh.breaks,
        totalHours: fresh.totalHours,
        totalPay: fresh.totalPay,
      },
    });
    assert.strictEqual(resub.timesheet.status, 'submitted');
    assert.ok((resub.timesheet.resubmissionCount || 0) >= 1);
    ok('worker resubmits from returned');
  }

  // --- Terminal reject cannot resubmit ---
  {
    const ts = await makeTimesheet(worker, client);
    await TimesheetCompliance.rejectTimesheet(adminUser, ts._id, 'Duplicate session', {
      mode: 'reject',
      rejectionReasonCode: 'duplicate',
    });
    const fresh = await Timesheet.findById(ts._id);
    assert.strictEqual(fresh.status, 'rejected');
    assert.strictEqual(fresh.rejectionReasonCode, 'duplicate');
    await expectCode(
      TimesheetCompliance.submitTimesheetForReview(workerUser, fresh, {}),
      'INVALID_TRANSITION',
    );
    ok('terminal rejected cannot resubmit');
  }

  // --- Ack fingerprint invalidation ---
  {
    const ts = await makeTimesheet(worker, client, { status: 'draft' });
    const ack = await TimesheetCompliance.acknowledgeTimesheet(adminUser, ts._id, {
      signedByRole: 'participant',
      signatureMethod: 'typed',
      signerName: 'Client Test',
    });
    assert.ok(ack.timesheet.acknowledgementFingerprint);
    ok('ack stores fingerprint');

    const fresh = await Timesheet.findById(ts._id);
    fresh.clockOut = new Date(fresh.clockOut.getTime() + 30 * 60_000);
    const cleared = TimesheetCompliance.clearAcknowledgementIfStale(fresh);
    assert.strictEqual(cleared, true);
    assert.ok(!fresh.participantAcknowledgement?.signedAt);
    ok('hour edit clears acknowledgement');
  }

  // --- Bulk dry-run partial success shape ---
  {
    const good = await makeTimesheet(worker, client, {
      participantAcknowledgement: {
        signedByRole: 'participant',
        signatureMethod: 'typed',
        signerName: 'Client Test',
        signedAt: new Date(),
      },
    });
    await makeNote(worker, client, good);
    good.acknowledgementFingerprint = TimesheetCompliance.computeHoursFingerprint(good);
    await good.save();

    const bad = await makeTimesheet(worker, client); // no ack / no note
    const bulk = await TimesheetCompliance.bulkApproveTimesheets(
      adminUser,
      [good._id, bad._id],
      { dryRun: true },
    );
    assert.strictEqual(bulk.dryRun, true);
    assert.strictEqual(bulk.approved.length, 1);
    assert.strictEqual(bulk.blocked.length, 1);
    assert.ok(bulk.blocked[0].blockers?.length);
    // Ensure dry-run did not mutate
    const still = await Timesheet.findById(good._id);
    assert.strictEqual(still.status, 'submitted');
    ok('bulk dry-run: 1 approved candidate, 1 blocked, no mutation');

    const live = await TimesheetCompliance.bulkApproveTimesheets(
      adminUser,
      [good._id, bad._id],
      { dryRun: false },
    );
    assert.strictEqual(live.approved.length + live.forced.length, 1);
    assert.strictEqual(live.blocked.length, 1);
    const after = await Timesheet.findById(good._id);
    assert.strictEqual(after.status, 'approved');
    ok('bulk approve: partial success');
  }

  // --- Client visibility statuses ---
  {
    const access = require('../utils/careRecordAccess');
    assert.ok(!access.CLIENT_VISIBLE_TIMESHEET_STATUSES.includes('returned'));
    assert.ok(!access.CLIENT_VISIBLE_TIMESHEET_STATUSES.includes('rejected'));
    assert.ok(access.CLIENT_VISIBLE_TIMESHEET_STATUSES.includes('approved'));
    ok('client visible statuses hide returned/rejected');
  }

  // --- Compliance dashboard service path ---
  {
    const { getActivePolicy } = require('../services/careRecordPolicyService');
    const policy = await getActivePolicy();
    assert.ok(policy.version);
    ok(`policy bootstrap version=${policy.version}`);
  }

  console.log(`\n${passed} DB checks passed.\n`);
}

run()
  .catch((error) => {
    console.error('\n✗', error.message);
    if (error.stack) console.error(error.stack.split('\n').slice(0, 6).join('\n'));
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await cleanup();
      console.log('fixtures cleaned');
    } catch (cleanupError) {
      console.error('cleanup failed', cleanupError.message);
    }
    await mongoose.disconnect().catch(() => {});
  });
