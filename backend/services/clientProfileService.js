const AppError = require('../utils/appError');
const ClientProfile = require('../models/client-profile-model');

function ensureClientRole(user) {
	if (!user || user.role !== 'client') throw new AppError('Only client users can perform this action', 403);
}

function pickStepFields(step, body) {
	if (step === 1) {
		const { accountType, organizationName, abn, ndisNumber, address, emergencyContact } = body;
		return {
			accountType,
			organizationName,
			abn,
			ndisNumber,
			address,
			emergencyContact,
		};
	}
	if (step === 2) return { preferences: body.preferences };
	return {};
}

async function getProfile(userId) {
	// Explicitly include status and other important fields
	// Also include isDeleted to check if profile was soft-deleted
	return ClientProfile.findOne({ user: userId })
		.select('+isDeleted')
		.lean({ getters: true, virtuals: true });
}

async function upsertStep(user, step, body) {
	ensureClientRole(user);
	const stepFields = pickStepFields(step, body);

	// PRODUCTION-READY: Remove preferences for organizations
	// Check if this is step 2 (preferences) and if account type is organization
	if (step === 2 && stepFields.preferences) {
		// Check existing profile account type
		const existingProfile = await ClientProfile.findOne({ user: user._id }).select('accountType');
		if (existingProfile && existingProfile.accountType === 'organization') {
			// Remove preferences from stepFields for organizations
			delete stepFields.preferences;
		}
	}

	// Upsert with validators and minimal projection return
	const query = { user: user._id };
	const update = {
		$setOnInsert: { user: user._id, progressStep: 1 },
		$set: { ...stepFields },
	};
	const options = {
		new: true,
		upsert: step === 1, // only allow insert during step 1
		runValidators: true,
		setDefaultsOnInsert: true,
		projection: { // reduce payload size
			user: 1,
			accountType: 1,
			organizationName: 1,
			abn: 1,
			ndisNumber: 1,
			address: 1,
			emergencyContact: 1,
			preferences: 1,
			status: 1,
			activationDate: 1,
			progressStep: 1,
			profileCompleteness: 1,
			rejectionReason: 1, // Include rejection reason for display
			verifiedAt: 1,
			verifiedBy: 1,
			updatedAt: 1,
		},
	};

	let profile = await ClientProfile.findOneAndUpdate(query, update, options);
	if (!profile) {
		// If not created and step > 1, require existing profile
		profile = await ClientProfile.findOne(query);
		if (!profile) throw new AppError('Profile not initialized. Complete step 1 first.', 400);
		Object.keys(stepFields).forEach((k) => {
			if (stepFields[k] !== undefined) profile.set(k, stepFields[k]);
		});
	}

    // ONE-STEP ONBOARDING: progressStep max is 1 (only basic info required)
    // Preferences are optional and don't affect progressStep
    // Keep progressStep at 1 (basic info is the only required step)
    profile.progressStep = 1; // Always 1 for minimal onboarding
    
    // Save profile (triggers pre-save hook which calculates completeness and auto-submits)
    // Pre-save hook will also clear preferences for organizations
    let saved = await profile.save();
    
    return saved;
}

module.exports = { getProfile, upsertStep };
