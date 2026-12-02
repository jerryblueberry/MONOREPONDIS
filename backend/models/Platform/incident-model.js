const mongoose = require('mongoose');

/**
 * Operational incidents register (Phase 4).
 * Explicitly NOT a substitute for NDIS Commission reportable-incident reporting.
 */
const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'investigating', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    category: {
      type: String,
      enum: ['platform', 'care', 'safety', 'privacy', 'other'],
      default: 'other',
    },
    relatedClientProfile: { type: mongoose.Schema.Types.ObjectId, ref: 'ClientProfile' },
    relatedWorkerProfile: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkerProfile' },
    relatedJob: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    relatedProgressNote: { type: mongoose.Schema.Types.ObjectId, ref: 'ProgressNote' },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolutionNotes: { type: String, trim: true, maxlength: 5000, default: '' },
    resolvedAt: Date,
    closedAt: Date,
    legalHold: { type: Boolean, default: false },
    /** Admin acknowledges internal register ≠ statutory NDIS reporting */
    nonStatutoryAck: { type: Boolean, default: false },
    statusHistory: [
      {
        from: String,
        to: String,
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: String,
        _id: false,
      },
    ],
  },
  { timestamps: true, collection: 'incidents' },
);

incidentSchema.index({ createdAt: -1 });
incidentSchema.index({ status: 1, severity: 1, createdAt: -1 });

module.exports = mongoose.model('Incident', incidentSchema);
