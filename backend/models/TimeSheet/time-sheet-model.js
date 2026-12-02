const mongoose = require('mongoose');

const participantAcknowledgementSchema = new mongoose.Schema(
  {
    signedByRole: {
      type: String,
      enum: ['participant', 'nominee', 'guardian', 'child_representative'],
      required: true,
    },
    signedAt: { type: Date, required: true },
    signatureMethod: {
      type: String,
      enum: ['drawn', 'typed', 'otp'],
      required: true,
    },
    signerName: { type: String, required: true, maxlength: 200, trim: true },
    /** Typed note, OTP token, or drawn signature data-URL (bounded). */
    evidenceRef: { type: String, maxlength: 100000 },
    capturedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false },
);

const timesheetSchema = new mongoose.Schema(
  {
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    /** Client user account (role=client). Primary subject key for access + evidence. */
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    /** Denormalized display name from client user / profile at create time */
    clientName: {
      type: String,
      maxlength: 200,
    },
    /** Snapshot of ClientProfile.ndisNumber at create/submit (NDIS min identifier) */
    ndisNumber: {
      type: String,
      maxlength: 50,
      trim: true,
      index: true,
    },

    /** Optional link to the matched/hired job that originated this session */
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      index: true,
      sparse: true,
    },

    /** Optional link to confirmed roster shift (Phase 3 rostering) */
    rosterShiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RosterShift',
      index: true,
      sparse: true,
    },

    /** NDIS-oriented support classification (claim-ready evidence; not full catalogue yet) */
    supportCategory: {
      type: String,
      maxlength: 120,
      trim: true,
    },
    /** Scaffold for NDIS support catalogue item code — optional until provider claiming module */
    supportItemCode: {
      type: String,
      maxlength: 40,
      trim: true,
    },

    clockIn: {
      type: Date,
      required: true,
    },
    clockOut: {
      type: Date,
      validate: {
        validator(value) {
          if (!value) return true;
          if (!this.clockIn) return true;
          return value > this.clockIn;
        },
        message: 'Clock out time must be after clock in time',
      },
    },

    totalHours: {
      type: Number,
      default: 0,
      min: 0,
    },

    breaks: {
      type: [
        {
          startTime: { type: Date, required: true },
          endTime: { type: Date, required: true },
          duration: { type: Number, required: true },
          reason: { type: String, maxlength: 100 },
        },
      ],
      default: [],
    },

    location: {
      address: { type: String, maxlength: 200 },
      coordinates: {
        latitude: { type: Number, min: -90, max: 90 },
        longitude: { type: Number, min: -180, max: 180 },
      },
      geoFenced: { type: Boolean, default: false },
    },

    workType: {
      type: String,
      enum: ['support', 'care', 'administrative', 'training', 'travel', 'other'],
      required: true,
    },

    status: {
      type: String,
      enum: ['draft', 'submitted', 'approved', 'rejected', 'pending_review', 'returned'],
      default: 'draft',
    },

    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    approvedAt: Date,
    rejectionReason: { type: String, maxlength: 500 },
    /** Structured close reason for terminal rejected (fraud/duplicate/void). */
    rejectionReasonCode: {
      type: String,
      enum: ['duplicate', 'fraud', 'void', 'other'],
    },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectedAt: Date,
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    returnedAt: Date,
    returnReason: { type: String, maxlength: 500 },
    resubmissionCount: { type: Number, default: 0, min: 0 },
    previousSubmissionAt: Date,

    /** Append-only lifecycle trail */
    statusHistory: {
      type: [
        {
          from: { type: String, required: true },
          to: { type: String, required: true },
          by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          at: { type: Date, default: Date.now },
          reason: { type: String, maxlength: 500 },
          fieldDiff: { type: mongoose.Schema.Types.Mixed },
        },
      ],
      default: [],
    },

    /** Frozen compliance evidence at approval time */
    complianceSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },

    /** Support-log style participant / nominee / guardian acknowledgment */
    participantAcknowledgement: {
      type: participantAcknowledgementSchema,
      default: undefined,
    },
    /** sha256 of clockIn|clockOut|breaks at acknowledgement time */
    acknowledgementFingerprint: {
      type: String,
      maxlength: 64,
    },

    hourlyRate: { type: Number, min: 0 },
    totalPay: { type: Number, min: 0 },
    billable: { type: Boolean, default: true },

    notes: { type: String, maxlength: 1000 },
    tags: {
      type: [{ type: String, maxlength: 50 }],
      default: [],
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    discardedAt: { type: Date, default: null, index: true },
    discardedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    archivedAt: { type: Date, default: null, index: true },
    archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    archiveReason: { type: String, maxlength: 500 },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

timesheetSchema.index({ workerId: 1, clockIn: -1 });
timesheetSchema.index({ workerId: 1, createdAt: -1 });
timesheetSchema.index({ workerId: 1, status: 1 });
timesheetSchema.index({ status: 1, createdAt: -1 });
timesheetSchema.index({ status: 1, clockOut: -1 });
timesheetSchema.index({ clientName: 1, clockIn: -1 });
timesheetSchema.index({ clientId: 1, clockIn: -1 });
timesheetSchema.index({ clientId: 1, status: 1 });
timesheetSchema.index({ workType: 1, clockIn: -1 });

timesheetSchema.virtual('duration').get(function duration() {
  if (this.clockOut && this.clockIn) {
    return Math.round((this.clockOut - this.clockIn) / (1000 * 60));
  }
  return 0;
});

timesheetSchema.virtual('progressNotes', {
  ref: 'ProgressNote',
  localField: '_id',
  foreignField: 'timesheetId',
  justOne: false,
  options: { sort: { createdAt: -1 } },
});

timesheetSchema.virtual('hasParticipantAcknowledgement').get(function hasAck() {
  return Boolean(this.participantAcknowledgement?.signedAt);
});

/** Active timesheets only (exclude discarded / archived) */
timesheetSchema.pre(/^find/, function excludeInactive(next) {
  if (this.getOptions().includeInactive === true) {
    return next();
  }
  this.where({ discardedAt: null, archivedAt: null });
  return next();
});

timesheetSchema.pre('save', function calcHours(next) {
  if (this.clockOut && this.clockIn) {
    const durationHours = (this.clockOut - this.clockIn) / (1000 * 60 * 60);
    const breakTimeHours =
      this.breaks && this.breaks.length
        ? this.breaks.reduce((total, br) => total + (br.duration / 60), 0)
        : 0;

    this.totalHours = Math.max(0, durationHours - breakTimeHours);

    if (this.hourlyRate != null) {
      this.totalPay = Math.round(this.totalHours * this.hourlyRate * 100) / 100;
    }
  }
  next();
});

module.exports = mongoose.model('Timesheet', timesheetSchema);
