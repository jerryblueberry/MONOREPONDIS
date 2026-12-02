const mongoose = require('mongoose');
const { RELATIONSHIP_TYPE, RELATIONSHIP_STATUS } = require('../../constants/rostering');

const serviceRelationshipSchema = new mongoose.Schema(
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
    relationshipType: {
      type: String,
      enum: Object.values(RELATIONSHIP_TYPE),
      default: RELATIONSHIP_TYPE.PRIMARY,
    },
    status: {
      type: String,
      enum: Object.values(RELATIONSHIP_STATUS),
      default: RELATIONSHIP_STATUS.ACTIVE,
      index: true,
    },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, default: null },
    createdByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, maxlength: 2000, default: '' },
  },
  { timestamps: true, collection: 'roster_service_relationships' },
);

serviceRelationshipSchema.index(
  { participantId: 1, workerId: 1, status: 1 },
  { name: 'participant_worker_status' },
);

module.exports = mongoose.model('ServiceRelationship', serviceRelationshipSchema);
