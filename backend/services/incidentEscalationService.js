/**
 * Incident-category note SLA queue.
 * Timeframes are configurable via CareRecordPolicy.incidentSlaHours
 * (bootstrap aligned to organisational NDIS reporting practice — verify against
 * current NDIS Commission reportable incident guidance when changing defaults).
 */

const ProgressNote = require('../models/ProgressNote/progress-note-model');
const { getActivePolicy } = require('./careRecordPolicyService');
const CareRecordNotificationService = require('./careRecordNotificationService');
const { acquireLock, releaseLock } = require('./careRecordReminderService');

function severityOf(note) {
  const raw = note?.structuredData?.incident?.severity || note?.priority || 'medium';
  const key = String(raw).toLowerCase();
  if (['low', 'medium', 'high', 'critical'].includes(key)) return key;
  return 'medium';
}

async function ensureIncidentSla(note) {
  if (note.category !== 'incidents') return note;
  if (note.incidentSlaDueAt) return note;
  const policy = await getActivePolicy();
  const hours = policy.incidentSlaHours?.[severityOf(note)] ?? 48;
  const base = note.submittedAt || note.createdAt || new Date();
  note.incidentSlaDueAt = new Date(new Date(base).getTime() + hours * 3600_000);
  await note.save();
  return note;
}

async function runIncidentSlaSweep({ now = new Date() } = {}) {
  const holder = await acquireLock('incident_sla_sweep');
  if (!holder) return { skipped: true, reason: 'lock' };

  try {
    const due = await ProgressNote.find({
      category: 'incidents',
      status: { $in: ['submitted', 'reviewed'] },
      incidentSlaDueAt: { $lte: now },
      incidentSlaBreachedAt: null,
    })
      .limit(100);

    let breached = 0;
    for (const note of due) {
      note.incidentSlaBreachedAt = now;
      if (!note.incidentEscalatedAt) note.incidentEscalatedAt = now;
      await note.save();
      void CareRecordNotificationService.onIncidentSlaBreach?.(note);
      breached += 1;
    }
    return { breached };
  } finally {
    await releaseLock('incident_sla_sweep', holder);
  }
}

async function listIncidentQueue({ limit = 50 } = {}) {
  return ProgressNote.find({
    category: 'incidents',
    status: { $in: ['submitted', 'reviewed', 'draft'] },
  })
    .sort({ incidentSlaDueAt: 1, priority: -1, createdAt: -1 })
    .limit(limit)
    .populate('workerId', 'firstName lastName email')
    .lean();
}

module.exports = {
  ensureIncidentSla,
  runIncidentSlaSweep,
  listIncidentQueue,
  severityOf,
};
