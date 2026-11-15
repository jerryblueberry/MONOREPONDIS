const asyncHandler = require('express-async-handler');
const AuditService = require('../services/auditService');
const {
  presentCareRecordAuditLog,
  CARE_RECORD_AUDIT_POLICY,
} = require('../utils/careRecordAuditPresenter');

/**
 * GET /api/v1/admin/care-records/audit-logs
 * Org-wide Timesheet + ProgressNote audit feed for admins.
 * Clinical note bodies are never returned — sanitized metadata only.
 */
exports.listCareRecordAuditLogs = asyncHandler(async (req, res) => {
  const {
    entityType,
    action,
    entityId,
    createdBy,
    subjectUserId,
    startDate,
    endDate,
    q,
    page = 1,
    limit = 25,
  } = req.query;

  const result = await AuditService.listCareRecordAudits(
    {
      entityType,
      action,
      entityId,
      createdBy,
      subjectUserId,
      startDate,
      endDate,
      q,
    },
    { page, limit },
  );

  const logs = (result.logs || []).map(presentCareRecordAuditLog);

  res.status(200).json({
    success: true,
    message: 'Care record audit logs retrieved',
    data: {
      logs,
      pagination: result.pagination,
      summary: result.summary,
      policy: CARE_RECORD_AUDIT_POLICY,
    },
  });
});
