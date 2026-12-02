const asyncHandler = require('express-async-handler');
const { sendAdminSuccess } = require('../utils/adminResponse');
const {
  processForAdmin,
  listReviewsForWorker,
  getReview,
  submitReview,
} = require('../services/documentIntelligenceReviewService');

/**
 * POST /api/v1/admin/workers/:workerId/documents/process
 */
exports.processWorkerDocument = asyncHandler(async (req, res) => {
  const data = await processForAdmin({
    workerId: req.params.workerId,
    adminUserId: req.user._id,
    fileUrl: req.body.file_url || req.body.fileUrl,
    certificationId: req.body.certification_id || req.body.certificationId,
    certificationBucket: req.body.certification_bucket || req.body.certificationBucket,
    certificationTypeName: req.body.certification_type_name || req.body.certificationTypeName,
    expectedDocumentType: req.body.expected_document_type || req.body.expectedDocumentType,
    targetFields: req.body.target_fields || req.body.targetFields,
    // Admin always runs LLM; enhanceWithAi / force only means bypass OCR cache.
    enhanceWithAi: Boolean(
      req.body.force
      ?? req.body.enhanceWithAi
      ?? req.body.enhance_with_ai,
    ),
    externalDocumentId: req.body.external_document_id || req.body.externalDocumentId,
  });

  return sendAdminSuccess(res, data, { message: 'Document processed' });
});

/**
 * GET /api/v1/admin/workers/:workerId/document-reviews
 */
exports.listWorkerDocumentReviews = asyncHandler(async (req, res) => {
  const data = await listReviewsForWorker(req.params.workerId, {
    limit: req.query.limit,
  });
  return sendAdminSuccess(res, data);
});

/**
 * GET /api/v1/admin/document-reviews/:reviewId
 */
exports.getDocumentReview = asyncHandler(async (req, res) => {
  const data = await getReview(req.params.reviewId);
  return sendAdminSuccess(res, data);
});

/**
 * POST /api/v1/admin/document-reviews/:reviewId/submit
 */
exports.submitDocumentReview = asyncHandler(async (req, res) => {
  const data = await submitReview({
    reviewId: req.params.reviewId,
    adminUserId: req.user._id,
    fieldDecisions: req.body.fieldDecisions || req.body.field_decisions || [],
    applyToProfile: req.body.applyToProfile !== false,
    complianceStatus: req.body.complianceStatus || req.body.compliance_status || null,
    rejectionReason: req.body.rejectionReason || req.body.rejection_reason || null,
    notes: req.body.notes || null,
    dismiss: Boolean(req.body.dismiss),
  });

  return sendAdminSuccess(res, data, { message: 'Review submitted' });
});
