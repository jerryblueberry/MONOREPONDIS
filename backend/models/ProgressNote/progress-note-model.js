const mongoose = require('mongoose');

const LOCKED_STATUSES = ['submitted', 'reviewed', 'approved', 'archived'];

const addendumSchema = new mongoose.Schema(
  {
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      required: true,
      maxlength: 500,
      trim: true,
    },
    body: {
      type: String,
      required: true,
      maxlength: 5000,
      trim: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  { _id: true },
);

const progressNoteSchema = new mongoose.Schema(
  {
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    clientName: {
      type: String,
      maxlength: 200,
    },

    /** Client user account — primary access key (mirrors Timesheet.clientId) */
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    /** Snapshot of NDIS number at note create/submit */
    ndisNumber: {
      type: String,
      maxlength: 50,
      trim: true,
      index: true,
    },

    /** Client-raised APP 13 style correction requests (do not rewrite locked content) */
    correctionRequests: {
      type: [
        {
          requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          reason: { type: String, required: true, maxlength: 1000, trim: true },
          status: {
            type: String,
            enum: ['open', 'resolved', 'declined'],
            default: 'open',
          },
          createdAt: { type: Date, default: Date.now },
          resolvedAt: Date,
          resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          resolutionNotes: { type: String, maxlength: 1000 },
        },
      ],
      default: [],
    },

    timesheetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Timesheet',
    },

    title: {
      type: String,
      required: true,
      maxlength: 200,
      trim: true,
    },
    content: {
      type: String,
      required: true,
      maxlength: 5000,
      trim: true,
    },

    category: {
      type: String,
      enum: [
        'daily_activities',
        'behavioral_observations',
        'medical_notes',
        'goals_progress',
        'incidents',
        'medications',
        'appointments',
        'other',
      ],
      required: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },

    structuredData: {
      behaviors: {
        type: [
          {
            behavior: String,
            frequency: String,
            triggers: [String],
            interventions: [String],
          },
        ],
        default: [],
      },
      goals: {
        type: [
          {
            goalId: mongoose.Schema.Types.ObjectId,
            progress: { type: Number, min: 0, max: 100 },
            notes: String,
          },
        ],
        default: [],
      },
      incident: {
        incidentType: { type: String },
        severity: String,
        witnesses: { type: [String], default: [] },
        actionsTaken: { type: [String], default: [] },
        followUpRequired: Boolean,
      },
      medical: {
        vitalSigns: {
          temperature: Number,
          bloodPressure: String,
          heartRate: Number,
          respiratoryRate: Number,
        },
        symptoms: { type: [String], default: [] },
        medications: { type: [String], default: [] },
        concerns: { type: [String], default: [] },
      },
    },

    attachments: {
      type: [
        {
          filename: String,
          originalName: String,
          mimeType: String,
          size: Number,
          url: String,
          publicId: { type: String, maxlength: 300 },
          uploadedAt: { type: Date, default: Date.now },
          discardedAt: { type: Date, default: null },
        },
      ],
      default: [],
    },

    confidentialityLevel: {
      type: String,
      enum: ['public', 'internal', 'restricted', 'confidential'],
      default: 'internal',
      index: true,
    },
    sharedWith: {
      type: [
        {
          userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          role: String,
          sharedAt: { type: Date, default: Date.now },
          permissions: {
            read: { type: Boolean, default: true },
            edit: { type: Boolean, default: false },
            share: { type: Boolean, default: false },
          },
        },
      ],
      default: [],
    },

    status: {
      type: String,
      enum: ['draft', 'submitted', 'reviewed', 'approved', 'archived'],
      default: 'draft',
      index: true,
    },
    submittedAt: Date,
    lockedAt: Date,

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: Date,
    reviewNotes: { type: String, maxlength: 500 },

    statusHistory: {
      type: [
        {
          from: { type: String, required: true },
          to: { type: String, required: true },
          by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          at: { type: Date, default: Date.now },
          reason: { type: String, maxlength: 500 },
        },
      ],
      default: [],
    },

    isLateEntry: { type: Boolean, default: false },
    lateReason: { type: String, maxlength: 500 },

    addenda: {
      type: [addendumSchema],
      default: [],
    },

    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProgressNoteTemplate',
    },
    /** Frozen template definition at apply/create time */
    templateVersion: { type: Number },
    definitionSnapshot: { type: mongoose.Schema.Types.Mixed },

    customFields: {
      type: [
        {
          fieldName: String,
          fieldType: String,
          value: mongoose.Schema.Types.Mixed,
        },
      ],
      default: [],
    },

    tags: {
      type: [{ type: String, maxlength: 50 }],
      default: [],
    },
    readCount: { type: Number, default: 0 },
    lastReadAt: Date,

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    /** Lifecycle bump (submit/return/approve) */
    version: { type: Number, default: 1 },
    /** Draft save concurrency — incremented on every successful PUT */
    revision: { type: Number, default: 1 },

    /** Incident SLA (category=incidents) */
    incidentSlaDueAt: { type: Date },
    incidentSlaBreachedAt: { type: Date },
    incidentEscalatedAt: { type: Date },

    // Soft-archive (submitted+ records) — never hard-deleted
    archivedAt: { type: Date, default: null, index: true },
    archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    archiveReason: { type: String, maxlength: 500 },

    // Soft-discard for never-submitted drafts only
    discardedAt: { type: Date, default: null, index: true },
    discardedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

progressNoteSchema.virtual('isContentLocked').get(function isContentLocked() {
  if (this.lockedAt) return true;
  if (this.archivedAt || this.discardedAt) return true;
  return LOCKED_STATUSES.includes(this.status);
});

progressNoteSchema.statics.LOCKED_STATUSES = LOCKED_STATUSES;

progressNoteSchema.statics.isContentLockedStatus = function isContentLockedStatus(status) {
  return LOCKED_STATUSES.includes(status);
};

progressNoteSchema.methods.isEditableBy = function isEditableBy(user) {
  if (!user) return false;
  if (this.archivedAt || this.discardedAt) return false;
  if (this.status !== 'draft' || this.lockedAt) return false;
  if (user.role === 'admin') return true;
  return String(this.workerId?._id || this.workerId) === String(user.id || user._id);
};

/** Active notes only (exclude archived + discarded drafts). */
progressNoteSchema.pre(/^find/, function excludeInactive(next) {
  if (this.getOptions().includeInactive === true) {
    return next();
  }
  this.where({ archivedAt: null, discardedAt: null });
  return next();
});

progressNoteSchema.index({ clientName: 1, createdAt: -1 });
progressNoteSchema.index({ clientId: 1, createdAt: -1 });
progressNoteSchema.index({ clientId: 1, status: 1 });
progressNoteSchema.index({ clientName: 1, workerId: 1, createdAt: -1 });
progressNoteSchema.index({ clientName: 1, category: 1, priority: 1 });
progressNoteSchema.index({ status: 1, createdAt: -1 });
progressNoteSchema.index({ tags: 1 });
progressNoteSchema.index({ title: 'text', content: 'text', tags: 'text' }, {
  weights: { title: 3, content: 2, tags: 1 },
});
progressNoteSchema.index({ workerId: 1, timesheetId: 1, createdAt: -1 });
progressNoteSchema.index({ timesheetId: 1, createdAt: -1 });
progressNoteSchema.index({ timesheetId: 1, status: 1, confidentialityLevel: 1, createdAt: -1 });
progressNoteSchema.index({ timesheetId: 1, status: 1 });
progressNoteSchema.index({ status: 1, submittedAt: -1 });
progressNoteSchema.index({ category: 1, incidentSlaDueAt: 1 });
progressNoteSchema.index({ 'correctionRequests.status': 1, updatedAt: -1 });

module.exports = mongoose.model('ProgressNote', progressNoteSchema);
module.exports.LOCKED_STATUSES = LOCKED_STATUSES;
