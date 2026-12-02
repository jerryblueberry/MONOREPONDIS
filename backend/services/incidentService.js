const Incident = require('../models/Platform/incident-model');
const { logPlatformEvent } = require('./platformAuditService');
const AppError = require('../utils/appError');

async function listIncidents({ status, severity, page = 1, limit = 25 } = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const skip = (pageNum - 1) * limitNum;
  const query = {};
  if (status) query.status = status;
  if (severity) query.severity = severity;

  const [total, items] = await Promise.all([
    Incident.countDocuments(query),
    Incident.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('reportedBy', 'firstName lastName email')
      .populate('assignedTo', 'firstName lastName email')
      .lean(),
  ]);

  return {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: total > 0 ? Math.ceil(total / limitNum) : 0,
    },
  };
}

async function getIncident(id) {
  return Incident.findById(id)
    .populate('reportedBy', 'firstName lastName email')
    .populate('assignedTo', 'firstName lastName email')
    .populate('relatedClientProfile', 'organizationName accountType status')
    .populate('relatedWorkerProfile', 'firstName lastName')
    .lean();
}

async function createIncident(actorId, body, req = null) {
  if (!body.nonStatutoryAck) {
    throw new AppError(
      'Acknowledge that this register is not a statutory NDIS Commission report before creating an incident',
      400,
    );
  }
  const doc = await Incident.create({
    title: body.title,
    description: body.description,
    severity: body.severity || 'medium',
    category: body.category || 'other',
    relatedClientProfile: body.relatedClientProfile || undefined,
    relatedWorkerProfile: body.relatedWorkerProfile || undefined,
    relatedJob: body.relatedJob || undefined,
    relatedProgressNote: body.relatedProgressNote || undefined,
    assignedTo: body.assignedTo || undefined,
    legalHold: Boolean(body.legalHold),
    nonStatutoryAck: true,
    reportedBy: actorId,
    statusHistory: [{ from: null, to: 'open', by: actorId, note: 'Created' }],
  });

  await logPlatformEvent({
    domain: 'incident',
    action: 'created',
    entityType: 'Incident',
    entityId: doc._id,
    actorId,
    description: `Incident opened: ${doc.title}`,
    meta: { severity: doc.severity, status: doc.status },
    req,
  });
  return doc;
}

async function updateIncidentStatus(id, actorId, { status, resolutionNotes, assignedTo, legalHold }, req = null) {
  const allowed = ['open', 'investigating', 'resolved', 'closed'];
  if (!allowed.includes(status)) {
    throw new AppError(`status must be one of: ${allowed.join(', ')}`, 400);
  }
  const incident = await Incident.findById(id);
  if (!incident) throw new AppError('Incident not found', 404);

  const from = incident.status;
  incident.status = status;
  incident.statusHistory.push({
    from,
    to: status,
    by: actorId,
    note: resolutionNotes || undefined,
  });
  if (resolutionNotes !== undefined) incident.resolutionNotes = resolutionNotes;
  if (assignedTo !== undefined) incident.assignedTo = assignedTo || null;
  if (legalHold !== undefined) incident.legalHold = Boolean(legalHold);
  if (status === 'resolved' && !incident.resolvedAt) incident.resolvedAt = new Date();
  if (status === 'closed' && !incident.closedAt) incident.closedAt = new Date();

  await incident.save();

  await logPlatformEvent({
    domain: 'incident',
    action: 'status_changed',
    entityType: 'Incident',
    entityId: incident._id,
    actorId,
    description: `Incident ${from} → ${status}`,
    meta: { from, to: status },
    req,
  });

  return incident;
}

module.exports = {
  listIncidents,
  getIncident,
  createIncident,
  updateIncidentStatus,
};
