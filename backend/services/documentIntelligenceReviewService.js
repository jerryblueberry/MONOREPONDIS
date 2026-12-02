const crypto = require('crypto');
const mongoose = require('mongoose');
const WorkerProfile = require('../models/worker-profile-model');
const DocumentTracking = require('../models/documets-tracking-model');
const DocumentIntelligenceReview = require('../models/Platform/document-intelligence-review-model');
const AuditLog = require('../models/AuditLog/audit-log-model');
const AppError = require('../utils/appError');
const { processDocument, patchDocumentFields } = require('./ocr/ocrClient');
const { resolveExpectedDocumentType } = require('./ocr/documentAliases');
const { expandOcrTargetFields } = require('./ocr/expandOcrTargetFields');
const { logger } = require('../config/logger');

const normalizeUrl = (url) => String(url || '').trim().replace(/\/$/, '');

const hashUrl = (url) => crypto.createHash('sha256').update(normalizeUrl(url)).digest('hex');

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

const collectOwnedUrls = (worker, tracking) => {
  const owned = [];
  const pushDoc = (doc, meta) => {
    const rawUrl = doc?.url || doc?.documentUrl;
    if (!rawUrl) return;
    owned.push({
      url: normalizeUrl(rawUrl),
      publicId: doc.publicId || null,
      fileName: doc.fileName || doc.documentName || null,
      mimeType: doc.fileType || doc.mimeType || null,
      ...meta,
    });
  };

  (worker.certifications || []).forEach((cert) => {
    (cert.documents || []).forEach((doc) => {
      pushDoc(doc, {
        bucket: 'certifications',
        certificationId: cert._id,
        certificationTypeId: cert.certificationType?._id || cert.certificationType || null,
        certificationTypeName: cert.certificationType?.name || null,
        requiredFields: cert.certificationType?.requiredFields || [],
        profileFields: {
          number: cert.number,
          issuer: cert.issuer,
          state: cert.state,
          issuedDate: cert.issuedDate,
          expiryDate: cert.expiryDate,
          degree: cert.degree,
          insuranceType: cert.insuranceType,
        },
      });
    });
  });

  (worker.otherCertifications || []).forEach((cert) => {
    (cert.documents || []).forEach((doc) => {
      pushDoc(doc, {
        bucket: 'otherCertifications',
        certificationId: cert._id,
        certificationTypeId: null,
        certificationTypeName: cert.certificationTitle || cert.documentName || 'Other certification',
        requiredFields: [],
        profileFields: {
          number: cert.number,
          issuer: cert.issuer,
          issuedDate: cert.issuedDate,
          expiryDate: cert.expiryDate,
        },
      });
    });
  });

  if (worker.CV) {
    owned.push({
      url: normalizeUrl(worker.CV),
      publicId: null,
      fileName: 'CV',
      mimeType: null,
      bucket: 'cv',
      certificationId: null,
      certificationTypeId: null,
      certificationTypeName: 'CV',
      requiredFields: [],
      profileFields: {},
    });
  }

  (tracking?.overAlldocuments || []).forEach((doc) => {
    pushDoc(doc, {
      bucket: 'tracking',
      certificationId: null,
      certificationTypeId: null,
      certificationTypeName: doc.documentType || doc.documentName || 'Tracked document',
      requiredFields: [],
      profileFields: {},
    });
  });

  return owned;
};

const findOwnedDocument = (owned, fileUrl) => {
  const target = normalizeUrl(fileUrl);
  return owned.find((row) => row.url === target) || null;
};

const envelopeValue = (entry) => {
  if (entry == null) return null;
  if (typeof entry === 'object' && !Array.isArray(entry) && 'value' in entry) return entry.value;
  return entry;
};

const buildFieldSnapshot = (ocrData) => {
  const fields = ocrData?.fields || {};
  return Object.keys(fields).map((key) => {
    const entry = fields[key];
    const isObj = entry && typeof entry === 'object' && !Array.isArray(entry);
    return {
      key,
      value: isObj ? entry.value ?? null : entry,
      rawText: isObj ? entry.raw_text ?? entry.rawText ?? null : null,
      confidence: isObj && typeof entry.confidence === 'number' ? entry.confidence : null,
      source: isObj ? entry.source ?? null : null,
      derived: Boolean(isObj && entry.derived),
    };
  });
};

const parseDdMmYyyy = (value) => {
  if (value == null || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const str = String(value).trim();
  const m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) {
    const date = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const iso = new Date(str);
  return Number.isNaN(iso.getTime()) ? null : iso;
};

const writeAudit = async ({
  action,
  entityId,
  subjectUserId,
  createdBy,
  description,
  changes,
}) => {
  try {
    await AuditLog.create({
      entityType: 'Document',
      entityId,
      subjectUserId,
      action,
      description,
      changes,
      createdBy,
    });
  } catch (error) {
    logger.warn('Document intelligence audit write failed', { action, error: error.message });
  }
};

const toReviewDto = (doc) => {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: String(plain._id),
    workerUserId: String(plain.workerUserId),
    workerProfileId: String(plain.workerProfileId),
    certificationBucket: plain.certificationBucket,
    certificationId: plain.certificationId ? String(plain.certificationId) : null,
    certificationTypeId: plain.certificationTypeId ? String(plain.certificationTypeId) : null,
    documentRef: plain.documentRef,
    externalDocumentId: plain.externalDocumentId,
    ocrDocumentId: plain.ocrDocumentId,
    pipelineVersion: plain.pipelineVersion,
    extractionStatus: plain.extractionStatus,
    documentType: plain.documentType,
    hostFieldMode: plain.hostFieldMode,
    cacheHit: plain.cacheHit,
    complianceFromOcr: plain.complianceFromOcr,
    fieldSnapshot: plain.fieldSnapshot || [],
    issues: plain.issues,
    llmAssist: plain.llmAssist,
    extractionContext: plain.extractionContext,
    humanReviewStatus: plain.humanReviewStatus,
    fieldDecisions: plain.fieldDecisions || [],
    reviewNotes: plain.reviewNotes,
    reviewedAt: plain.reviewedAt,
    reviewedBy: plain.reviewedBy,
    complianceStatusApplied: plain.complianceStatusApplied,
    appliedToProfileAt: plain.appliedToProfileAt,
    processedAt: plain.processedAt,
    processedBy: plain.processedBy,
    enhanceWithAi: plain.enhanceWithAi,
    ocrPatchSyncedAt: plain.ocrPatchSyncedAt,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
  };
};

/**
 * Load worker by profile id or user id (admin route param).
 */
async function loadWorkerForAdmin(workerId) {
  if (!mongoose.Types.ObjectId.isValid(workerId)) {
    throw new AppError('Invalid worker ID', 400);
  }
  const worker = await WorkerProfile.findOne({
    $or: [{ _id: workerId }, { user: workerId }],
  })
    .populate({
      path: 'certifications.certificationType',
      select: 'name requiredFields isMandatory',
    })
    .populate('user', 'firstName lastName email');

  if (!worker || !worker.user) {
    throw new AppError('Worker not found', 404);
  }
  return worker;
}

async function processForAdmin({
  workerId,
  adminUserId,
  fileUrl,
  certificationId,
  certificationBucket,
  certificationTypeName,
  expectedDocumentType,
  targetFields,
  enhanceWithAi = false,
  externalDocumentId,
}) {
  if (!fileUrl || typeof fileUrl !== 'string') {
    throw new AppError('file_url is required', 400);
  }

  const worker = await loadWorkerForAdmin(workerId);
  const tracking = await DocumentTracking.findOne({ userId: worker.user._id }).lean();
  const owned = collectOwnedUrls(worker, tracking);
  const ownedDoc = findOwnedDocument(owned, fileUrl);
  if (!ownedDoc) {
    throw new AppError('Document URL is not owned by this worker', 403);
  }

  const bucket = certificationBucket || ownedDoc.bucket;
  const certId = certificationId || ownedDoc.certificationId;
  const typeName = certificationTypeName || ownedDoc.certificationTypeName;
  const resolvedType =
    expectedDocumentType
    || resolveExpectedDocumentType(typeName)
    || null;

  const isCv = bucket === 'cv' || resolvedType === 'cv';
  const enhance = Boolean(enhanceWithAi);
  const workerName = buildWorkerRegisteredName(worker, worker.user);

  const expanded = isCv
    ? []
    : expandOcrTargetFields(
      Array.isArray(targetFields) && targetFields.length
        ? targetFields
        : ownedDoc.requiredFields || [],
    );

  // Admin Document Intelligence: always use_llm + RAG (cleaner ops path).
  // Extract → force false (cache OK); Enhance / CV → force true (fresh).
  // Target worker identity is in worker_* fields; caller_* is observability only.
  const payload = {
    file_url: ownedDoc.url,
    external_document_id:
      externalDocumentId
      || `${bucket}:${certId || 'none'}:${ownedDoc.publicId || hashUrl(ownedDoc.url).slice(0, 12)}`,
    worker_id: String(worker.user._id),
    mime_type: ownedDoc.mimeType || null,
    file_type_hint: ownedDoc.mimeType || null,
    expected_document_type: isCv ? 'cv' : resolvedType,
    hinted_document_type: isCv ? 'cv' : resolvedType,
    certification_type_name: isCv ? 'CV' : typeName,
    residency_status: worker.residencyStatus || null,
    locale: 'en-AU',
    worker_registered_name: workerName,
    worker_display_name: workerName,
    force: enhance || isCv,
    use_llm: true,
    use_llm_rag: true,
    compliance_profile: process.env.OCR_COMPLIANCE_PROFILE || 'aged_care',
    caller_role: 'admin',
    caller_user_id: adminUserId ? String(adminUserId) : null,
  };
  if (expanded.length) payload.target_fields = expanded;

  const ocrData = await processDocument(payload);
  const fieldSnapshot = buildFieldSnapshot(ocrData);

  const review = await DocumentIntelligenceReview.create({
    workerUserId: worker.user._id,
    workerProfileId: worker._id,
    certificationBucket: bucket,
    certificationId: certId || null,
    certificationTypeId: ownedDoc.certificationTypeId || null,
    documentRef: {
      publicId: ownedDoc.publicId,
      fileName: ownedDoc.fileName,
      fileUrl: ownedDoc.url,
      fileUrlHash: hashUrl(ownedDoc.url),
      mimeType: ownedDoc.mimeType,
    },
    externalDocumentId: payload.external_document_id,
    ocrDocumentId: ocrData?.document_id ? String(ocrData.document_id) : null,
    pipelineVersion: ocrData?.pipeline_version || null,
    extractionStatus: ocrData?.extraction_status || 'unknown',
    documentType: ocrData?.document_type || payload.expected_document_type,
    hostFieldMode: Boolean(ocrData?.host_field_mode),
    cacheHit: Boolean(ocrData?.cache_hit),
    complianceFromOcr: {
      overall: ocrData?.compliance?.overall || null,
      nameMatchScore:
        typeof ocrData?.compliance?.name_match_score === 'number'
          ? ocrData.compliance.name_match_score
          : (typeof ocrData?.name_match_score === 'number' ? ocrData.name_match_score : null),
    },
    fieldSnapshot,
    issues: {
      issues: ocrData?.issues || [],
      warnings: ocrData?.warnings || [],
    },
    llmAssist: ocrData?.extras?.llm_assist || null,
    extractionContext: ocrData?.extras?.extraction_context || null,
    humanReviewStatus: 'in_progress',
    processedAt: new Date(),
    processedBy: adminUserId,
    enhanceWithAi: enhance,
  });

  if (certId && (bucket === 'certifications' || bucket === 'otherCertifications')) {
    const list = bucket === 'otherCertifications'
      ? worker.otherCertifications
      : worker.certifications;
    const cert = list?.id?.(certId);
    if (cert) {
      cert.lastOcrReviewId = review._id;
      cert.lastOcrDocumentId = review.ocrDocumentId;
      cert.lastOcrAt = new Date();
      await worker.save();
    }
  }

  await writeAudit({
    action: 'ocr_processed',
    entityId: review._id,
    subjectUserId: worker.user._id,
    createdBy: adminUserId,
    description: 'Admin ran Document Intelligence extract',
    changes: {
      extractionStatus: review.extractionStatus,
      documentType: review.documentType,
      fieldKeys: fieldSnapshot.map((f) => f.key),
      enhanceWithAi: enhance,
      certificationBucket: bucket,
    },
  });

  return {
    review: toReviewDto(review),
    ocr: ocrData,
    profileFields: ownedDoc.profileFields || {},
    workerDisplayName: workerName,
  };
}

async function listReviewsForWorker(workerId, { limit = 20 } = {}) {
  const worker = await loadWorkerForAdmin(workerId);
  const rows = await DocumentIntelligenceReview.find({ workerUserId: worker.user._id })
    .sort({ processedAt: -1 })
    .limit(Math.min(Number(limit) || 20, 100))
    .lean();
  return rows.map(toReviewDto);
}

async function getReview(reviewId) {
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw new AppError('Invalid review ID', 400);
  }
  const review = await DocumentIntelligenceReview.findById(reviewId).lean();
  if (!review) throw new AppError('Review not found', 404);
  return toReviewDto(review);
}

async function submitReview({
  reviewId,
  adminUserId,
  fieldDecisions = [],
  applyToProfile = true,
  complianceStatus = null,
  rejectionReason = null,
  notes = null,
  dismiss = false,
}) {
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    throw new AppError('Invalid review ID', 400);
  }

  const review = await DocumentIntelligenceReview.findById(reviewId);
  if (!review) throw new AppError('Review not found', 404);

  const worker = await WorkerProfile.findById(review.workerProfileId);
  if (!worker) throw new AppError('Worker profile not found', 404);

  const decidedAt = new Date();
  const decisions = (Array.isArray(fieldDecisions) ? fieldDecisions : []).map((row) => ({
    key: String(row.key),
    decision: ['accept', 'correct', 'reject', 'skip'].includes(row.decision)
      ? row.decision
      : 'skip',
    ocrValue: row.ocrValue ?? null,
    priorProfileValue: row.priorProfileValue ?? null,
    finalValue: row.finalValue ?? null,
    decidedAt,
    decidedBy: adminUserId,
  }));

  review.fieldDecisions = decisions;
  review.reviewNotes = notes || null;
  review.reviewedAt = decidedAt;
  review.reviewedBy = adminUserId;
  review.humanReviewStatus = dismiss ? 'dismissed' : 'confirmed';

  const patchFields = {};
  decisions.forEach((d) => {
    if (d.decision === 'accept' || d.decision === 'correct') {
      if (d.finalValue != null && d.finalValue !== '') {
        patchFields[d.key] = { value: d.finalValue };
      }
    }
  });

  if (review.ocrDocumentId && Object.keys(patchFields).length) {
    try {
      await patchDocumentFields(review.ocrDocumentId, {
        fields: patchFields,
        reviewer_id: String(adminUserId),
      });
      review.ocrPatchSyncedAt = new Date();
    } catch (error) {
      logger.warn('OCR PATCH after admin review failed', {
        reviewId: String(review._id),
        statusCode: error.statusCode,
        message: error.message,
      });
    }
  }

  const resolveCert = () => {
    if (!review.certificationId) return null;
    if (review.certificationBucket === 'certifications') {
      return worker.certifications.id(review.certificationId);
    }
    if (review.certificationBucket === 'otherCertifications') {
      return worker.otherCertifications.id(review.certificationId);
    }
    return null;
  };

  let appliedFields = [];
  if (
    applyToProfile
    && !dismiss
    && (review.certificationBucket === 'certifications' || review.certificationBucket === 'otherCertifications')
    && review.certificationId
  ) {
    const cert = resolveCert();
    if (cert) {
      decisions.forEach((d) => {
        if (d.decision !== 'accept' && d.decision !== 'correct') return;
        if (d.finalValue == null || d.finalValue === '') return;
        const key = d.key;
        if (['issuedDate', 'expiryDate', 'dateOfCompletion'].includes(key)) {
          const parsed = parseDdMmYyyy(d.finalValue);
          if (parsed) {
            if (key === 'dateOfCompletion' && review.certificationBucket === 'otherCertifications') {
              return;
            }
            cert[key] = parsed;
            appliedFields.push(key);
          }
          return;
        }
        if (['number', 'issuer', 'state', 'insuranceType', 'degree', 'licenseNo', 'workerScreeningId', 'policeRefNo', 'subclass'].includes(key)) {
          if (
            review.certificationBucket === 'otherCertifications'
            && !['number', 'issuer'].includes(key)
          ) {
            return;
          }
          cert[key] = d.finalValue;
          appliedFields.push(key);
        }
      });
      cert.lastOcrReviewId = review._id;
      cert.lastOcrDocumentId = review.ocrDocumentId;
      cert.lastOcrAt = new Date();
      review.appliedToProfileAt = new Date();
    }
  }

  if (complianceStatus && ['Pending', 'Verified', 'Rejected', 'Expiring Soon', 'Expired'].includes(complianceStatus)) {
    if (complianceStatus === 'Rejected' && (!rejectionReason || !String(rejectionReason).trim())) {
      throw new AppError('Rejection reason is required when rejecting', 400);
    }
    if (
      complianceStatus === 'Verified'
      && review.complianceFromOcr?.overall === 'fail'
      && !String(notes || '').trim()
    ) {
      throw new AppError('Add review notes to verify when OCR compliance failed', 400);
    }

    if (
      (review.certificationBucket === 'certifications' || review.certificationBucket === 'otherCertifications')
      && review.certificationId
    ) {
      const cert = resolveCert();
      if (cert) {
        cert.verificationStatus = complianceStatus;
        cert.verifiedBy = adminUserId;
        cert.verificationDate = new Date();
        if (complianceStatus === 'Verified') cert.verificationAxis = 'VERIFIED';
        if (complianceStatus === 'Rejected') {
          cert.verificationAxis = 'REJECTED';
          cert.rejectionReason = rejectionReason;
        } else {
          cert.rejectionReason = undefined;
        }
        review.complianceStatusApplied = complianceStatus;
      }
    }
  }

  await review.save();
  await worker.save();

  if (complianceStatus === 'Verified' || appliedFields.length) {
    try {
      const {
        evaluateWorkerEligibility,
        cacheEligibilitySummary,
      } = require('./workerComplianceEvaluationService');
      const decision = await evaluateWorkerEligibility({ workerProfileId: worker._id });
      await cacheEligibilitySummary(worker._id, decision);
    } catch (error) {
      logger.warn('Eligibility refresh after OCR review failed', { error: error.message });
    }
  }

  await writeAudit({
    action: 'ocr_review_submitted',
    entityId: review._id,
    subjectUserId: review.workerUserId,
    createdBy: adminUserId,
    description: dismiss ? 'Admin dismissed OCR review' : 'Admin submitted OCR field review',
    changes: {
      humanReviewStatus: review.humanReviewStatus,
      decisionKeys: decisions.map((d) => ({ key: d.key, decision: d.decision })),
      complianceStatusApplied: review.complianceStatusApplied,
      appliedFields,
      ocrPatchSynced: Boolean(review.ocrPatchSyncedAt),
    },
  });

  if (appliedFields.length) {
    await writeAudit({
      action: 'ocr_fields_applied',
      entityId: review._id,
      subjectUserId: review.workerUserId,
      createdBy: adminUserId,
      description: 'Accepted OCR fields applied to worker certification',
      changes: { appliedFields },
    });
  }

  const certOut = resolveCert();

  return {
    review: toReviewDto(review),
    certification: certOut
      ? {
          _id: certOut._id,
          number: certOut.number,
          issuer: certOut.issuer,
          issuedDate: certOut.issuedDate,
          expiryDate: certOut.expiryDate,
          verificationStatus: certOut.verificationStatus,
          rejectionReason: certOut.rejectionReason,
          lastOcrReviewId: certOut.lastOcrReviewId,
          lastOcrDocumentId: certOut.lastOcrDocumentId,
          lastOcrAt: certOut.lastOcrAt,
        }
      : null,
  };
}

module.exports = {
  processForAdmin,
  listReviewsForWorker,
  getReview,
  submitReview,
  toReviewDto,
  hashUrl,
  buildFieldSnapshot,
};
