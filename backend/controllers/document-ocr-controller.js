const asyncHandler = require('express-async-handler');
const WorkerProfile = require('../models/worker-profile-model');
const User = require('../models/user-model');
const { processDocument } = require('../services/ocr/ocrClient');
const { resolveExpectedDocumentType } = require('../services/ocr/documentAliases');
const { expandOcrTargetFields } = require('../services/ocr/expandOcrTargetFields');

const buildWorkerRegisteredName = (...sources) => {
  for (const source of sources) {
    if (!source) continue;
    const fromParts = [source.firstName, source.lastName].filter(Boolean).join(' ').trim();
    if (fromParts) return fromParts;
    const display = String(source.displayName || source.name || '').trim();
    if (display) return display;
  }
  return null;
};

/**
 * POST /api/v1/documents/process
 * Authenticated proxy to the Document Intelligence OCR service.
 * Keeps the OCR API key server-side and enriches worker context.
 *
 * Must-fix for NAME_MISMATCH + specialised extractors:
 * - always set worker_display_name from Mongo worker/user name
 * - always send expected_document_type + hinted_document_type as OCR slug
 *   (e.g. insurance_policy), not only the human CertificationType.name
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
    use_llm: useLlm,
    use_llm_rag: useLlmRag,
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

  let workerName = buildWorkerRegisteredName(profile, req.user);
  if (!workerName) {
    const user = await User.findById(req.user._id).select('firstName lastName').lean();
    workerName = buildWorkerRegisteredName(user, profile, req.user);
  }

  // Prefer explicit OCR slug from the client; always resolve human labels → slug.
  const resolvedFromLabel = resolveExpectedDocumentType(certificationTypeName);
  const resolvedType =
    expectedDocumentType
    || hintedDocumentType
    || resolvedFromLabel;

  const cvName = String(certificationTypeName || '').trim().toLowerCase();
  const isCv = resolvedType === 'cv'
    || cvName === 'cv'
    || cvName === 'resume'
    || cvName === 'curriculum vitae';

  const documentType = isCv ? 'cv' : resolvedType;
  const enhanceWithLlm = Boolean(useLlm);
  const forceFresh = enhanceWithLlm || isCv || Boolean(force);

  const payload = {
    file_url: fileUrl,
    external_document_id: externalDocumentId || null,
    worker_id: String(req.user._id),
    mime_type: mimeType || fileTypeHint || null,
    file_type_hint: fileTypeHint || mimeType || null,
    // Always send the OCR slug when known — do not rely on human label alone.
    expected_document_type: documentType || null,
    hinted_document_type: documentType || hintedDocumentType || null,
    certification_type_name: isCv ? (certificationTypeName || 'CV') : (certificationTypeName || null),
    residency_status: residencyStatus || profile?.residencyStatus || null,
    locale: locale || 'en-AU',
    worker_registered_name: workerName,
    worker_display_name: workerName,
    force: forceFresh,
    use_llm: enhanceWithLlm,
    compliance_profile: process.env.OCR_COMPLIANCE_PROFILE || 'aged_care',
  };

  payload.use_llm_rag = enhanceWithLlm
    ? (useLlmRag === undefined || useLlmRag === null ? true : Boolean(useLlmRag))
    : null;

  if (!workerName) {
    req.log?.warn('OCR process missing worker_display_name — NAME_MISMATCH will be unreliable');
  }

  // CV has no host field map. For certs, expand thin requiredFields so dates/issuer project.
  if (!isCv) {
    const expanded = expandOcrTargetFields(targetFields);
    if (expanded.length > 0) {
      payload.target_fields = expanded;
    }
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
