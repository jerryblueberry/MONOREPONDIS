/**
 * Computed client readiness — independent of ClientProfile.status / User account flags.
 */

const ClientProfile = require('../models/client-profile-model');

function hasValue(v) {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  return true;
}

async function resolvePolicyVersion() {
  try {
    const { resolvePolicyVersion: resolveWorkerPolicy } = require('./workerComplianceEvaluationService');
    return await resolveWorkerPolicy();
  } catch {
    return 'v1-static';
  }
}

/**
 * @param {object} profile - ClientProfile lean or doc
 * @param {string} [policyVersion]
 * @returns {object} readiness
 */
function computeClientReadiness(profile, policyVersion = 'v1-static') {
  if (!profile) {
    return {
      readyForMatching: false,
      blockers: [{ code: 'NO_PROFILE', reason: 'Client profile missing' }],
      warnings: [],
      flags: {},
      evaluatedAt: new Date(),
      policyVersion,
    };
  }

  const blockers = [];
  const warnings = [];
  const accountType = profile.accountType || 'individual';
  const status = String(profile.status || '').toLowerCase();
  const completeness = profile.profileCompleteness?.percentage ?? 0;
  const prefs = profile.preferences || {};
  const consents = profile.consents || {};
  const docs = Array.isArray(profile.documents) ? profile.documents : [];

  const profileComplete = completeness >= 70 || (
    hasValue(profile.ndisNumber) ||
    hasValue(profile.address?.suburb) ||
    hasValue(profile.organizationName)
  );
  if (!profileComplete) {
    blockers.push({ code: 'PROFILE_INCOMPLETE', reason: 'Core profile details are incomplete' });
  } else if (completeness < 90) {
    warnings.push({ code: 'PROFILE_PARTIAL', reason: `Profile completeness ${completeness}%` });
  }

  const consentsCurrent = Boolean(consents.dataSharing) && hasValue(consents.consentVersion);
  if (!consentsCurrent) {
    blockers.push({
      code: 'CONSENT_PENDING',
      reason: 'Data-sharing consent (current version) is required',
    });
  }

  const categories = prefs.supportCategories || [];
  const supportRequirementsPresent =
    accountType === 'organization' ? true : categories.length > 0;
  if (!supportRequirementsPresent) {
    blockers.push({
      code: 'SUPPORT_REQUIREMENTS_MISSING',
      reason: 'Add at least one support category before matching',
    });
  }

  const preferencesSufficient =
    accountType === 'organization'
      ? true
      : categories.length > 0 || (prefs.preferredRegions || []).length > 0;
  if (accountType !== 'organization' && !preferencesSufficient) {
    warnings.push({
      code: 'PREFERENCES_THIN',
      reason: 'Preferences are light — matching quality may be lower',
    });
  }

  const unverifiedDocs = docs.filter((d) => d && d.verified === false);
  const documentsOk = unverifiedDocs.length === 0;
  if (!documentsOk) {
    warnings.push({
      code: 'DOCUMENTS_UNVERIFIED',
      reason: `${unverifiedDocs.length} document(s) awaiting verification`,
    });
  }

  const adminApproved = status === 'verified' || status === 'active';
  if (!adminApproved) {
    blockers.push({
      code: 'NOT_ADMIN_APPROVED',
      reason: `Profile status is "${profile.status || 'unknown'}" — needs verified/active`,
    });
  }

  if (profile.flags?.onHold) {
    blockers.push({ code: 'ON_HOLD', reason: 'Client is marked on hold' });
  }
  if (profile.flags?.manualReviewRequired) {
    warnings.push({ code: 'MANUAL_REVIEW', reason: 'Manual review flag is set' });
  }

  const readyForMatching = blockers.length === 0;

  return {
    readyForMatching,
    blockers,
    warnings,
    flags: {
      profileComplete,
      consentsCurrent,
      supportRequirementsPresent,
      preferencesSufficient,
      documentsOk,
      adminApproved,
      accountType,
      status: profile.status,
      completeness,
    },
    evaluatedAt: new Date(),
    policyVersion,
  };
}

async function cacheClientReadiness(clientProfileId, readiness) {
  if (!clientProfileId || !readiness) return null;
  const summary = {
    readyForMatching: Boolean(readiness.readyForMatching),
    blockerCodes: (readiness.blockers || []).map((b) => b.code),
    warningCodes: (readiness.warnings || []).map((w) => w.code),
    evaluatedAt: readiness.evaluatedAt || new Date(),
    policyVersion: readiness.policyVersion || 'v1-static',
  };
  await ClientProfile.updateOne(
    { _id: clientProfileId },
    { $set: { readinessSummary: summary } },
  );
  return summary;
}

/** Compute + persist readiness (async policy version). */
async function evaluateAndCacheClientReadiness(profile) {
  const policyVersion = await resolvePolicyVersion();
  const readiness = computeClientReadiness(profile, policyVersion);
  if (profile?._id) {
    cacheClientReadiness(profile._id, readiness).catch(() => {});
  }
  return readiness;
}

module.exports = {
  computeClientReadiness,
  cacheClientReadiness,
  evaluateAndCacheClientReadiness,
};
