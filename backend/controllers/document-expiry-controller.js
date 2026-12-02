const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const WorkerProfile = require('../models/worker-profile-model');
const CertificationType = require('../models/certification-type-model');
const DocumentExpiryEvent = require('../models/Platform/document-expiry-event-model');
const AppError = require('../utils/appError');
const { sendAdminSuccess } = require('../utils/adminResponse');
const {
  manualRemind,
  patchExpiryDate,
  replaceCertificate,
} = require('../services/documentExpiryOrchestrator');
const { calculateExpiryStatus, certStableId } = require('../services/documentExpiryService');
const { listDeliveries, processOutbox } = require('../services/notificationOutboxService');
const { EXPIRY_STATUS } = require('../constants/documentExpiry');

function flattenDocs(profile, typeNameById) {
  const rows = [];
  const push = (cert, certPath) => {
    if (cert.supersededAt) return;
    const id = certStableId(cert) || cert.documentKey;
    const title =
      certPath === 'otherCertifications'
        ? cert.certificationTitle || 'Other certificate'
        : typeNameById.get(String(cert.certificationType)) || 'Certification';
    const calc = calculateExpiryStatus({
      expiryDate: cert.expiryDate,
      requiresExpiry: Boolean(cert.expiryDate) || certPath === 'certifications',
    });
    rows.push({
      profileId: profile._id,
      workerUserId: profile.user?._id || profile.user,
      workerName: [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Worker',
      workerEmail: profile.user?.email,
      certPath,
      certId: id,
      title,
      verificationStatus: cert.verificationStatus,
      verificationAxis: cert.verificationAxis,
      expiryStatus: cert.expiryStatus || calc.expiryStatus,
      expiryDate: cert.expiryDate,
      issuedDate: cert.issuedDate,
      daysRemaining: cert.daysRemaining ?? calc.daysRemaining,
      documents: cert.documents,
      rejectionReason: cert.rejectionReason,
      replacementFor: cert.replacementFor,
    });
  };
  (profile.certifications || []).forEach((c) => push(c, 'certifications'));
  (profile.otherCertifications || []).forEach((c) => push(c, 'otherCertifications'));
  return rows;
}

exports.getOverview = asyncHandler(async (req, res) => {
  const profiles = await WorkerProfile.find({
    $or: [{ 'certifications.0': { $exists: true } }, { 'otherCertifications.0': { $exists: true } }],
  })
    .select('certifications otherCertifications')
    .lean();

  const counts = {
    totalActive: 0,
    expiring90: 0,
    expiring30: 0,
    expired: 0,
    pendingVerification: 0,
    missingExpiryDate: 0,
  };

  for (const p of profiles) {
    for (const path of ['certifications', 'otherCertifications']) {
      for (const c of p[path] || []) {
        if (c.supersededAt) continue;
        counts.totalActive += 1;
        const calc = calculateExpiryStatus({
          expiryDate: c.expiryDate,
          requiresExpiry: path === 'certifications' ? true : Boolean(c.expiryDate),
        });
        const status = c.expiryStatus || calc.expiryStatus;
        if (status === EXPIRY_STATUS.EXPIRED) counts.expired += 1;
        if (status === EXPIRY_STATUS.DATE_REQUIRED) counts.missingExpiryDate += 1;
        if (calc.daysRemaining != null && calc.daysRemaining >= 0 && calc.daysRemaining <= 90) {
          counts.expiring90 += 1;
        }
        if (calc.daysRemaining != null && calc.daysRemaining >= 0 && calc.daysRemaining <= 30) {
          counts.expiring30 += 1;
        }
        if (c.verificationStatus === 'Pending' || c.verificationAxis === 'PENDING_REVIEW') {
          counts.pendingVerification += 1;
        }
      }
    }
  }

  const failedDeliveries = await listDeliveries({ status: 'DEAD', limit: 1 });
  counts.notificationsFailed = failedDeliveries.total || 0;

  return sendAdminSuccess(res, counts);
});

exports.listDocuments = asyncHandler(async (req, res) => {
  const {
    expiryStatus,
    verificationStatus,
    q,
    page = 1,
    limit = 50,
  } = req.query;

  const types = await CertificationType.find({}).select('_id name').lean();
  const typeNameById = new Map(types.map((t) => [String(t._id), t.name]));

  const profiles = await WorkerProfile.find({
    $or: [{ 'certifications.0': { $exists: true } }, { 'otherCertifications.0': { $exists: true } }],
  })
    .populate('user', 'email firstName lastName')
    .select('firstName lastName user certifications otherCertifications')
    .lean();

  let rows = profiles.flatMap((p) => flattenDocs(p, typeNameById));

  if (expiryStatus) {
    rows = rows.filter((r) => r.expiryStatus === expiryStatus);
  }
  if (verificationStatus) {
    rows = rows.filter((r) => r.verificationStatus === verificationStatus);
  }
  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.workerName?.toLowerCase().includes(needle) ||
        r.workerEmail?.toLowerCase().includes(needle) ||
        r.title?.toLowerCase().includes(needle),
    );
  }

  rows.sort((a, b) => {
    const da = a.daysRemaining == null ? 99999 : a.daysRemaining;
    const db = b.daysRemaining == null ? 99999 : b.daysRemaining;
    return da - db;
  });

  const pageNum = Math.max(1, Number(page) || 1);
  const lim = Math.min(100, Number(limit) || 50);
  const total = rows.length;
  const documents = rows.slice((pageNum - 1) * lim, pageNum * lim);

  return sendAdminSuccess(res, { documents }, {
    meta: { page: pageNum, limit: lim, total, totalPages: Math.ceil(total / lim) || 1 },
  });
});

exports.getDocument = asyncHandler(async (req, res) => {
  const { profileId, certId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(profileId)) {
    throw new AppError('Invalid profile id', 400);
  }
  const profile = await WorkerProfile.findById(profileId)
    .populate('user', 'email firstName lastName')
    .lean();
  if (!profile) throw new AppError('Not found', 404);

  const types = await CertificationType.find({}).select('_id name').lean();
  const typeNameById = new Map(types.map((t) => [String(t._id), t.name]));
  const rows = flattenDocs(profile, typeNameById);
  const doc = rows.find((r) => String(r.certId) === String(certId));
  if (!doc) throw new AppError('Document not found', 404);

  const events = await DocumentExpiryEvent.find({
    workerProfileId: profileId,
    certId: String(certId),
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return sendAdminSuccess(res, { document: doc, notificationHistory: events });
});

exports.remind = asyncHandler(async (req, res) => {
  const { profileId, certId } = req.params;
  const certPath = req.body.certPath || 'certifications';
  const event = await manualRemind({
    profileId,
    certPath,
    certId,
    adminUserId: req.user._id || req.user.id,
  });
  return sendAdminSuccess(res, { event }, { message: 'Reminder queued' });
});

exports.correctExpiryDate = asyncHandler(async (req, res) => {
  const { profileId, certId } = req.params;
  const { expiryDate, reason, certPath = 'certifications' } = req.body;
  if (!expiryDate) throw new AppError('expiryDate is required', 400);
  const result = await patchExpiryDate({
    profileId,
    certPath,
    certId,
    expiryDate,
    reason,
    adminUserId: req.user._id || req.user.id,
  });
  return sendAdminSuccess(res, result, { message: 'Expiry date updated' });
});

exports.listDeliveryFailures = asyncHandler(async (req, res) => {
  const status = req.query.status || 'DEAD';
  const data = await listDeliveries({
    status,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendAdminSuccess(res, data);
});

exports.workerExpiryList = asyncHandler(async (req, res) => {
  const userId = req.user._id || req.user.id;
  const profile = await WorkerProfile.findOne({ user: userId }).lean();
  if (!profile) throw new AppError('Worker profile not found', 404);
  const types = await CertificationType.find({}).select('_id name').lean();
  const typeNameById = new Map(types.map((t) => [String(t._id), t.name]));
  const documents = flattenDocs(profile, typeNameById);
  return res.status(200).json({
    status: 'success',
    data: { documents },
  });
});

exports.workerReplace = asyncHandler(async (req, res) => {
  const userId = req.user._id || req.user.id;
  const profile = await WorkerProfile.findOne({ user: userId });
  if (!profile) throw new AppError('Worker profile not found', 404);
  const { certId } = req.params;
  const certPath = req.body.certPath || 'certifications';
  const { issuedDate, expiryDate, documents, certificationType, certificationTitle, number, issuer, state } =
    req.body;

  if (!documents || !Array.isArray(documents) || documents.length === 0) {
    throw new AppError('documents array is required', 400);
  }

  const payload =
    certPath === 'otherCertifications'
      ? { certificationTitle, documents, issuedDate, expiryDate }
      : {
          certificationType,
          number,
          issuer,
          state,
          issuedDate,
          expiryDate,
          documents,
        };

  const result = await replaceCertificate({
    profileId: profile._id,
    certPath,
    certId,
    newCertPayload: payload,
  });

  return res.status(201).json({
    status: 'success',
    message: 'Replacement submitted for verification',
    data: result,
  });
});

exports.processOutboxCron = asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization;
  const cronSecret = process.env.CRON_SECRET || 'your-secure-cron-secret';
  if (!authHeader || authHeader !== `Bearer ${cronSecret}`) {
    throw new AppError('Unauthorized', 401);
  }
  const results = await processOutbox({ limit: Number(req.query.limit) || 40 });
  return res.status(200).json({ success: true, data: results });
});
