const ConsentVersion = require('../models/Platform/consent-version-model');
const { logPlatformEvent } = require('./platformAuditService');
const AppError = require('../utils/appError');

async function listConsentVersions() {
  return ConsentVersion.find({}).sort({ effectiveFrom: -1, createdAt: -1 }).lean();
}

async function getCurrentConsentVersion() {
  const current = await ConsentVersion.findOne({ isCurrent: true }).lean();
  if (current) return current;
  return ConsentVersion.findOne({}).sort({ effectiveFrom: -1 }).lean();
}

async function createConsentVersion(actorId, body, req = null) {
  const doc = await ConsentVersion.create({
    version: String(body.version).trim(),
    title: body.title,
    summary: body.summary || '',
    body: body.body || '',
    effectiveFrom: body.effectiveFrom ? new Date(body.effectiveFrom) : new Date(),
    effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : undefined,
    isCurrent: false,
    createdBy: actorId,
  });
  await logPlatformEvent({
    domain: 'consent',
    action: 'created',
    entityType: 'ConsentVersion',
    entityId: doc._id,
    actorId,
    description: `Consent version ${doc.version} created`,
    req,
  });
  return doc;
}

async function publishConsentVersion(id, actorId, req = null) {
  const doc = await ConsentVersion.findById(id);
  if (!doc) throw new AppError('Consent version not found', 404);

  await ConsentVersion.updateMany({ isCurrent: true }, { $set: { isCurrent: false } });
  doc.isCurrent = true;
  doc.publishedAt = new Date();
  doc.publishedBy = actorId;
  if (!doc.effectiveFrom) doc.effectiveFrom = new Date();
  await doc.save();

  await logPlatformEvent({
    domain: 'consent',
    action: 'published',
    entityType: 'ConsentVersion',
    entityId: doc._id,
    actorId,
    description: `Consent version ${doc.version} published as current`,
    req,
  });
  return doc;
}

module.exports = {
  listConsentVersions,
  getCurrentConsentVersion,
  createConsentVersion,
  publishConsentVersion,
};
