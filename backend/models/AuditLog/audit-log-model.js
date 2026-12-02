/**
 * Enterprise-grade audit logging for compliance and tracking.
 * Supports Timesheets, Progress Notes, Client/Worker profiles, Users, Documents.
 *
 * Additive only: existing entityType/action values stay valid.
 */

const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  entityType: {
    type: String,
    enum: [
      'Timesheet',
      'ProgressNote',
      'ClientProfile',
      'WorkerProfile',
      'Job',
      'Document',
      'User',
    ],
    required: true,
  },
  entityId: { type: mongoose.Schema.Types.ObjectId, required: true },

  /** Whose account this event is about (worker/client). May differ from createdBy for admin actions. */
  subjectUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true,
  },

  action: {
    type: String,
    enum: [
      'created',
      'updated',
      'submitted',
      'approved',
      'rejected',
      'returned',
      'shared',
      'status_changed',
      'deleted',
      'restored',
      'archived',
      'addendum',
      'read',
      'exported',
      'acknowledged',
      'reviewed',
      'ocr_processed',
      'ocr_review_submitted',
      'ocr_fields_applied',
    ],
    required: true,
  },

  description: { type: String },

  changes: { type: mongoose.Schema.Types.Mixed },

  /** Optional request context for compliance review (set when available). */
  ipAddress: { type: String, maxlength: 64 },
  userAgent: { type: String, maxlength: 512 },

  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
}, {
  timestamps: false,
});

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, action: 1, createdAt: -1 });
auditLogSchema.index({ subjectUserId: 1, createdAt: -1 });
auditLogSchema.index({ createdBy: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
