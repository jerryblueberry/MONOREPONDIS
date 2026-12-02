const asyncHandler = require('express-async-handler');
const ClientProfile = require('../../models/client-profile-model');
const User = require('../../models/user-model');
const { processDocument } = require('../../services/ocr/ocrClient');
const {
  resolveClientDocumentType,
  clientDocumentTypeLabel,
  shouldSkipClientOcr,
} = require('../../services/ocr/clientDocumentAliases');
const { resolveClientOcrTargetFields } = require('../../services/ocr/clientOcrTargetFields');

const buildClientDisplayName = (...sources) => {
  for (const source of sources) {
    if (!source) continue;
    const org = String(source.organizationName || '').trim();
    if (org) return org;
    const fromParts = [source.firstName, source.lastName].filter(Boolean).join(' ').trim();
    if (fromParts) return fromParts;
    const display = String(source.displayName || source.name || '').trim();
    if (display) return display;
  }
  return null;
};

/**
 * POST /api/v1/client/documents/process
 * Client-scoped OCR proxy — same Python Document Intelligence service as workers.
 * Enriches display name from ClientProfile / User. Does not run OCR in this host.
 */
exports.processClientDocument = asyncHandler(async (req, res) => {
  const {
    file_url: fileUrl,
    external_document_id: externalDocumentId,
    mime_type: mimeType,
    file_type_hint: fileTypeHint,
    client_document_type: clientDocumentType,
    expected_document_type: expectedDocumentType,
    hinted_document_type: hintedDocumentType,
    certification_type_name: certificationTypeName,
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

  if (shouldSkipClientOcr(clientDocumentType)) {
    return res.status(200).json({
      success: true,
      data: null,
      skipped: true,
      message: 'OCR is not run for medical records. Enter details manually.',
    });
  }

  // Prefer the signed-in person's legal name for NAME_MISMATCH (IDs / plans).
  // Fall back to organisation name only when no person name exists.
  const user = await User.findById(req.user._id).select('firstName lastName').lean();
  const profile = await ClientProfile.findOne({ user: req.user._id })
    .select('accountType organizationName')
    .lean();

  const personName = buildClientDisplayName(user, req.user);
  const orgName = profile?.organizationName
    ? String(profile.organizationName).trim()
    : '';
  const displayName = personName || orgName || buildClientDisplayName(profile, req.user) || null;

  const resolvedFromClientType = resolveClientDocumentType(clientDocumentType);
  const documentType =
    expectedDocumentType
    || hintedDocumentType
    || resolvedFromClientType
    || null;

  const typeLabel =
    certificationTypeName
    || clientDocumentTypeLabel(clientDocumentType);

  const enhanceWithLlm = Boolean(useLlm) || !documentType;
  const forceFresh = enhanceWithLlm || Boolean(force);

  const payload = {
    file_url: fileUrl,
    external_document_id: externalDocumentId || null,
    worker_id: String(req.user._id),
    mime_type: mimeType || fileTypeHint || null,
    file_type_hint: fileTypeHint || mimeType || null,
    locale: locale || 'en-AU',
    worker_registered_name: displayName,
    worker_display_name: displayName,
    force: forceFresh,
    use_llm: enhanceWithLlm,
    compliance_profile: process.env.OCR_COMPLIANCE_PROFILE || 'aged_care',
    caller_role: 'client',
    caller_user_id: String(req.user._id),
  };

  // Only lock OCR to a type when we have a real slug. Sending certification_type_name
  // "Other" made OCR alias to training_certificate and fight the DL classifier.
  if (documentType) {
    payload.expected_document_type = documentType;
    payload.hinted_document_type = documentType;
    payload.certification_type_name = typeLabel;
  }

  payload.use_llm_rag = enhanceWithLlm
    ? (useLlmRag === undefined || useLlmRag === null ? true : Boolean(useLlmRag))
    : null;

  payload.target_fields = resolveClientOcrTargetFields(
    clientDocumentType,
    Array.isArray(targetFields) ? targetFields : null,
  );

  if (!displayName) {
    req.log?.warn('Client OCR process missing display name — NAME_MISMATCH may be unreliable');
  }

  try {
    const data = await processDocument(payload);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    const status = error.statusCode || error.response?.status || 502;
    return res.status(status).json({
      success: false,
      message: error.message || 'Document Intelligence service unavailable',
      code: 'OCR_PROCESS_FAILED',
    });
  }
});
