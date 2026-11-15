/**
 * Build denormalized WorkerMatchIndex + matchability from onboarding fields.
 * Used by pre-save on WorkerProfile and by matching scorers.
 */

const mongoose = require('mongoose');

const DAY_ORDER = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

function calculateYearsFromWorkHistory(workHistory = []) {
  if (!Array.isArray(workHistory) || workHistory.length === 0) return 0;
  let totalMs = 0;
  const now = Date.now();
  for (const job of workHistory) {
    if (!job?.startDate) continue;
    const start = new Date(job.startDate).getTime();
    const end = job.current || !job.endDate ? now : new Date(job.endDate).getTime();
    if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
      totalMs += end - start;
    }
  }
  return Math.round((totalMs / (365.25 * 24 * 60 * 60 * 1000)) * 10) / 10;
}

function timeToMinutes(t) {
  if (!t || typeof t !== 'string') return null;
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) {
    const parts = t.split(':');
    if (parts.length >= 2) {
      const h = parseInt(parts[0], 10);
      const min = parseInt(parts[1], 10);
      if (Number.isFinite(h) && Number.isFinite(min)) return h * 60 + min;
    }
    return null;
  }
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const ap = (m[3] || '').toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return h * 60 + min;
}

/** Returns true if any two slots on the same day overlap. */
function hasOverlappingSlots(slots = []) {
  const byDay = {};
  for (const slot of slots) {
    if (!slot?.dayOfWeek || !slot.startTime || !slot.endTime) continue;
    const start = timeToMinutes(slot.startTime);
    const end = timeToMinutes(slot.endTime);
    if (start == null || end == null || end <= start) continue;
    if (!byDay[slot.dayOfWeek]) byDay[slot.dayOfWeek] = [];
    byDay[slot.dayOfWeek].push({ start, end });
  }
  for (const day of Object.keys(byDay)) {
    const list = byDay[day].sort((a, b) => a.start - b.start);
    for (let i = 1; i < list.length; i += 1) {
      if (list[i].start < list[i - 1].end) return true;
    }
  }
  return false;
}

function buildMandatoryQuery(residencyStatus) {
  const isPermanentResident =
    residencyStatus === 'Citizen' ||
    residencyStatus === 'NZCitizen' ||
    residencyStatus === 'PermanentResident';
  const isTemporaryResident = [
    'StudentVisa',
    'TemporaryGraduateVisa',
    'TSS',
    'BridgingVisa',
    'OtherTemporaryVisa',
    'WorkingHoliday',
    'TemporaryVisa',
  ].includes(residencyStatus);
  const isOther = residencyStatus === 'Other';

  let mandatoryQuery = { isMandatory: true };
  if (isPermanentResident) {
    mandatoryQuery = { $or: [{ isMandatory: true }, { isResidencyProof: true }] };
  } else if (isTemporaryResident) {
    mandatoryQuery = {
      $or: [{ isMandatory: true }, { isRequiredForTemporaryResidents: true }],
    };
  } else if (isOther) {
    mandatoryQuery = {
      $or: [{ isMandatory: true }, { isRequiredForOtherResidencyStatus: true }],
    };
  }
  return mandatoryQuery;
}

async function hasMandatoryCertifications(profile) {
  if (!profile?.certifications?.length) return false;
  if (!profile.residencyStatus) return false;

  const CertificationType = mongoose.model('CertificationType');
  const mandatoryTypes = await CertificationType.find(
    buildMandatoryQuery(profile.residencyStatus)
  )
    .select('_id name isNdisWorkerScreening isPoliceCheck isWwcc')
    .lean();

  if (!mandatoryTypes.length) {
    // No types configured as mandatory — require at least one cert as fallback.
    return profile.certifications.length > 0;
  }

  const owned = new Set(
    profile.certifications.map((c) => String(c.certificationType?._id || c.certificationType))
  );
  return mandatoryTypes.every((t) => owned.has(String(t._id)));
}

async function extractScreeningFlags(profile) {
  const flags = {
    hasNdisScreening: false,
    hasPoliceCheck: false,
    hasWwcc: false,
    screeningExpiry: null,
    policeCheckExpiry: null,
    wwccExpiry: null,
  };

  if (!profile?.certifications?.length) return flags;

  const CertificationType = mongoose.model('CertificationType');
  const typeIds = profile.certifications
    .map((c) => c.certificationType?._id || c.certificationType)
    .filter(Boolean);

  const types = await CertificationType.find({ _id: { $in: typeIds } })
    .select('name category isNdisWorkerScreening isPoliceCheck isWwcc')
    .lean();
  const typeMap = new Map(types.map((t) => [String(t._id), t]));

  for (const cert of profile.certifications) {
    const tid = String(cert.certificationType?._id || cert.certificationType);
    const t = typeMap.get(tid);
    if (!t) continue;
    const name = (t.name || '').toLowerCase();
    const isNdis =
      t.isNdisWorkerScreening ||
      name.includes('ndis') ||
      name.includes('worker screening');
    const isPolice =
      t.isPoliceCheck ||
      name.includes('police') ||
      (t.category === 'Background Check' && name.includes('police'));
    const isWwcc =
      t.isWwcc ||
      name.includes('wwcc') ||
      name.includes('working with children');

    if (isNdis) {
      flags.hasNdisScreening = true;
      if (cert.expiryDate) flags.screeningExpiry = cert.expiryDate;
    }
    if (isPolice) {
      flags.hasPoliceCheck = true;
      if (cert.expiryDate) flags.policeCheckExpiry = cert.expiryDate;
    }
    if (isWwcc) {
      flags.hasWwcc = true;
      if (cert.expiryDate) flags.wwccExpiry = cert.expiryDate;
    }
  }

  return flags;
}

function computeMatchabilityScore(index, profile) {
  let score = 0;
  const checks = [
    [index.skillTags?.length > 0, 15],
    [index.languages?.length > 0, 10],
    [index.expectedHourlyRate >= 20, 10],
    [index.suburb, 10],
    [index.slotCount > 0, 15],
    [index.kmWillingToTravel >= 1, 5],
    [index.hasNdisScreening || index.hasPoliceCheck, 15],
    [index.yearsExperience > 0, 10],
    [index.referencesSubmittedCount >= 2, 5],
    [profile?.profileCompleteness?.percentage >= 100, 5],
  ];
  for (const [ok, pts] of checks) {
    if (ok) score += pts;
  }
  return Math.min(100, score);
}

/**
 * Build matchIndex object for a worker profile (async — loads cert types).
 */
async function buildMatchIndex(profile) {
  const slots = profile.availability?.customTimeSlots || [];
  const availableDays = [
    ...new Set(slots.map((s) => s.dayOfWeek).filter(Boolean)),
  ].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));

  const screening = await extractScreeningFlags(profile);
  const refs = profile.references || [];
  const verifiedCount = refs.filter(
    (r) => r.verified === true || r.status === 'verified'
  ).length;

  const index = {
    skillTags: Array.isArray(profile.skillTags) ? [...profile.skillTags] : [],
    languages: (profile.languages || []).map((l) => ({
      language: l.language,
      proficiency: l.proficiency,
    })),
    rateMin: 20,
    rateMax: 100,
    expectedHourlyRate: profile.expectedHourlyRate ?? null,
    suburb: profile.availability?.suburb || '',
    kmWillingToTravel: profile.availability?.kmWillingToTravel ?? null,
    availableDays,
    slotCount: slots.length,
    yearsExperience: calculateYearsFromWorkHistory(profile.workHistory),
    ...screening,
    canLiftPatients: profile.healthInformation?.canLiftPatients ?? null,
    covidVaccinated: profile.healthInformation?.covidVaccinated ?? null,
    fluVaccinated: profile.healthInformation?.fluVaccinated ?? null,
    referencesVerifiedCount: verifiedCount,
    referencesSubmittedCount: refs.length,
    matchabilityScore: 0,
    updatedAt: new Date(),
  };

  index.matchabilityScore = computeMatchabilityScore(index, profile);
  return index;
}

/**
 * Normalize FE health payload (clearanceNotes → healthClearanceNotes).
 */
function normalizeHealthInformation(healthData = {}) {
  const out = { ...healthData };
  if (out.clearanceNotes !== undefined && out.healthClearanceNotes === undefined) {
    out.healthClearanceNotes = out.clearanceNotes;
  }
  delete out.clearanceNotes;
  delete out.hasMobilityIssues;
  delete out.hasMentalHealthConcerns;
  delete out.mentalHealthImpactOnWork;
  return out;
}

module.exports = {
  buildMatchIndex,
  hasMandatoryCertifications,
  buildMandatoryQuery,
  hasOverlappingSlots,
  calculateYearsFromWorkHistory,
  normalizeHealthInformation,
  timeToMinutes,
};
