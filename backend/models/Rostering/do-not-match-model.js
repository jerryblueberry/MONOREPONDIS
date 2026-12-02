const mongoose = require('mongoose');

const doNotMatchSchema = new mongoose.Schema(
  {
    participantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reasonCode: { type: String, required: true, maxlength: 64 },
    reasonText: { type: String, maxlength: 500 },
    active: { type: Boolean, default: true },
    createdByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'roster_do_not_match' },
);

doNotMatchSchema.index(
  { participantId: 1, workerId: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);

module.exports = mongoose.model('DoNotMatch', doNotMatchSchema);
