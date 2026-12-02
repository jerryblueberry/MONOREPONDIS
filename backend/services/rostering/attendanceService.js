const AppError = require('../../utils/appError');
const Timesheet = require('../../models/TimeSheet/time-sheet-model');
const { RosterShift, ShiftAssignment } = require('../../models/Rostering');
const { SHIFT_STATUS, ASSIGNMENT_STATUS } = require('../../constants/rostering');
const {
  assertShiftTransition,
  assertAssignmentTransition,
} = require('./rosterStateMachine');
const { evaluateWorkerForShift } = require('./matchingService');
const { markNeedsReview } = require('./rosterService');
const { recordRosterEvent } = require('./rosterEventService');

const checkIn = async ({ workerId, shiftId, requestId }) => {
  const shift = await RosterShift.findById(shiftId);
  if (!shift) throw new AppError('Shift not found', 404);

  if (shift.status === SHIFT_STATUS.NEEDS_REVIEW) {
    throw new AppError('Shift needs compliance review before check-in', 409);
  }

  const assignment = await ShiftAssignment.findOne({
    shiftId,
    workerId,
    status: ASSIGNMENT_STATUS.CONFIRMED,
  });
  if (!assignment) throw new AppError('No confirmed assignment for this worker', 403);

  const match = await evaluateWorkerForShift(workerId, shift);
  if (!match.eligible) {
    await markNeedsReview(shiftId, requestId);
    throw new AppError('Compliance lapsed; shift moved to needs review', 409);
  }

  assertShiftTransition(shift.status, SHIFT_STATUS.IN_PROGRESS, 'worker');
  shift.status = SHIFT_STATUS.IN_PROGRESS;
  shift.version += 1;
  await shift.save();

  let timesheet = await Timesheet.findOne({ rosterShiftId: shift._id, workerId });
  if (!timesheet) {
    timesheet = await Timesheet.create({
      workerId,
      clientId: shift.participantId,
      rosterShiftId: shift._id,
      clockIn: new Date(),
      workType: 'support',
      supportCategory: shift.supportCategory,
      supportItemCode: shift.supportItemCode,
      createdBy: workerId,
      location: {
        address: shift.location?.address,
        coordinates: {
          latitude: shift.location?.latitude,
          longitude: shift.location?.longitude,
        },
      },
    });
  }

  await recordRosterEvent({
    actorId: workerId,
    actorRole: 'worker',
    entityType: 'RosterShift',
    entityId: shift._id,
    action: 'CHECK_IN',
    afterStatus: SHIFT_STATUS.IN_PROGRESS,
    requestId,
    meta: { timesheetId: String(timesheet._id) },
  });

  return { shift, timesheet };
};

const checkOut = async ({ workerId, shiftId, requestId }) => {
  const shift = await RosterShift.findById(shiftId);
  if (!shift) throw new AppError('Shift not found', 404);

  const assignment = await ShiftAssignment.findOne({
    shiftId,
    workerId,
    status: { $in: [ASSIGNMENT_STATUS.CONFIRMED, ASSIGNMENT_STATUS.COMPLETED] },
  });
  if (!assignment) throw new AppError('Not authorised', 403);

  assertShiftTransition(shift.status, SHIFT_STATUS.COMPLETED, 'worker');
  shift.status = SHIFT_STATUS.COMPLETED;
  shift.version += 1;
  await shift.save();

  assertAssignmentTransition(assignment.status, ASSIGNMENT_STATUS.COMPLETED, 'worker');
  assignment.status = ASSIGNMENT_STATUS.COMPLETED;
  assignment.version += 1;
  await assignment.save();

  const timesheet = await Timesheet.findOne({ rosterShiftId: shift._id, workerId });
  if (timesheet && !timesheet.clockOut) {
    timesheet.clockOut = new Date();
    const hours =
      (timesheet.clockOut.getTime() - new Date(timesheet.clockIn).getTime()) / (1000 * 60 * 60);
    timesheet.totalHours = Math.round(hours * 100) / 100;
    await timesheet.save();
  }

  await recordRosterEvent({
    actorId: workerId,
    actorRole: 'worker',
    entityType: 'RosterShift',
    entityId: shift._id,
    action: 'CHECK_OUT',
    afterStatus: SHIFT_STATUS.COMPLETED,
    requestId,
  });

  return { shift, timesheet };
};

module.exports = {
  checkIn,
  checkOut,
};
