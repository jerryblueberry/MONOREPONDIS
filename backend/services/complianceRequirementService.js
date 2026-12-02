const ComplianceRequirement = require('../models/Platform/compliance-requirement-model');
const { logPlatformEvent } = require('./platformAuditService');

async function listRequirements({ activeOnly = false, serviceType, jurisdiction } = {}) {
  const query = {};
  if (activeOnly) query.active = true;
  if (serviceType) query.serviceType = String(serviceType).toLowerCase();
  if (jurisdiction) query.jurisdiction = String(jurisdiction).toUpperCase();
  return ComplianceRequirement.find(query)
    .sort({ serviceType: 1, jurisdiction: 1, code: 1 })
    .populate('requiredCertificationTypeIds', 'name isNdisWorkerScreening isPoliceCheck isWwcc')
    .lean();
}

async function findApplicable({ serviceType, jurisdiction } = {}) {
  if (!serviceType && !jurisdiction) return [];
  const query = { active: true };
  const or = [];
  if (serviceType) {
    or.push({ serviceType: String(serviceType).toLowerCase() });
    or.push({ serviceType: '*' });
  }
  if (jurisdiction) {
    const j = String(jurisdiction).toUpperCase();
    // Match exact + AU wildcard when AU-NSW style
    or.push({ jurisdiction: j });
    or.push({ jurisdiction: '*' });
    if (j.includes('-')) {
      or.push({ jurisdiction: j.split('-')[0] });
    }
  }
  if (or.length) query.$or = or;

  const rows = await ComplianceRequirement.find(query).lean();
  // Prefer exact service+jurisdiction matches first by filtering in memory
  return rows.filter((r) => {
    const svcOk =
      !serviceType ||
      r.serviceType === '*' ||
      r.serviceType === String(serviceType).toLowerCase();
    const jurOk =
      !jurisdiction ||
      r.jurisdiction === '*' ||
      r.jurisdiction === String(jurisdiction).toUpperCase() ||
      (String(jurisdiction).includes('-') &&
        r.jurisdiction === String(jurisdiction).toUpperCase().split('-')[0]);
    return svcOk && jurOk;
  });
}

async function createRequirement(actorId, body, req = null) {
  const doc = await ComplianceRequirement.create({
    ...body,
    code: String(body.code || '').toUpperCase(),
    serviceType: String(body.serviceType || '').toLowerCase(),
    jurisdiction: String(body.jurisdiction || '').toUpperCase(),
    createdBy: actorId,
    updatedBy: actorId,
  });
  await logPlatformEvent({
    domain: 'compliance',
    action: 'created',
    entityType: 'ComplianceRequirement',
    entityId: doc._id,
    actorId,
    description: `Created requirement ${doc.code}`,
    meta: { code: doc.code, serviceType: doc.serviceType, jurisdiction: doc.jurisdiction },
    req,
  });
  return doc;
}

async function updateRequirement(id, actorId, patch, req = null) {
  const $set = { updatedBy: actorId };
  const allowed = [
    'name',
    'serviceType',
    'jurisdiction',
    'requireNdisScreening',
    'requirePoliceCheck',
    'requireWwcc',
    'requiredCertificationTypeIds',
    'severity',
    'active',
    'notes',
    'code',
  ];
  for (const key of allowed) {
    if (patch[key] !== undefined) {
      if (key === 'code') $set.code = String(patch.code).toUpperCase();
      else if (key === 'serviceType') $set.serviceType = String(patch.serviceType).toLowerCase();
      else if (key === 'jurisdiction') $set.jurisdiction = String(patch.jurisdiction).toUpperCase();
      else $set[key] = patch[key];
    }
  }
  const doc = await ComplianceRequirement.findByIdAndUpdate(id, { $set }, { new: true });
  if (!doc) return null;
  await logPlatformEvent({
    domain: 'compliance',
    action: 'updated',
    entityType: 'ComplianceRequirement',
    entityId: doc._id,
    actorId,
    description: `Updated requirement ${doc.code}`,
    meta: { patch },
    req,
  });
  return doc;
}

module.exports = {
  listRequirements,
  findApplicable,
  createRequirement,
  updateRequirement,
};
