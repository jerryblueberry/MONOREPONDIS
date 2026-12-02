/**
 * Central worker eligibility evaluation (v1-static).
 * Does not mutate profiles. Optional serviceType/jurisdiction reserved for Phase 4.
 */

const WorkerProfile = require('../models/worker-profile-model');
const CertificationType = require('../models/certification-type-model');
const User = require('../models/user-model');
const { buildMandatoryQuery } = require('./worker-profile/matchIndexService');

const POLICY_VERSION = 'v1-static';
const MS_DAY = 24 * 60 * 60 * 1000;

/** Derive policy label from platform settings version when available. */
async function resolvePolicyVersion() {
  try {
    const { getSettings } = require('./platformSettingsService');
    const settings = await getSettings();
    if (settings?.version != null) return `platform-v${settings.version}`;
  } catch {
    /* fall through */
  }
  return POLICY_VERSION;
}

function daysUntil(date) {
  if (!date) return null;
  const t = new Date(date).getTime();
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - Date.now()) / MS_DAY);
}

function certTypeId(cert) {
  const raw = cert?.certificationType;
  if (!raw) return null;
  if (typeof raw === 'object' && raw._id) return String(raw._id);
  return String(raw);
}

/**
 * @param {object} opts
 * @param {string} opts.workerProfileId
 * @param {boolean} [opts.requireNdisScreening]
 * @param {boolean} [opts.requireScreeningOrPolice] apply gate: verified NDIS or police
 * @param {string} [opts.serviceType] Phase 4 ComplianceRequirement
 * @param {string} [opts.jurisdiction] Phase 4 ComplianceRequirement
 */
async function evaluateWorkerEligibility(opts = {}) {
  const {
    workerProfileId,
    requireNdisScreening = false,
    requireScreeningOrPolice = false,
    serviceType,
    jurisdiction,
  } = opts;
  const blockers = [];
  const warnings = [];

  const profile = await WorkerProfile.findById(workerProfileId)
    .populate('certifications.certificationType')
    .populate('user', 'active accountLocked isVerified')
    .lean();

  const policyVersion = await resolvePolicyVersion();

  if (!profile) {
    return {
      eligible: false,
      blockers: [{ code: 'PROFILE_NOT_FOUND', requirement: 'profile', reason: 'Worker profile not found' }],
      warnings: [],
      dimensions: {},
      evaluatedAt: new Date(),
      policyVersion,
    };
  }

  const user = profile.user || (await User.findById(profile.user).select('active accountLocked isVerified').lean());

  const account = {
    status: !user
      ? 'unknown'
      : user.accountLocked
        ? 'locked'
        : user.active === false
          ? 'deactivated'
          : user.isVerified
            ? 'active'
            : 'unverified',
  };

  if (user?.accountLocked) {
    blockers.push({
      code: 'ACCOUNT_LOCKED',
      requirement: 'account',
      reason: 'Account is locked',
    });
  }
  if (user && user.active === false) {
    blockers.push({
      code: 'ACCOUNT_DEACTIVATED',
      requirement: 'account',
      reason: 'Account is deactivated',
    });
  }

  const completeness = profile.profileCompleteness?.percentage ?? 0;
  const onboarding = {
    status: profile.onboardingComplete
      ? 'complete'
      : completeness >= 80
        ? 'nearly_complete'
        : 'incomplete',
    percentage: completeness,
    onboardingComplete: Boolean(profile.onboardingComplete),
  };
  if (!profile.onboardingComplete || completeness < 80) {
    warnings.push({
      code: 'ONBOARDING_INCOMPLETE',
      requirement: 'onboarding',
      reason: `Profile completeness ${completeness}% (onboardingComplete=${Boolean(profile.onboardingComplete)})`,
    });
  }

  const mandatoryTypes = await CertificationType.find(buildMandatoryQuery(profile.residencyStatus))
    .select('_id name isMandatory isNdisWorkerScreening isPoliceCheck isWwcc hasExpiryDate')
    .lean();
  const mandatoryIds = new Set(mandatoryTypes.map((t) => String(t._id)));
  const ndisTypeIds = new Set(
    mandatoryTypes.filter((t) => t.isNdisWorkerScreening).map((t) => String(t._id)),
  );
  const policeTypeIds = new Set(
    mandatoryTypes.filter((t) => t.isPoliceCheck).map((t) => String(t._id)),
  );
  // Also load any NDIS / police types even if not in mandatory query
  const [ndisTypes, policeTypes] = await Promise.all([
    CertificationType.find({ isNdisWorkerScreening: true }).select('_id').lean(),
    CertificationType.find({ isPoliceCheck: true }).select('_id').lean(),
  ]);
  ndisTypes.forEach((t) => ndisTypeIds.add(String(t._id)));
  policeTypes.forEach((t) => policeTypeIds.add(String(t._id)));

  const certs = Array.isArray(profile.certifications) ? profile.certifications : [];
  let pendingCount = 0;
  let expiredMandatory = 0;
  let expiringSoon = 0;
  let hasVerifiedNdis = false;
  let hasVerifiedPolice = false;

  for (const cert of certs) {
    const typeId = certTypeId(cert);
    const typeDoc =
      cert.certificationType && typeof cert.certificationType === 'object'
        ? cert.certificationType
        : null;
    const isMandatory = typeId && mandatoryIds.has(typeId);
    const isNdis = (typeId && ndisTypeIds.has(typeId)) || typeDoc?.isNdisWorkerScreening;
    const isPolice = (typeId && policeTypeIds.has(typeId)) || typeDoc?.isPoliceCheck;
    const status = cert.verificationStatus || 'Pending';
    const until = daysUntil(cert.expiryDate);

    if (status === 'Pending') pendingCount += 1;
    if (status === 'Expiring Soon' || (until != null && until >= 0 && until <= 30 && status === 'Verified')) {
      expiringSoon += 1;
      warnings.push({
        code: 'CREDENTIAL_EXPIRING',
        requirement: typeDoc?.name || typeId || 'credential',
        reason: until != null ? `Expires in ${until} day(s)` : 'Marked expiring soon',
      });
    }
    if (isMandatory && (status === 'Expired' || (until != null && until < 0))) {
      expiredMandatory += 1;
      blockers.push({
        code: 'MANDATORY_EXPIRED',
        requirement: typeDoc?.name || typeId || 'mandatory credential',
        reason: 'Mandatory credential expired',
      });
    }
    if (isMandatory && status === 'Rejected') {
      blockers.push({
        code: 'MANDATORY_REJECTED',
        requirement: typeDoc?.name || typeId || 'mandatory credential',
        reason: cert.rejectionReason || 'Mandatory credential rejected',
      });
    }
    if (isNdis && status === 'Verified' && (until == null || until >= 0)) {
      hasVerifiedNdis = true;
    }
    if (isPolice && status === 'Verified' && (until == null || until >= 0)) {
      hasVerifiedPolice = true;
    }
  }

  const mi = profile.matchIndex || {};
  // Fall back to matchIndex presence only as a soft signal when cert docs lag
  if (!hasVerifiedNdis && mi.hasNdisScreening) {
    const expiryOk = !mi.screeningExpiry || new Date(mi.screeningExpiry) >= new Date();
    if (expiryOk) {
      warnings.push({
        code: 'NDIS_INDEX_ONLY',
        requirement: 'NDIS Worker Screening',
        reason: 'matchIndex reports NDIS screening; credential verification pending confirmation',
      });
    }
  }
  if (!hasVerifiedPolice && mi.hasPoliceCheck) {
    warnings.push({
      code: 'POLICE_INDEX_ONLY',
      requirement: 'Police check',
      reason: 'matchIndex reports police check; credential verification pending confirmation',
    });
  }

  if (requireNdisScreening && !hasVerifiedNdis) {
    if (mi.hasNdisScreening && !hasVerifiedNdis) {
      warnings.push({
        code: 'NDIS_UNVERIFIED_IN_INDEX',
        requirement: 'NDIS Worker Screening',
        reason: 'matchIndex reports screening present but no verified non-expired NDIS credential',
      });
    }
    blockers.push({
      code: 'NDIS_SCREENING_REQUIRED',
      requirement: 'NDIS Worker Screening',
      reason: 'Verified NDIS Worker Screening is required',
    });
  }

  if (requireScreeningOrPolice && !hasVerifiedNdis && !hasVerifiedPolice) {
    // Allow matchIndex soft pass only when expiry is current (legacy dual-run exit)
    const indexNdisOk =
      mi.hasNdisScreening &&
      (!mi.screeningExpiry || new Date(mi.screeningExpiry) >= new Date());
    const indexPoliceOk = Boolean(mi.hasPoliceCheck);
    if (!indexNdisOk && !indexPoliceOk) {
      blockers.push({
        code: 'SCREENING_OR_POLICE_REQUIRED',
        requirement: 'background screening',
        reason: 'Valid NDIS worker screening or police check is required',
      });
    } else if (!hasVerifiedNdis && !hasVerifiedPolice) {
      warnings.push({
        code: 'SCREENING_INDEX_FALLBACK',
        requirement: 'background screening',
        reason: 'Using matchIndex screening signals; verified credentials preferred',
      });
    }
  }

  if (mi.screeningExpiry && new Date(mi.screeningExpiry) < new Date()) {
    const expiredPayload = {
      code: 'SCREENING_EXPIRED',
      requirement: 'NDIS Worker Screening',
      reason: 'NDIS worker screening has expired',
    };
    if (requireNdisScreening || (requireScreeningOrPolice && !hasVerifiedPolice && !mi.hasPoliceCheck)) {
      blockers.push(expiredPayload);
    } else {
      warnings.push(expiredPayload);
    }
  }

  const overall = profile.verificationStatus?.overall || 'Unverified';
  if (overall !== 'Fully Verified') {
    warnings.push({
      code: 'NOT_FULLY_VERIFIED',
      requirement: 'verification',
      reason: `Overall verification is ${overall}`,
    });
  }

  const manual = {
    identityVerified: Boolean(profile.verificationStatus?.identityVerified),
    backgroundCheckPassed: Boolean(profile.verificationStatus?.backgroundCheckPassed),
    skillsVerified: Boolean(profile.verificationStatus?.skillsVerified),
  };

  const slotCount = profile.matchIndex?.slotCount ?? profile.availability?.customTimeSlots?.length ?? 0;
  const availability = {
    status: slotCount > 0 ? 'has_slots' : 'no_slots',
    slotCount,
  };
  if (slotCount === 0) {
    warnings.push({
      code: 'NO_AVAILABILITY',
      requirement: 'availability',
      reason: 'No availability slots recorded',
    });
  }

  // Phase 4 — service/jurisdiction ComplianceRequirement
  let appliedRequirements = [];
  if (serviceType || jurisdiction) {
    try {
      const { findApplicable } = require('./complianceRequirementService');
      appliedRequirements = await findApplicable({ serviceType, jurisdiction });
      for (const req of appliedRequirements) {
        const push = (payload) => {
          if (req.severity === 'warning') warnings.push(payload);
          else blockers.push(payload);
        };
        if (req.requireNdisScreening && !hasVerifiedNdis) {
          push({
            code: 'REQ_NDIS_SCREENING',
            requirement: req.code || 'NDIS Worker Screening',
            reason: `${req.name}: verified NDIS screening required for ${req.serviceType}/${req.jurisdiction}`,
          });
        }
        if (req.requirePoliceCheck && !hasVerifiedPolice && !mi.hasPoliceCheck) {
          push({
            code: 'REQ_POLICE_CHECK',
            requirement: req.code || 'Police check',
            reason: `${req.name}: police check required for ${req.serviceType}/${req.jurisdiction}`,
          });
        }
        if (req.requireWwcc && !mi.hasWwcc) {
          const hasWwccCert = certs.some((c) => {
            const typeDoc =
              c.certificationType && typeof c.certificationType === 'object'
                ? c.certificationType
                : null;
            return (
              typeDoc?.isWwcc &&
              c.verificationStatus === 'Verified' &&
              (!c.expiryDate || daysUntil(c.expiryDate) >= 0)
            );
          });
          if (!hasWwccCert) {
            push({
              code: 'REQ_WWCC',
              requirement: req.code || 'WWCC',
              reason: `${req.name}: WWCC required for ${req.serviceType}/${req.jurisdiction}`,
            });
          }
        }
        const neededTypeIds = (req.requiredCertificationTypeIds || []).map(String);
        for (const neededId of neededTypeIds) {
          const ok = certs.some((c) => {
            const tid = certTypeId(c);
            return (
              tid === neededId &&
              c.verificationStatus === 'Verified' &&
              (!c.expiryDate || daysUntil(c.expiryDate) >= 0)
            );
          });
          if (!ok) {
            push({
              code: 'REQ_CERT_TYPE',
              requirement: neededId,
              reason: `${req.name}: required certification type missing or unverified`,
            });
          }
        }
      }
    } catch (err) {
      warnings.push({
        code: 'REQUIREMENT_LOOKUP_FAILED',
        requirement: 'ComplianceRequirement',
        reason: err.message || 'Could not load service requirements',
      });
    }
  }

  const eligible = blockers.length === 0;
  const matching = {
    status: eligible ? (overall === 'Fully Verified' ? 'eligible' : 'restricted') : 'ineligible',
  };

  return {
    eligible,
    blockers,
    warnings,
    dimensions: {
      account,
      onboarding,
      compliance: {
        overall,
        pendingCount,
        expiredMandatory,
        expiringSoon,
        hasVerifiedNdis,
        hasVerifiedPolice,
        manual,
        appliedRequirementCodes: appliedRequirements.map((r) => r.code),
      },
      availability,
      matching,
    },
    evaluatedAt: new Date(),
    policyVersion,
    workerProfileId: String(profile._id),
    userId: profile.user?._id ? String(profile.user._id) : String(profile.user),
    serviceType: serviceType || null,
    jurisdiction: jurisdiction || null,
  };
}

/**
 * Persist a compact eligibilitySummary cache on the worker profile (Phase 2).
 * Fire-and-forget safe — callers may ignore the return.
 */
async function cacheEligibilitySummary(workerProfileId, decision) {
  if (!workerProfileId || !decision) return null;
  const summary = {
    eligible: Boolean(decision.eligible),
    blockerCodes: (decision.blockers || []).map((b) => b.code),
    warningCodes: (decision.warnings || []).map((w) => w.code),
    dimensions: decision.dimensions || {},
    evaluatedAt: decision.evaluatedAt || new Date(),
    policyVersion: decision.policyVersion || POLICY_VERSION,
  };
  await WorkerProfile.updateOne(
    { _id: workerProfileId },
    { $set: { eligibilitySummary: summary } },
  );
  return summary;
}

/**
 * Re-evaluate + cache eligibility for touched workers (e.g. after cert cron).
 * Bounded concurrency via mapPool.
 */
async function refreshEligibilitySummaries(workerProfileIds = [], { concurrency = 4 } = {}) {
  const ids = [...new Set((workerProfileIds || []).filter(Boolean).map((id) => String(id)))];
  if (!ids.length) return { refreshed: 0, errors: 0 };
  const { mapPool } = require('../utils/mapPool');
  let refreshed = 0;
  let errors = 0;
  await mapPool(ids, concurrency, async (id) => {
    try {
      const decision = await evaluateWorkerEligibility({ workerProfileId: id });
      await cacheEligibilitySummary(id, decision);
      refreshed += 1;
    } catch {
      errors += 1;
    }
  });
  return { refreshed, errors, total: ids.length };
}

module.exports = {
  evaluateWorkerEligibility,
  cacheEligibilitySummary,
  refreshEligibilitySummaries,
  resolvePolicyVersion,
  POLICY_VERSION,
};
