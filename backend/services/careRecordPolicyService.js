const CareRecordPolicy = require('../models/CareRecord/care-record-policy-model');
const AuditService = require('./auditService');
const AppError = require('../utils/appError');
const access = require('../utils/careRecordAccess');

const DEFAULTS = {
  key: 'default',
  version: '1',
  noteRequiredForApprove:
    String(process.env.NOTE_REQUIRED_BEFORE_APPROVE || 'true').toLowerCase() !== 'false',
  lateThresholdHours: Number(process.env.CARE_RECORD_NOTE_LATE_HOURS) || 24,
  overdueThresholdHours: Number(process.env.CARE_RECORD_NOTE_OVERDUE_HOURS) || 48,
};

let cache = { at: 0, policy: null };
const CACHE_MS = 30_000;

async function getActivePolicy() {
  if (cache.policy && Date.now() - cache.at < CACHE_MS) return cache.policy;

  let policy = await CareRecordPolicy.findOne({ key: 'default' }).lean();
  if (!policy) {
    const created = await CareRecordPolicy.create(DEFAULTS);
    policy = created.toObject();
  }
  cache = { at: Date.now(), policy };
  return policy;
}

async function updatePolicy(user, patch = {}) {
  if (!access.isAdmin(user)) {
    throw new AppError('Only admins can update care-record policy', 403, undefined, true, 'NOT_AUTHORIZED');
  }

  const current = await getActivePolicy();
  const nextVersion = String(Number(current.version || 1) + 1);
  const allowed = [
    'noteRequiredForApprove',
    'lateThresholdHours',
    'overdueThresholdHours',
    'minNoteContentLength',
    'maxShiftHours',
    'breakOverlapAllowed',
    'reminderIntervalsHours',
    'quietHours',
    'incidentSlaHours',
  ];
  const $set = { version: nextVersion, updatedBy: access.userIdOf(user) };
  for (const key of allowed) {
    if (patch[key] !== undefined) $set[key] = patch[key];
  }

  const updated = await CareRecordPolicy.findOneAndUpdate(
    { key: 'default' },
    { $set },
    { new: true, upsert: true },
  );

  cache = { at: 0, policy: null };

  await AuditService.logTimesheetAction({
    entityId: updated._id,
    action: 'policy_updated',
    createdBy: access.userIdOf(user),
    description: `Care record policy updated to version ${nextVersion}`,
    changes: { from: current, to: updated.toObject() },
    failClosed: true,
  });

  return updated;
}

module.exports = {
  getActivePolicy,
  updatePolicy,
};
