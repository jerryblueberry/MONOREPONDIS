const AppError = require('../../utils/appError');
const {
  SHIFT_STATUS,
  OFFER_STATUS,
  ASSIGNMENT_STATUS,
  REASON_CODES,
  DISPLAY_STATUS,
} = require('../../constants/rostering');

/** @typedef {{ from: string, to: string, actor: string, requiresReasonCode?: boolean }} Transition */

const SHIFT_TRANSITIONS = Object.freeze([
  { from: SHIFT_STATUS.DRAFT, to: SHIFT_STATUS.OPEN, actor: 'admin' },
  { from: SHIFT_STATUS.OPEN, to: SHIFT_STATUS.OFFERED, actor: 'admin' },
  { from: SHIFT_STATUS.OFFERED, to: SHIFT_STATUS.OPEN, actor: 'system' },
  { from: SHIFT_STATUS.OFFERED, to: SHIFT_STATUS.PENDING_ADMIN_APPROVAL, actor: 'worker' },
  { from: SHIFT_STATUS.PENDING_ADMIN_APPROVAL, to: SHIFT_STATUS.CONFIRMED, actor: 'admin' },
  { from: SHIFT_STATUS.PENDING_ADMIN_APPROVAL, to: SHIFT_STATUS.OPEN, actor: 'admin' },
  { from: SHIFT_STATUS.CONFIRMED, to: SHIFT_STATUS.IN_PROGRESS, actor: 'worker' },
  { from: SHIFT_STATUS.IN_PROGRESS, to: SHIFT_STATUS.COMPLETED, actor: 'worker' },
  { from: SHIFT_STATUS.CONFIRMED, to: SHIFT_STATUS.CANCELLED, actor: 'admin', requiresReasonCode: true },
  { from: SHIFT_STATUS.OFFERED, to: SHIFT_STATUS.CANCELLED, actor: 'admin', requiresReasonCode: true },
  { from: SHIFT_STATUS.OPEN, to: SHIFT_STATUS.CANCELLED, actor: 'admin', requiresReasonCode: true },
  { from: SHIFT_STATUS.CONFIRMED, to: SHIFT_STATUS.NEEDS_REVIEW, actor: 'system' },
  { from: SHIFT_STATUS.NEEDS_REVIEW, to: SHIFT_STATUS.CONFIRMED, actor: 'admin' },
  { from: SHIFT_STATUS.NEEDS_REVIEW, to: SHIFT_STATUS.REPLACEMENT_REQUIRED, actor: 'admin' },
  { from: SHIFT_STATUS.CONFIRMED, to: SHIFT_STATUS.REPLACEMENT_REQUIRED, actor: 'admin', requiresReasonCode: true },
  { from: SHIFT_STATUS.REPLACEMENT_REQUIRED, to: SHIFT_STATUS.OPEN, actor: 'admin' },
  { from: SHIFT_STATUS.CONFIRMED, to: SHIFT_STATUS.NO_SHOW, actor: 'admin', requiresReasonCode: true },
  { from: SHIFT_STATUS.IN_PROGRESS, to: SHIFT_STATUS.NO_SHOW, actor: 'admin', requiresReasonCode: true },
]);

const OFFER_TRANSITIONS = Object.freeze([
  { from: OFFER_STATUS.PENDING, to: OFFER_STATUS.ACCEPTED, actor: 'worker' },
  { from: OFFER_STATUS.PENDING, to: OFFER_STATUS.DECLINED, actor: 'worker', requiresReasonCode: true },
  { from: OFFER_STATUS.PENDING, to: OFFER_STATUS.EXPIRED, actor: 'system' },
  { from: OFFER_STATUS.PENDING, to: OFFER_STATUS.WITHDRAWN, actor: 'admin' },
]);

const ASSIGNMENT_TRANSITIONS = Object.freeze([
  {
    from: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
    to: ASSIGNMENT_STATUS.CONFIRMED,
    actor: 'admin',
  },
  {
    from: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
    to: ASSIGNMENT_STATUS.REJECTED_BY_ADMIN,
    actor: 'admin',
    requiresReasonCode: true,
  },
  {
    from: ASSIGNMENT_STATUS.CONFIRMED,
    to: ASSIGNMENT_STATUS.CANCELLED,
    actor: 'admin',
    requiresReasonCode: true,
  },
  {
    from: ASSIGNMENT_STATUS.PENDING_ADMIN_APPROVAL,
    to: ASSIGNMENT_STATUS.SUPERSEDED,
    actor: 'system',
  },
  {
    from: ASSIGNMENT_STATUS.CONFIRMED,
    to: ASSIGNMENT_STATUS.SUPERSEDED,
    actor: 'system',
  },
  {
    from: ASSIGNMENT_STATUS.CONFIRMED,
    to: ASSIGNMENT_STATUS.COMPLETED,
    actor: 'worker',
  },
]);

const assertTransition = (table, from, to, actor, { reasonCode } = {}) => {
  const match = table.find(
    (row) => row.from === from && row.to === to && (row.actor === actor || row.actor === 'system'),
  );
  if (!match) {
    throw new AppError(`Illegal transition ${from} → ${to} for actor ${actor}`, 400);
  }
  if (match.requiresReasonCode) {
    if (!reasonCode || !Object.values(REASON_CODES).includes(reasonCode)) {
      throw new AppError('A valid reasonCode is required for this action', 400);
    }
  }
  return match;
};

const assertShiftTransition = (from, to, actor, opts) =>
  assertTransition(SHIFT_TRANSITIONS, from, to, actor, opts);

const assertOfferTransition = (from, to, actor, opts) =>
  assertTransition(OFFER_TRANSITIONS, from, to, actor, opts);

const assertAssignmentTransition = (from, to, actor, opts) =>
  assertTransition(ASSIGNMENT_TRANSITIONS, from, to, actor, opts);

const mapDisplayStatus = (shiftStatus, { hasPendingOffers = false } = {}) => {
  switch (shiftStatus) {
    case SHIFT_STATUS.OPEN:
      return hasPendingOffers ? DISPLAY_STATUS.OFFERED : DISPLAY_STATUS.OPEN;
    case SHIFT_STATUS.OFFERED:
      return DISPLAY_STATUS.OFFERED;
    case SHIFT_STATUS.PENDING_ADMIN_APPROVAL:
      return DISPLAY_STATUS.AWAITING_APPROVAL;
    case SHIFT_STATUS.CONFIRMED:
      return DISPLAY_STATUS.CONFIRMED;
    case SHIFT_STATUS.IN_PROGRESS:
      return DISPLAY_STATUS.IN_PROGRESS;
    case SHIFT_STATUS.COMPLETED:
      return DISPLAY_STATUS.COMPLETED;
    case SHIFT_STATUS.REPLACEMENT_REQUIRED:
    case SHIFT_STATUS.NEEDS_REVIEW:
      return DISPLAY_STATUS.NEEDS_REPLACEMENT;
    case SHIFT_STATUS.CANCELLED:
      return DISPLAY_STATUS.CANCELLED;
    case SHIFT_STATUS.NO_SHOW:
      return DISPLAY_STATUS.NO_SHOW;
    default:
      return DISPLAY_STATUS.OPEN;
  }
};

module.exports = {
  SHIFT_TRANSITIONS,
  OFFER_TRANSITIONS,
  ASSIGNMENT_TRANSITIONS,
  assertShiftTransition,
  assertOfferTransition,
  assertAssignmentTransition,
  mapDisplayStatus,
};
