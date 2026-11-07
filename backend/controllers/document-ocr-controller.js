const asyncHandler = require('express-async-handler');
const WorkerProfile = require('../models/worker-profile-model');
const { processDocument } = require('../services/ocr/ocrClient');
const { resolveExpectedDocumentType } = require('../services/ocr/documentAliases');

const buildWorkerRegisteredName = (user, profile) => {
  const fromProfile = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ').trim();
  if (fromProfile) return fromProfile;
  const fromUser = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  return fromUser || null;
};

/**
 * POST /api/v1/documents/process
 * Authenticated proxy to the Document Intelligence OCR service.
 * Keeps the OCR API key server-side and enriches worker context.
 */
exports.processDocument = asyncHandler(async (req, res) => {
  const {
    file_url: fileUrl,
    external_document_id: externalDocumentId,
    mime_type: mimeType,
    file_type_hint: fileTypeHint,
    expected_document_type: expectedDocumentType,
    hinted_document_type: hintedDocumentType,
    certification_type_name: certificationTypeName,
    residency_status: residencyStatus,
    target_fields: targetFields,
    locale,
    force,
  } = req.body || {};

  if (!fileUrl || typeof fileUrl !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'file_url is required',
    });
  }

  const profile = await WorkerProfile.findOne({ user: req.user._id })
    .select('firstName lastName residencyStatus')
    .lean();

  const resolvedType =
    expectedDocumentType
    || hintedDocumentType
    || resolveExpectedDocumentType(certificationTypeName);

  const cvName = String(certificationTypeName || '').trim().toLowerCase();
  const isCv = resolvedType === 'cv'
    || cvName === 'cv'
    || cvName === 'resume'
    || cvName === 'curriculum vitae';

  const workerName = buildWorkerRegisteredName(req.user, profile);

  const payload = {
    file_url: fileUrl,
    external_document_id: externalDocumentId || null,
    worker_id: String(req.user._id),
    mime_type: mimeType || fileTypeHint || null,
    file_type_hint: fileTypeHint || mimeType || null,
    expected_document_type: isCv ? 'cv' : resolvedType,
    hinted_document_type: isCv ? 'cv' : resolvedType,
    certification_type_name: isCv ? (certificationTypeName || 'CV') : (certificationTypeName || null),
    residency_status: residencyStatus || profile?.residencyStatus || null,
    locale: locale || 'en-AU',
    worker_registered_name: workerName,
    worker_display_name: workerName,
    force: isCv ? true : Boolean(force),
  };

  // A CV has no host field map. Sending target_fields projects a few Mongo keys
  // and drops professional_summary, skills, work_experience, and education.
  if (!isCv && Array.isArray(targetFields) && targetFields.length > 0) {
    payload.target_fields = targetFields;
  }

  try {
    const data = await processDocument(payload);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    const status = error.statusCode || 502;
    return res.status(status).json({
      success: false,
      message: error.message || 'OCR processing failed',
      data: error.ocrBody || null,
    });
  }
});
