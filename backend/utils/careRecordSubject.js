/**
 * Resolve NDIS / care-record subject identity from a client user id.
 * clientId on timesheets/notes always refers to User (role=client).
 */

const mongoose = require('mongoose');
const User = require('../models/user-model');
const ClientProfile = require('../models/client-profile-model');
const AppError = require('./appError');

const displayNameFromUser = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();

/**
 * @param {string|import('mongoose').Types.ObjectId} clientUserId
 * @param {{ requireConsent?: boolean }} [options]
 */
async function resolveClientSubject(clientUserId, { requireConsent = false } = {}) {
  if (!clientUserId || !mongoose.Types.ObjectId.isValid(String(clientUserId))) {
    throw new AppError('Valid clientId is required', 400, undefined, true, 'VALIDATION_FAILED');
  }

  const user = await User.findById(clientUserId).select('firstName lastName email role');
  if (!user || user.role !== 'client') {
    throw new AppError('Client not found', 404, undefined, true, 'NOT_FOUND');
  }

  const profile = await ClientProfile.findOne({ user: user._id }).select('ndisNumber consents');

  if (requireConsent && profile && profile.consents?.dataSharing === false) {
    throw new AppError(
      'This client has not consented to care-record data sharing',
      403,
      undefined,
      true,
      'CONSENT_REQUIRED',
    );
  }

  const clientName = displayNameFromUser(user) || user.email;

  return {
    clientId: user._id,
    clientName,
    ndisNumber: profile?.ndisNumber ? String(profile.ndisNumber).trim() : undefined,
    profile,
    hasCareRecordConsent: profile ? profile.consents?.dataSharing !== false : true,
  };
}

module.exports = {
  resolveClientSubject,
  displayNameFromUser,
};
