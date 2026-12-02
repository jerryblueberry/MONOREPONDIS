const mongoose = require('mongoose');
const { OFFER_STATUS } = require('../../constants/rostering');

const shiftOfferSchema = new mongoose.Schema(
  {
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RosterShift',
      required: true,
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(OFFER_STATUS),
      default: OFFER_STATUS.PENDING,
      index: true,
    },
    offeredByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    offeredAt: { type: Date, default: Date.now },
    responseDeadline: { type: Date, required: true, index: true },
    respondedAt: { type: Date, default: null },
    response: { type: String, enum: ['ACCEPT', 'DECLINE', null], default: null },
    reasonCode: { type: String, maxlength: 64 },
    reasonText: { type: String, maxlength: 500 },
    version: { type: Number, default: 1 },
    respondIdempotencyKey: { type: String, maxlength: 128 },
  },
  { timestamps: true, collection: 'roster_shift_offers' },
);

shiftOfferSchema.index({ workerId: 1, status: 1, responseDeadline: 1 });
shiftOfferSchema.index(
  { respondIdempotencyKey: 1 },
  { unique: true, partialFilterExpression: { respondIdempotencyKey: { $type: 'string' } } },
);

module.exports = mongoose.model('ShiftOffer', shiftOfferSchema);
