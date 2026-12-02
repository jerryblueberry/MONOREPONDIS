const CronLock = require('../../models/Platform/cron-lock-model');
const { RosterShift, ShiftOffer, ShiftAssignment, RecurringShiftTemplate } = require('../../models/Rostering');
const { SHIFT_STATUS, OFFER_STATUS, ASSIGNMENT_STATUS } = require('../../constants/rostering');
const { assertOfferTransition, assertShiftTransition } = require('./rosterStateMachine');
const { evaluateWorkerForShift } = require('./matchingService');
const { markNeedsReview, generateRecurringOccurrences } = require('./rosterService');
const { recordRosterEvent } = require('./rosterEventService');

const expireOffers = async () => {
  const locked = await CronLock.acquire('roster-expire-offers', 'roster-cron', 5 * 60 * 1000);
  if (!locked) return { skipped: true };

  try {
    const now = new Date();
    const expired = await ShiftOffer.find({
      status: OFFER_STATUS.PENDING,
      responseDeadline: { $lt: now },
    }).limit(200);

    let count = 0;
    for (const offer of expired) {
      assertOfferTransition(offer.status, OFFER_STATUS.EXPIRED, 'system');
      offer.status = OFFER_STATUS.EXPIRED;
      offer.version += 1;
      // eslint-disable-next-line no-await-in-loop
      await offer.save();
      count += 1;

      // eslint-disable-next-line no-await-in-loop
      const pendingLeft = await ShiftOffer.countDocuments({
        shiftId: offer.shiftId,
        status: OFFER_STATUS.PENDING,
      });
      if (pendingLeft === 0) {
        // eslint-disable-next-line no-await-in-loop
        const shift = await RosterShift.findById(offer.shiftId);
        if (shift && shift.status === SHIFT_STATUS.OFFERED) {
          assertShiftTransition(shift.status, SHIFT_STATUS.OPEN, 'system');
          shift.status = SHIFT_STATUS.OPEN;
          shift.version += 1;
          // eslint-disable-next-line no-await-in-loop
          await shift.save();
        }
      }
    }
    return { expired: count };
  } finally {
    await CronLock.release('roster-expire-offers', 'roster-cron');
  }
};

const complianceRecheck = async () => {
  const locked = await CronLock.acquire('roster-compliance-recheck', 'roster-cron', 10 * 60 * 1000);
  if (!locked) return { skipped: true };

  try {
    const now = new Date();
    const horizon = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const shifts = await RosterShift.find({
      status: SHIFT_STATUS.CONFIRMED,
      startAt: { $gte: now, $lte: horizon },
    }).limit(200);

    let flagged = 0;
    for (const shift of shifts) {
      // eslint-disable-next-line no-await-in-loop
      const assignment = await ShiftAssignment.findOne({
        shiftId: shift._id,
        status: ASSIGNMENT_STATUS.CONFIRMED,
      });
      if (!assignment) continue;
      // eslint-disable-next-line no-await-in-loop
      const match = await evaluateWorkerForShift(assignment.workerId, shift, { now });
      if (!match.eligible) {
        // eslint-disable-next-line no-await-in-loop
        await markNeedsReview(shift._id, `cron-compliance-${now.toISOString()}`);
        flagged += 1;
      }
    }
    return { flagged };
  } finally {
    await CronLock.release('roster-compliance-recheck', 'roster-cron');
  }
};

const sendShiftReminders = async () => {
  const locked = await CronLock.acquire('roster-reminders', 'roster-cron', 5 * 60 * 1000);
  if (!locked) return { skipped: true };

  try {
    const now = new Date();
    const in2h = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const shifts = await RosterShift.find({
      status: SHIFT_STATUS.CONFIRMED,
      startAt: { $gte: now, $lte: in24h },
    }).limit(200);

    let reminded = 0;
    for (const shift of shifts) {
      const hours = (shift.startAt.getTime() - now.getTime()) / (60 * 60 * 1000);
      const bucket = hours <= 2 ? '2h' : '24h';
      // eslint-disable-next-line no-await-in-loop
      await recordRosterEvent({
        actorId: shift.createdByAdminId || shift._id,
        actorRole: 'system',
        entityType: 'RosterShift',
        entityId: shift._id,
        action: `REMINDER_${bucket}`,
        afterStatus: shift.status,
        requestId: `reminder-${bucket}-${String(shift._id)}-${shift.startAt.toISOString().slice(0, 13)}`,
        dualWritePlatform: false,
      });
      reminded += 1;
      void in2h;
    }
    return { reminded };
  } finally {
    await CronLock.release('roster-reminders', 'roster-cron');
  }
};

const generateAllRecurring = async () => {
  const locked = await CronLock.acquire('roster-recurring-generate', 'roster-cron', 15 * 60 * 1000);
  if (!locked) return { skipped: true };

  try {
    const templates = await RecurringShiftTemplate.find({ generationStatus: 'ACTIVE' }).limit(50);
    let total = 0;
    for (const template of templates) {
      // eslint-disable-next-line no-await-in-loop
      const created = await generateRecurringOccurrences({
        templateId: template._id,
        weeks: 6,
        adminId: template.createdByAdminId || template._id,
        requestId: `cron-recurring-${new Date().toISOString()}`,
      });
      total += created.length;
    }
    return { created: total };
  } finally {
    await CronLock.release('roster-recurring-generate', 'roster-cron');
  }
};

module.exports = {
  expireOffers,
  complianceRecheck,
  sendShiftReminders,
  generateAllRecurring,
};
