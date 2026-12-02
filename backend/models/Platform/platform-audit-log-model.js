const mongoose = require('mongoose');

/**
 * Platform-wide governance audit feed (Phase 4).
 * Separate from care-record AuditLog to avoid enum coupling.
 */
const platformAuditLogSchema = new mongoose.Schema(
  {
    domain: {
      type: String,
      enum: ['settings', 'compliance', 'incident', 'consent', 'retention', 'matching', 'system'],
      required: true,
      index: true,
    },
    action: { type: String, required: true, trim: true, maxlength: 64, index: true },
    entityType: { type: String, required: true, trim: true, maxlength: 64 },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    description: { type: String, trim: true, maxlength: 2000 },
    meta: { type: mongoose.Schema.Types.Mixed },
    ipAddress: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 512 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'platform_audit_logs' },
);

platformAuditLogSchema.index({ createdAt: -1 });
platformAuditLogSchema.index({ domain: 1, createdAt: -1 });

module.exports = mongoose.model('PlatformAuditLog', platformAuditLogSchema);
