const WorkerProfile = require('../../models/worker-profile-model');
const {
  DoNotMatch,
  LeaveException,
  ShiftAssignment,
  ServiceRelationship,
} = require('../../models/Rostering');
const { ASSIGNMENT_STATUS } = require('../../constants/rostering');
const { rangesOverlap } = require('./rosterTimeUtils');

const HARD_CHECKS = [
  'active',
  'requiredDocumentsValid',
  'notExcluded',
  'availabilityMatch',
  'noScheduleConflict',
  'travelTimeAcceptable',
];

const evaluateWorkerForShift = async (workerUserId, shift, { now = new Date() } = {}) => {
  const profile = await WorkerProfile.findOne({ user: workerUserId })
    .select(
      'user skillTags eligibilitySummary matchIndex availability expectedHourlyRate verificationStatus',
    )
    .lean();

  const checks = {
    active: true,
    requiredDocumentsValid: true,
    notExcluded: true,
    availabilityMatch: true,
    noScheduleConflict: true,
    travelTimeAcceptable: true,
  };
  const reasons = [];
  const warnings = [];
  const ineligibility = [];

  if (!profile) {
    checks.active = false;
    ineligibility.push('Worker profile not found');
  } else {
    const eligible = profile.eligibilitySummary?.eligible;
    if (eligible === false) {
      checks.requiredDocumentsValid = false;
      ineligibility.push('Mandatory compliance not met');
    } else {
      reasons.push('Compliance eligibility ok or not yet evaluated');
    }

    const exclusion = await DoNotMatch.findOne({
      participantId: shift.participantId,
      workerId: workerUserId,
      active: true,
    }).lean();
    if (exclusion) {
      checks.notExcluded = false;
      ineligibility.push('Do-not-match exclusion');
    }

    const leave = await LeaveException.findOne({
      workerId: workerUserId,
      startAt: { $lt: shift.endAt },
      endAt: { $gt: shift.startAt },
    }).lean();
    if (leave) {
      checks.availabilityMatch = false;
      ineligibility.push('Leave / unavailability covers this window');
    }

    const confirmed = await ShiftAssignment.find({
      workerId: workerUserId,
      status: ASSIGNMENT_STATUS.CONFIRMED,
    })
      .populate({ path: 'shiftId', select: 'startAt endAt status' })
      .lean();

    for (const row of confirmed) {
      const other = row.shiftId;
      if (!other?.startAt || !other?.endAt) continue;
      if (String(other._id) === String(shift._id)) continue;
      if (rangesOverlap(shift.startAt, shift.endAt, other.startAt, other.endAt)) {
        checks.noScheduleConflict = false;
        const day = new Date(other.startAt).toLocaleString('en-AU', {
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
        });
        ineligibility.push(`Overlaps confirmed shift (${day})`);
        break;
      }
    }

    if (Array.isArray(shift.requiredSkills) && shift.requiredSkills.length) {
      const tags = new Set((profile.skillTags || []).map((t) => String(t).toLowerCase()));
      const missing = shift.requiredSkills.filter((s) => !tags.has(String(s).toLowerCase()));
      if (missing.length) {
        warnings.push(`Missing preferred skills: ${missing.join(', ')}`);
      } else {
        reasons.push('Required skills verified');
      }
    }

    const relationship = await ServiceRelationship.findOne({
      participantId: shift.participantId,
      workerId: workerUserId,
      status: 'ACTIVE',
    }).lean();

    if (relationship) {
      reasons.push(`Existing relationship: ${relationship.relationshipType}`);
    }
  }

  const eligible = HARD_CHECKS.every((key) => checks[key]);
  let score = eligible ? 50 : 0;
  if (eligible) {
    if (reasons.some((r) => r.includes('PRIMARY'))) score += 25;
    else if (reasons.some((r) => r.includes('relationship'))) score += 15;
    if (warnings.length === 0) score += 10;
    score = Math.min(100, score);
  }

  return {
    workerId: String(workerUserId),
    eligible,
    checks,
    score,
    reasons: eligible ? reasons : [],
    warnings,
    ineligibility,
    evaluatedAt: now.toISOString(),
  };
};

const matchShift = async (shift, { workerIds, limit = 50 } = {}) => {
  let candidates = workerIds;
  if (!candidates?.length) {
    const profiles = await WorkerProfile.find({
      $or: [
        { 'eligibilitySummary.eligible': true },
        { 'eligibilitySummary.eligible': null },
      ],
    })
      .select('user')
      .limit(limit)
      .lean();
    candidates = profiles.map((p) => p.user).filter(Boolean);
  }

  const results = [];
  for (const workerId of candidates) {
    // eslint-disable-next-line no-await-in-loop
    const row = await evaluateWorkerForShift(workerId, shift);
    results.push(row);
  }

  results.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.score - a.score;
  });

  return results;
};

const buildEligibilitySnapshot = (matchResult, now = new Date()) => {
  const evaluatedAt = now;
  return Object.entries(matchResult.checks || {}).map(([checkName, passed]) => ({
    checkName,
    passed: Boolean(passed),
    evaluatedAt,
  }));
};

module.exports = {
  HARD_CHECKS,
  evaluateWorkerForShift,
  matchShift,
  buildEligibilitySnapshot,
};
