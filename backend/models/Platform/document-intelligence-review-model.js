const mongoose = require('mongoose');

const fieldSnapshotSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    rawText: { type: String, default: null },
    confidence: { type: Number, default: null },
    source: { type: String, default: null },
    derived: { type: Boolean, default: false },
  },
  { _id: false },
);

const fieldDecisionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    decision: {
      type: String,
      enum: ['accept', 'correct', 'reject', 'skip'],
      required: true,
    },
    ocrValue: { type: mongoose.Schema.Types.Mixed, default: null },
    priorProfileValue: { type: mongoose.Schema.Types.Mixed, default: null },
    finalValue: { type: mongoose.Schema.Types.Mixed, default: null },
    decidedAt: { type: Date, default: Date.now },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false },
);

const documentIntelligenceReviewSchema = new mongoose.Schema(
  {
    workerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkerProfile',
      required: true,
      index: true,
    },
    certificationBucket: {
      type: String,
      enum: ['certifications', 'otherCertifications', 'cv', 'tracking'],
      required: true,
    },
    certificationId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    certificationTypeId: { type: mongoose.Schema.Types.ObjectId, default: null },
    documentRef: {
      publicId: { type: String, default: null },
      fileName: { type: String, default: null },
      fileUrl: { type: String, required: true },
      fileUrlHash: { type: String, required: true, index: true },
      mimeType: { type: String, default: null },
    },
    externalDocumentId: { type: String, required: true },

    ocrDocumentId: { type: String, default: null, sparse: true },
    pipelineVersion: { type: String, default: null },
    extractionStatus: {
      type: String,
      enum: ['completed', 'needs_review', 'failed', 'unknown'],
      default: 'unknown',
    },
    documentType: { type: String, default: null },
    hostFieldMode: { type: Boolean, default: false },
    cacheHit: { type: Boolean, default: false },
    complianceFromOcr: {
      overall: { type: String, default: null },
      nameMatchScore: { type: Number, default: null },
    },
    fieldSnapshot: [fieldSnapshotSchema],
    issues: { type: mongoose.Schema.Types.Mixed, default: null },
    llmAssist: { type: mongoose.Schema.Types.Mixed, default: null },
    extractionContext: { type: mongoose.Schema.Types.Mixed, default: null },

    humanReviewStatus: {
      type: String,
      enum: ['not_started', 'in_progress', 'confirmed', 'dismissed'],
      default: 'not_started',
      index: true,
    },
    fieldDecisions: [fieldDecisionSchema],
    reviewNotes: { type: String, default: null, maxlength: 2000 },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    complianceStatusApplied: { type: String, default: null },
    appliedToProfileAt: { type: Date, default: null },

    processedAt: { type: Date, default: Date.now },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    enhanceWithAi: { type: Boolean, default: false },
    ocrPatchSyncedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

documentIntelligenceReviewSchema.index({ workerUserId: 1, processedAt: -1 });
documentIntelligenceReviewSchema.index({ ocrDocumentId: 1 }, { unique: true, sparse: true });
documentIntelligenceReviewSchema.index({ certificationId: 1, processedAt: -1 });
documentIntelligenceReviewSchema.index({ humanReviewStatus: 1, processedAt: -1 });

module.exports = mongoose.model(
  'DocumentIntelligenceReview',
  documentIntelligenceReviewSchema,
);
