const mongoose = require('mongoose');
const AppError = require('../../utils/appError');
const {
  RosterShift,
  ShiftOffer,
  ShiftAssignment,
  SupportRequirement,
  ServiceRelationship,
  DoNotMatch,
  LeaveException,
  RecurringShiftTemplate,
  RosterChangeRequest,
  RosterEvent,
} = require('../../models/Rostering');
const {
  SHIFT_STATUS,
  OFFER_STATUS,
  ASSIGNMENT_STATUS,
  REASON_CODES,
  CALENDAR_HARD_CAP,
  LATE_CANCEL_HOURS,
} = require('../../constants/rostering');
const {
  assertShiftTransition,
  assertOfferTransition,
  assertAssignmentTransition,
  mapDisplayStatus,
} = require('./rosterStateMachine');
const {
  computeOfferDeadline,
  isLateCancel,
  localStartKey,
  durationMinutes,
  zonedLocalToUtc,
  rangesOverlap,
} = require('./rosterTimeUtils');
const { recordRosterEvent } = require('./rosterEventService');
const {
  matchShift,
  evaluateWorkerForShift,
  buildEligibilitySnapshot,
} = require('./matchingService');
const {
  serializeWorkerOfferCard,
  serializeClientRosterItem,
  serializeAdminShift,
} = require('./rosterPrivacySerializers');

const withDisplay = (shift, { hasPendingOffers = false } = {}) => {
  const plain = shift.toObject ? shift.toObject() : { ...shift };
  plain.displayStatus = mapDisplayStatus(plain.status, { hasPendingOffers });
  plain.durationMinutes = durationMinutes(plain.startAt, plain.endAt);
  return serializeAdminShift(plain);
};

const createShift = async ({ adminId, payload, requestId }) => {
  const startAt = new Date(payload.startAt);
  const endAt = new Date(payload.endAt);
  if (!(endAt > startAt)) throw new AppError('endAt must be after startAt', 400);

  const timezone = payload.timezone || 'Australia/Sydney';
  const shift = await RosterShift.create({
    participantId: payload.participantId,
    serviceType: payload.serviceType,
    shiftType: payload.shiftType || 'STANDARD',
    requiredWorkers: 1,
    startAt,
    endAt,
    timezone,
    localStart: localStartKey(startAt, timezone),
    location: payload.location || {},
    requiredSkills: payload.requiredSkills || [],
    status: SHIFT_STATUS.OPEN,
    handoverNotes: payload.handoverNotes || '',
    instructions: payload.instructions || '',
    supportCategory: payload.supportCategory,
    supportItemCode: payload.supportItemCode,
    createdByAdminId: adminId,
  });

  await recordRosterEvent({
    actorId: adminId,
    actorRole: 'admin',
    entityType: 'RosterShift',
    entityId: shift._id,
    action: 'SHIFT_CREATED',
    afterStatus: shift.status,
    requestId,
  });

  return withDisplay(shift);
};

const listShifts = async ({
  from,
  to,
  status,
  participantId,
  workerId,
  limit = 100,
  page = 1,
}) => {
  const cap = Math.min(Number(limit) || 100, CALENDAR_HARD_CAP);
  const filter = {};
  if (from || to) {
    filter.startAt = {};
    if (from) filter.startAt.$gte = new Date(from);
    if (to) filter.startAt.$lte = new Date(to);
  }
  if (status) filter.status = status;
  if (participantId) filter.participantId = participantId;

  if (workerId) {
    const assignments = await ShiftAssignment.find({
      workerId,
      status: { $in: [ASSIGNMENT_STATUS.CONFIRMED, ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL] },
    })
      .select('shiftId')
      .lean();
    filter._id = { $in: assignments.map((a) => a.shiftId) };
  }

  const skip = (Math.max(1, Number(page)) - 1) * cap;
  const [rows, total] = await Promise.all([
    RosterShift.find(filter).sort({ startAt: 1 }).skip(skip).limit(cap).lean(),
    RosterShift.countDocuments(filter),
  ]);

  const shiftIds = rows.map((r) => r._id);
  const pendingOffers = await ShiftOffer.find({
    shiftId: { $in: shiftIds },
    status: OFFER_STATUS.PENDING,
  })
    .select('shiftId')
    .lean();
  const pendingSet = new Set(pendingOffers.map((o) => String(o.shiftId)));

  return {
    items: rows.map((row) =>
      withDisplay(row, { hasPendingOffers: pendingSet.has(String(row._id)) }),
    ),
    meta: { total, page: Number(page) || 1, limit: cap },
  };
};

const getShift = async (shiftId) => {
  const shift = await RosterShift.findById(shiftId).lean();
  if (!shift) throw new AppError('Shift not found', 404);
  const pendingCount = await ShiftOffer.countDocuments({
    shiftId,
    status: OFFER_STATUS.PENDING,
  });
  const offers = await ShiftOffer.find({ shiftId }).sort({ createdAt: -1 }).lean();
  const assignments = await ShiftAssignment.find({ shiftId }).sort({ createdAt: -1 }).lean();
  return {
    shift: withDisplay(shift, { hasPendingOffers: pendingCount > 0 }),
    offers,
    assignments,
  };
};

const createOffers = async ({ adminId, shiftId, workerIds, requestId }) => {
  const shift = await RosterShift.findById(shiftId);
  if (!shift) throw new AppError('Shift not found', 404);
  if ([SHIFT_STATUS.CANCELLED, SHIFT_STATUS.COMPLETED].includes(shift.status)) {
    throw new AppError('Cannot offer a cancelled or completed shift', 400);
  }

  const ids = [...new Set((workerIds || []).map(String))];
  if (!ids.length) throw new AppError('workerIds required', 400);

  const deadline = computeOfferDeadline(shift.startAt);
  const created = [];

  for (const workerId of ids) {
    const match = await evaluateWorkerForShift(workerId, shift);
    if (!match.eligible) {
      throw new AppError(
        `Worker ${workerId} failed hard gates: ${match.ineligibility.join('; ')}`,
        400,
      );
    }

    const offer = await ShiftOffer.create({
      shiftId: shift._id,
      workerId,
      offeredByAdminId: adminId,
      responseDeadline: deadline,
      status: OFFER_STATUS.PENDING,
    });
    created.push(offer);

    await recordRosterEvent({
      actorId: adminId,
      actorRole: 'admin',
      entityType: 'ShiftOffer',
      entityId: offer._id,
      action: 'OFFER_CREATED',
      afterStatus: offer.status,
      requestId,
      meta: { shiftId: String(shift._id), workerId },
    });
  }

  if (shift.status === SHIFT_STATUS.OPEN) {
    assertShiftTransition(shift.status, SHIFT_STATUS.OFFERED, 'admin');
    shift.status = SHIFT_STATUS.OFFERED;
    shift.version += 1;
    await shift.save();
  }

  return { offers: created, shift: withDisplay(shift) };
};

const respondToOffer = async ({
  workerId,
  offerId,
  accept,
  reasonCode,
  reasonText,
  idempotencyKey,
  requestId,
}) => {
  if (idempotencyKey) {
    const existing = await ShiftOffer.findOne({ respondIdempotencyKey: idempotencyKey });
    if (existing) {
      return { offer: existing, replayed: true };
    }
  }

  const offer = await ShiftOffer.findById(offerId);
  if (!offer) throw new AppError('Offer not found', 404);
  if (String(offer.workerId) !== String(workerId)) {
    throw new AppError('Not authorised for this offer', 403);
  }

  const shift = await RosterShift.findById(offer.shiftId);
  if (!shift) throw new AppError('Shift not found', 404);

  if (accept) {
    assertOfferTransition(offer.status, OFFER_STATUS.ACCEPTED, 'worker');
    offer.status = OFFER_STATUS.ACCEPTED;
    offer.response = 'ACCEPT';
    offer.respondedAt = new Date();
    if (idempotencyKey) offer.respondIdempotencyKey = idempotencyKey;
    offer.version += 1;
    await offer.save();

    const assignment = await ShiftAssignment.create({
      shiftId: shift._id,
      workerId,
      offerId: offer._id,
      status: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
      acceptedAt: new Date(),
    });

    assertShiftTransition(shift.status, SHIFT_STATUS.PENDING_ADMIN_APPROVAL, 'worker');
    shift.status = SHIFT_STATUS.PENDING_ADMIN_APPROVAL;
    shift.version += 1;
    await shift.save();

    await recordRosterEvent({
      actorId: workerId,
      actorRole: 'worker',
      entityType: 'ShiftOffer',
      entityId: offer._id,
      action: 'OFFER_ACCEPTED',
      beforeStatus: OFFER_STATUS.PENDING,
      afterStatus: OFFER_STATUS.ACCEPTED,
      requestId,
    });

    return { offer, assignment, shift: withDisplay(shift), replayed: false };
  }

  assertOfferTransition(offer.status, OFFER_STATUS.DECLINED, 'worker', { reasonCode });
  offer.status = OFFER_STATUS.DECLINED;
  offer.response = 'DECLINE';
  offer.respondedAt = new Date();
  offer.reasonCode = reasonCode;
  offer.reasonText = reasonText || '';
  if (idempotencyKey) offer.respondIdempotencyKey = idempotencyKey;
  offer.version += 1;
  await offer.save();

  const pendingLeft = await ShiftOffer.countDocuments({
    shiftId: shift._id,
    status: OFFER_STATUS.PENDING,
  });
  if (pendingLeft === 0 && shift.status === SHIFT_STATUS.OFFERED) {
    assertShiftTransition(shift.status, SHIFT_STATUS.OPEN, 'system');
    shift.status = SHIFT_STATUS.OPEN;
    shift.version += 1;
    await shift.save();
  }

  await recordRosterEvent({
    actorId: workerId,
    actorRole: 'worker',
    entityType: 'ShiftOffer',
    entityId: offer._id,
    action: 'OFFER_DECLINED',
    beforeStatus: OFFER_STATUS.PENDING,
    afterStatus: OFFER_STATUS.DECLINED,
    reasonCode,
    reasonText,
    requestId,
  });

  return { offer, shift: withDisplay(shift), replayed: false };
};

const approveAssignment = async ({
  adminId,
  assignmentId,
  expectedVersion,
  idempotencyKey,
  requestId,
}) => {
  if (idempotencyKey) {
    const existing = await ShiftAssignment.findOne({ approveIdempotencyKey: idempotencyKey });
    if (existing) return { assignment: existing, replayed: true };
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const assignment = await ShiftAssignment.findById(assignmentId).session(session);
    if (!assignment) throw new AppError('Assignment not found', 404);

    if (expectedVersion != null && assignment.version !== Number(expectedVersion)) {
      throw new AppError('Assignment version conflict', 409);
    }

    assertAssignmentTransition(
      assignment.status,
      ASSIGNMENT_STATUS.CONFIRMED,
      'admin',
    );

    const shift = await RosterShift.findById(assignment.shiftId).session(session);
    if (!shift) throw new AppError('Shift not found', 404);

    const match = await evaluateWorkerForShift(assignment.workerId, shift);
    if (!match.eligible) {
      throw new AppError(
        `Cannot approve: hard gates failed (${match.ineligibility.join('; ')})`,
        400,
      );
    }

    const otherConfirmed = await ShiftAssignment.find({
      workerId: assignment.workerId,
      status: ASSIGNMENT_STATUS.CONFIRMED,
      _id: { $ne: assignment._id },
    })
      .session(session)
      .populate({ path: 'shiftId', select: 'startAt endAt' });

    for (const row of otherConfirmed) {
      const other = row.shiftId;
      if (other && rangesOverlap(shift.startAt, shift.endAt, other.startAt, other.endAt)) {
        throw new AppError('Worker has an overlapping confirmed shift', 409);
      }
    }

    assignment.status = ASSIGNMENT_STATUS.CONFIRMED;
    assignment.approvedAt = new Date();
    assignment.confirmedAt = new Date();
    assignment.approvedByAdminId = adminId;
    assignment.eligibilitySnapshot = buildEligibilitySnapshot(match);
    if (idempotencyKey) assignment.approveIdempotencyKey = idempotencyKey;
    assignment.version += 1;
    await assignment.save({ session });

    assertShiftTransition(shift.status, SHIFT_STATUS.CONFIRMED, 'admin');
    shift.status = SHIFT_STATUS.CONFIRMED;
    shift.currentAssignmentId = assignment._id;
    shift.version += 1;
    await shift.save({ session });

    await session.commitTransaction();

    await recordRosterEvent({
      actorId: adminId,
      actorRole: 'admin',
      entityType: 'ShiftAssignment',
      entityId: assignment._id,
      action: 'ASSIGNMENT_APPROVED',
      beforeStatus: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
      afterStatus: ASSIGNMENT_STATUS.CONFIRMED,
      requestId,
      meta: { shiftId: String(shift._id), workerId: String(assignment.workerId) },
    });

    return { assignment, shift: withDisplay(shift), replayed: false };
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
};

const rejectAssignment = async ({
  adminId,
  assignmentId,
  reasonCode,
  reasonText,
  idempotencyKey,
  requestId,
}) => {
  if (!reasonCode || !Object.values(REASON_CODES).includes(reasonCode)) {
    throw new AppError('Valid reasonCode required', 400);
  }
  if (idempotencyKey) {
    const existing = await ShiftAssignment.findOne({ rejectIdempotencyKey: idempotencyKey });
    if (existing) return { assignment: existing, replayed: true };
  }

  const assignment = await ShiftAssignment.findById(assignmentId);
  if (!assignment) throw new AppError('Assignment not found', 404);

  assertAssignmentTransition(
    assignment.status,
    ASSIGNMENT_STATUS.REJECTED_BY_ADMIN,
    'admin',
    { reasonCode },
  );

  assignment.status = ASSIGNMENT_STATUS.REJECTED_BY_ADMIN;
  assignment.rejectedAt = new Date();
  assignment.rejectionReasonCode = reasonCode;
  assignment.rejectionReasonText = reasonText || '';
  if (idempotencyKey) assignment.rejectIdempotencyKey = idempotencyKey;
  assignment.version += 1;
  await assignment.save();

  const shift = await RosterShift.findById(assignment.shiftId);
  if (shift && shift.status === SHIFT_STATUS.PENDING_ADMIN_APPROVAL) {
    assertShiftTransition(shift.status, SHIFT_STATUS.OPEN, 'admin');
    shift.status = SHIFT_STATUS.OPEN;
    shift.currentAssignmentId = null;
    shift.version += 1;
    await shift.save();
  }

  await recordRosterEvent({
    actorId: adminId,
    actorRole: 'admin',
    entityType: 'ShiftAssignment',
    entityId: assignment._id,
    action: 'ASSIGNMENT_REJECTED',
    beforeStatus: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
    afterStatus: ASSIGNMENT_STATUS.REJECTED_BY_ADMIN,
    reasonCode,
    reasonText,
    requestId,
  });

  return { assignment, shift: shift ? withDisplay(shift) : null, replayed: false };
};

const cancelShift = async ({
  adminId,
  shiftId,
  reasonCode,
  reasonText,
  billableCancel = false,
  expectedVersion,
  requestId,
}) => {
  if (!reasonCode || !Object.values(REASON_CODES).includes(reasonCode)) {
    throw new AppError('Valid reasonCode required', 400);
  }
  const shift = await RosterShift.findById(shiftId);
  if (!shift) throw new AppError('Shift not found', 404);
  if (expectedVersion != null && shift.version !== Number(expectedVersion)) {
    throw new AppError('Shift version conflict', 409);
  }

  assertShiftTransition(shift.status, SHIFT_STATUS.CANCELLED, 'admin', { reasonCode });

  const lateCancel = isLateCancel(shift.startAt, new Date(), LATE_CANCEL_HOURS);
  shift.status = SHIFT_STATUS.CANCELLED;
  shift.cancelledAt = new Date();
  shift.cancelledByRole = 'admin';
  shift.cancellationReasonCode = reasonCode;
  shift.cancellationReasonText = reasonText || '';
  shift.lateCancel = lateCancel;
  shift.billableCancel = Boolean(billableCancel);
  shift.version += 1;
  await shift.save();

  await ShiftOffer.updateMany(
    { shiftId, status: OFFER_STATUS.PENDING },
    { $set: { status: OFFER_STATUS.WITHDRAWN }, $inc: { version: 1 } },
  );

  await ShiftAssignment.updateMany(
    {
      shiftId,
      status: {
        $in: [ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL, ASSIGNMENT_STATUS.CONFIRMED],
      },
    },
    {
      $set: {
        status: ASSIGNMENT_STATUS.CANCELLED,
        cancelledAt: new Date(),
        cancellationReasonCode: reasonCode,
      },
      $inc: { version: 1 },
    },
  );

  await recordRosterEvent({
    actorId: adminId,
    actorRole: 'admin',
    entityType: 'RosterShift',
    entityId: shift._id,
    action: 'SHIFT_CANCELLED',
    afterStatus: SHIFT_STATUS.CANCELLED,
    reasonCode,
    reasonText,
    requestId,
    meta: { lateCancel, billableCancel },
  });

  return withDisplay(shift);
};

const patchShift = async ({ adminId, shiftId, patch, expectedVersion, requestId }) => {
  const shift = await RosterShift.findById(shiftId);
  if (!shift) throw new AppError('Shift not found', 404);
  if (expectedVersion != null && shift.version !== Number(expectedVersion)) {
    throw new AppError('Shift version conflict', 409);
  }

  const timeOrLocationChanged =
    (patch.startAt && new Date(patch.startAt).getTime() !== shift.startAt.getTime()) ||
    (patch.endAt && new Date(patch.endAt).getTime() !== shift.endAt.getTime()) ||
    (patch.location && JSON.stringify(patch.location) !== JSON.stringify(shift.location || {}));

  if (patch.serviceType) shift.serviceType = patch.serviceType;
  if (patch.handoverNotes != null) shift.handoverNotes = patch.handoverNotes;
  if (patch.instructions != null) shift.instructions = patch.instructions;
  if (patch.requiredSkills) shift.requiredSkills = patch.requiredSkills;
  if (patch.supportCategory != null) shift.supportCategory = patch.supportCategory;
  if (patch.supportItemCode != null) shift.supportItemCode = patch.supportItemCode;

  if (timeOrLocationChanged) {
    if (patch.startAt) shift.startAt = new Date(patch.startAt);
    if (patch.endAt) shift.endAt = new Date(patch.endAt);
    if (patch.location) shift.location = patch.location;
    if (patch.timezone) shift.timezone = patch.timezone;
    shift.localStart = localStartKey(shift.startAt, shift.timezone);

    await ShiftOffer.updateMany(
      { shiftId, status: OFFER_STATUS.PENDING },
      { $set: { status: OFFER_STATUS.WITHDRAWN }, $inc: { version: 1 } },
    );

    if (
      [SHIFT_STATUS.PENDING_ADMIN_APPROVAL, SHIFT_STATUS.CONFIRMED, SHIFT_STATUS.OFFERED].includes(
        shift.status,
      )
    ) {
      await ShiftAssignment.updateMany(
        {
          shiftId,
          status: {
            $in: [ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL, ASSIGNMENT_STATUS.CONFIRMED],
          },
        },
        { $set: { status: ASSIGNMENT_STATUS.SUPERSEDED }, $inc: { version: 1 } },
      );
      shift.status = SHIFT_STATUS.OPEN;
      shift.currentAssignmentId = null;
    }
  }

  shift.version += 1;
  await shift.save();

  await recordRosterEvent({
    actorId: adminId,
    actorRole: 'admin',
    entityType: 'RosterShift',
    entityId: shift._id,
    action: 'SHIFT_PATCHED',
    afterStatus: shift.status,
    requestId,
    meta: { timeOrLocationChanged },
  });

  return withDisplay(shift);
};

const listApprovals = async () => {
  const assignments = await ShiftAssignment.find({
    status: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
  })
    .sort({ acceptedAt: 1 })
    .lean();

  const shiftIds = assignments.map((a) => a.shiftId);
  const shifts = await RosterShift.find({ _id: { $in: shiftIds } }).lean();
  const byId = new Map(shifts.map((s) => [String(s._id), s]));

  return assignments
    .map((a) => {
      const shift = byId.get(String(a.shiftId));
      return {
        assignment: a,
        shift: shift ? withDisplay(shift) : null,
        waitingMs: Date.now() - new Date(a.acceptedAt).getTime(),
        shiftStartAt: shift?.startAt || null,
      };
    })
    .sort((a, b) => {
      const aStart = a.shiftStartAt ? new Date(a.shiftStartAt).getTime() : Infinity;
      const bStart = b.shiftStartAt ? new Date(b.shiftStartAt).getTime() : Infinity;
      return aStart - bStart;
    });
};

const getRiskDashboard = async ({ now = new Date() } = {}) => {
  const in24 = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const in72 = new Date(now.getTime() + 72 * 60 * 60 * 1000);
  const staleMs = 4 * 60 * 60 * 1000;

  const [unfilled24, unfilled72, pendingApprovals] = await Promise.all([
    RosterShift.countDocuments({
      status: { $in: [SHIFT_STATUS.OPEN, SHIFT_STATUS.OFFERED, SHIFT_STATUS.NEEDS_REVIEW] },
      startAt: { $gte: now, $lte: in24 },
    }),
    RosterShift.countDocuments({
      status: { $in: [SHIFT_STATUS.OPEN, SHIFT_STATUS.OFFERED, SHIFT_STATUS.NEEDS_REVIEW] },
      startAt: { $gte: now, $lte: in72 },
    }),
    ShiftAssignment.find({ status: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL }).lean(),
  ]);

  const staleApprovals = pendingApprovals.filter(
    (a) => now.getTime() - new Date(a.acceptedAt).getTime() > staleMs,
  ).length;

  return {
    unfilledWithin24h: unfilled24,
    unfilledWithin72h: unfilled72,
    pendingApprovals: pendingApprovals.length,
    staleApprovalsOlderThan4h: staleApprovals,
    generatedAt: now.toISOString(),
  };
};

const listWorkerOffers = async (workerId) => {
  const offers = await ShiftOffer.find({ workerId }).sort({ createdAt: -1 }).limit(100).lean();
  const shiftIds = offers.map((o) => o.shiftId);
  const shifts = await RosterShift.find({ _id: { $in: shiftIds } }).lean();
  const byId = new Map(shifts.map((s) => [String(s._id), withDisplay(s)]));
  return offers.map((offer) =>
    serializeWorkerOfferCard(offer, byId.get(String(offer.shiftId))),
  );
};

const listWorkerRoster = async (workerId, { from, to } = {}) => {
  const filter = {
    workerId,
    status: {
      $in: [ASSIGNMENT_STATUS.CONFIRMED, ASSIGNMENT_STATUS.COMPLETED],
    },
  };
  const assignments = await ShiftAssignment.find(filter).lean();
  const shiftIds = assignments.map((a) => a.shiftId);
  const shiftFilter = { _id: { $in: shiftIds } };
  if (from || to) {
    shiftFilter.startAt = {};
    if (from) shiftFilter.startAt.$gte = new Date(from);
    if (to) shiftFilter.startAt.$lte = new Date(to);
  }
  const shifts = await RosterShift.find(shiftFilter).sort({ startAt: 1 }).lean();
  return shifts.map((s) => {
    const row = withDisplay(s);
    if (String(s.currentAssignmentId) && s.status === SHIFT_STATUS.CONFIRMED) {
      row.handoverNotes = s.handoverNotes;
      row.instructions = s.instructions;
    }
    return row;
  });
};

const listClientRoster = async (participantId, { from, to } = {}) => {
  const filter = { participantId };
  if (from || to) {
    filter.startAt = {};
    if (from) filter.startAt.$gte = new Date(from);
    if (to) filter.startAt.$lte = new Date(to);
  }
  const shifts = await RosterShift.find(filter).sort({ startAt: 1 }).limit(CALENDAR_HARD_CAP).lean();
  const confirmedIds = shifts
    .filter((s) => s.status === SHIFT_STATUS.CONFIRMED && s.currentAssignmentId)
    .map((s) => s.currentAssignmentId);
  const assignments = await ShiftAssignment.find({ _id: { $in: confirmedIds } }).lean();
  const User = require('../../models/user-model');
  const workers = await User.find({
    _id: { $in: assignments.map((a) => a.workerId) },
  })
    .select('firstName')
    .lean();
  const workerById = new Map(
    workers.map((w) => [
      String(w._id),
      { firstName: w.firstName, photoUrl: null },
    ]),
  );
  const assignmentByShift = new Map(
    assignments.map((a) => [String(a.shiftId), a]),
  );

  return shifts.map((shift) => {
    const displayed = withDisplay(shift);
    const assignment = assignmentByShift.get(String(shift._id));
    const worker =
      shift.status === SHIFT_STATUS.CONFIRMED && assignment
        ? workerById.get(String(assignment.workerId))
        : null;
    return serializeClientRosterItem(displayed, { confirmedWorker: worker });
  });
};

const exportEventsCsv = async ({ from, to, participantId, workerId }) => {
  const filter = {};
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  if (participantId || workerId) {
    const shiftFilter = {};
    if (participantId) shiftFilter.participantId = participantId;
    const shiftIds = (await RosterShift.find(shiftFilter).select('_id').lean()).map((s) => s._id);
    filter.$or = [
      { entityType: 'RosterShift', entityId: { $in: shiftIds } },
      ...(workerId
        ? [{ 'meta.workerId': String(workerId) }, { actorId: workerId }]
        : []),
    ];
  }

  const events = await RosterEvent.find(filter).sort({ createdAt: 1 }).limit(5000).lean();
  const header = [
    'createdAt',
    'actorRole',
    'entityType',
    'entityId',
    'action',
    'beforeStatus',
    'afterStatus',
    'reasonCode',
    'requestId',
  ];
  const lines = [header.join(',')];
  for (const ev of events) {
    lines.push(
      [
        ev.createdAt?.toISOString?.() || '',
        ev.actorRole,
        ev.entityType,
        ev.entityId,
        ev.action,
        ev.beforeStatus || '',
        ev.afterStatus || '',
        ev.reasonCode || '',
        ev.requestId || '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
  }
  return lines.join('\n');
};

const markNoShow = async ({ adminId, shiftId, reasonCode, reasonText, requestId }) => {
  if (!reasonCode || !Object.values(REASON_CODES).includes(reasonCode)) {
    throw new AppError('Valid reasonCode required', 400);
  }
  const shift = await RosterShift.findById(shiftId);
  if (!shift) throw new AppError('Shift not found', 404);
  assertShiftTransition(shift.status, SHIFT_STATUS.NO_SHOW, 'admin', { reasonCode });
  shift.status = SHIFT_STATUS.NO_SHOW;
  shift.version += 1;
  await shift.save();
  await recordRosterEvent({
    actorId: adminId,
    actorRole: 'admin',
    entityType: 'RosterShift',
    entityId: shift._id,
    action: 'NO_SHOW',
    afterStatus: SHIFT_STATUS.NO_SHOW,
    reasonCode,
    reasonText,
    requestId,
  });
  return withDisplay(shift);
};

const markNeedsReview = async (shiftId, requestId) => {
  const shift = await RosterShift.findById(shiftId);
  if (!shift) return null;
  if (shift.status !== SHIFT_STATUS.CONFIRMED) return shift;
  assertShiftTransition(shift.status, SHIFT_STATUS.NEEDS_REVIEW, 'system');
  shift.status = SHIFT_STATUS.NEEDS_REVIEW;
  shift.version += 1;
  await shift.save();
  await recordRosterEvent({
    actorId: shift.createdByAdminId || shift._id,
    actorRole: 'system',
    entityType: 'RosterShift',
    entityId: shift._id,
    action: 'COMPLIANCE_NEEDS_REVIEW',
    beforeStatus: SHIFT_STATUS.CONFIRMED,
    afterStatus: SHIFT_STATUS.NEEDS_REVIEW,
    reasonCode: REASON_CODES.COMPLIANCE_LAPSE,
    requestId,
  });
  return shift;
};

const generateRecurringOccurrences = async ({ templateId, weeks = 6, adminId, requestId }) => {
  const template = await RecurringShiftTemplate.findById(templateId);
  if (!template || template.generationStatus !== 'ACTIVE') {
    throw new AppError('Active template required', 400);
  }

  const dayMap = {
    SUNDAY: 0,
    MONDAY: 1,
    TUESDAY: 2,
    WEDNESDAY: 3,
    THURSDAY: 4,
    FRIDAY: 5,
    SATURDAY: 6,
  };

  const created = [];
  const start = new Date(template.effectiveFrom);
  const endCap = new Date(
    Math.min(
      template.effectiveUntil ? new Date(template.effectiveUntil).getTime() : Infinity,
      start.getTime() + weeks * 7 * 24 * 60 * 60 * 1000,
    ),
  );

  for (let d = new Date(start); d <= endCap; d.setUTCDate(d.getUTCDate() + 1)) {
    const weekday = d.getUTCDay();
    const matchDay = (template.daysOfWeek || []).some(
      (name) => dayMap[String(name).toUpperCase()] === weekday,
    );
    if (!matchDay) continue;

    const ymd = d.toISOString().slice(0, 10);
    const startAt = zonedLocalToUtc(ymd, template.startTime, template.timezone);
    const endAt = zonedLocalToUtc(ymd, template.endTime, template.timezone);
    const localStart = localStartKey(startAt, template.timezone);
    const occurrenceKey = `${template._id}:${localStart}`;

    try {
      const shift = await RosterShift.create({
        participantId: template.participantId,
        serviceType: template.serviceType,
        startAt,
        endAt,
        timezone: template.timezone,
        localStart,
        location: template.location || {},
        requiredSkills: template.requiredSkills || [],
        status: SHIFT_STATUS.OPEN,
        recurrenceTemplateId: template._id,
        occurrenceKey,
        createdByAdminId: adminId,
      });
      created.push(shift);
      await recordRosterEvent({
        actorId: adminId,
        actorRole: 'admin',
        entityType: 'RosterShift',
        entityId: shift._id,
        action: 'RECURRING_OCCURRENCE_CREATED',
        afterStatus: SHIFT_STATUS.OPEN,
        requestId,
        meta: { templateId: String(template._id), occurrenceKey },
      });
    } catch (err) {
      if (err?.code === 11000) continue;
      throw err;
    }
  }

  return created.map((s) => withDisplay(s));
};

module.exports = {
  withDisplay,
  createShift,
  listShifts,
  getShift,
  createOffers,
  respondToOffer,
  approveAssignment,
  rejectAssignment,
  cancelShift,
  patchShift,
  listApprovals,
  getRiskDashboard,
  listWorkerOffers,
  listWorkerRoster,
  listClientRoster,
  exportEventsCsv,
  markNeedsReview,
  markNoShow,
  generateRecurringOccurrences,
  matchShift,
  // foundation CRUD passthroughs
  SupportRequirement,
  ServiceRelationship,
  DoNotMatch,
  LeaveException,
  RecurringShiftTemplate,
  RosterChangeRequest,
};
