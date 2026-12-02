const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const WorkerProfile = require('../models/worker-profile-model');
const DocumentTracking = require('../models/documets-tracking-model');
const AppError = require('../utils/appError');
const { authLogger, logger } = require('../config/logger');
const { json } = require('express');
const User = require('../models/user-model');
const cloudinary = require('../utils/cloudinary');
const {promisify}  = require('util')
const { deleteResource, extractCloudinaryPublicId, getResourceTypeFromUrl } = require('../utils/cloudinary');
const NotificationService = require('../services/notificationService');
const {
  getAdminWorkersCache,
  setAdminWorkersCache,
  invalidateAdminWorkersCache,
} = require('../utils/adminWorkersCache');
const {
  getAdminCloudinaryDocsCache,
  setAdminCloudinaryDocsCache,
  invalidateAdminCloudinaryDocsCache,
} = require('../utils/adminCloudinaryDocsCache');
const ProgressNote = require('../models/ProgressNote/progress-note-model');

const escapeRegex = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const WORKERS_SORT = {
  '-lastActiveDate': { lastActiveDate: -1 },
  lastActiveDate: { lastActiveDate: 1 },
  '-expectedHourlyRate': { expectedHourlyRate: -1 },
  expectedHourlyRate: { expectedHourlyRate: 1 },
  firstName: { 'user.firstName': 1, 'user.lastName': 1 },
  '-firstName': { 'user.firstName': -1, 'user.lastName': -1 },
  'verificationStatus.overall': { 'verificationStatus.overall': 1 },
  '-verificationStatus.overall': { 'verificationStatus.overall': -1 },
};

/**
 * Calculate overall verification status based on certificate statuses
 * If any certificate is not 'Verified' (Pending, Rejected, Expiring Soon, Expired), 
 * the profile should be unverified
 * @param {Object} worker - Worker profile document
 * @returns {string} Overall verification status: 'Unverified', 'Partially Verified', or 'Fully Verified'
 */
const calculateOverallVerificationStatus = (worker) => {
    // Check identity, background check, and skills verification
    const identityVerified = worker.verificationStatus?.identityVerified || false;
    const backgroundCheckPassed = worker.verificationStatus?.backgroundCheckPassed || false;
    const skillsVerified = worker.verificationStatus?.skillsVerified || false;

    // Check if any active (non-superseded) certification is not 'Verified'
    const certifications = (worker.certifications || []).filter(
      (cert) => !cert.supersededAt && !cert.supersededBy,
    );
    const otherCertifications = (worker.otherCertifications || []).filter(
      (cert) => !cert.supersededAt && !cert.supersededBy,
    );
    
    // Check if any certification has non-verified status
    const hasNonVerifiedCert = certifications.some(cert => 
        cert.verificationStatus !== 'Verified'
    );
    
    const hasNonVerifiedOtherCert = otherCertifications.some(cert => 
        cert.verificationStatus !== 'Verified'
    );

    // If any certificate is not verified, profile should be unverified
    if (hasNonVerifiedCert || hasNonVerifiedOtherCert) {
        return 'Unverified';
    }

    // If all certificates are verified, check other verification criteria
    if (identityVerified && backgroundCheckPassed && skillsVerified) {
        return 'Fully Verified';
    } else if (identityVerified && skillsVerified) {
        return 'Partially Verified';
    } else {
        return 'Unverified';
    }
};

// Export helper function for use in other modules
exports.calculateOverallVerificationStatus = calculateOverallVerificationStatus;

// Get All Workers with Advanced Filtering
// Single aggregation ($facet) + short cache — avoids find+count+populate RTTs and 304 rebuild cost.
exports.getAllWorkers = asyncHandler(async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const skip = (page - 1) * limit;
        const sortKey = typeof req.query.sort === 'string' ? req.query.sort : '-lastActiveDate';
        const sortStage = WORKERS_SORT[sortKey] || WORKERS_SORT['-lastActiveDate'];

        const verificationStatus = req.query.verificationStatus || '';
        const residencyStatus = req.query.residencyStatus || '';
        const availability = req.query.availability || '';
        const skillsParam = req.query.skills || req.query.skillTags || '';
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

        const cacheKey = JSON.stringify({
            page, limit, sortKey, verificationStatus, residencyStatus, availability, skillsParam, search,
        });
        const cached = getAdminWorkersCache(cacheKey);
        if (cached) {
            res.set('Cache-Control', 'private, max-age=15');
            res.set('X-Workers-Cache', 'HIT');
            return res.status(200).json(cached);
        }

        const match = {};
        if (verificationStatus) {
            match['verificationStatus.overall'] = verificationStatus;
        }
        if (residencyStatus) {
            match.residencyStatus = residencyStatus;
        }
        if (availability) {
            // Phase 3: filter via matchIndex.availableDays / customTimeSlots (legacy weeklySchedule retired)
            const availabilitySlots = String(availability)
                .split(',')
                .map((slot) => slot.trim())
                .filter(Boolean);
            if (availabilitySlots.length) {
                match.$or = [
                    { 'matchIndex.availableDays': { $in: availabilitySlots } },
                    {
                        'availability.customTimeSlots': {
                            $elemMatch: { dayOfWeek: { $in: availabilitySlots } },
                        },
                    },
                ];
            }
        }
        if (skillsParam) {
            const skills = String(skillsParam)
                .split(',')
                .map((skill) => skill.trim())
                .filter(Boolean);
            if (skills.length) {
                match.skillTags = {
                    $in: skills.map((skill) => new RegExp(escapeRegex(skill), 'i')),
                };
            }
        }

        const pipeline = [];
        if (Object.keys(match).length) {
            pipeline.push({ $match: match });
        }

        pipeline.push(
            {
                $lookup: {
                    from: 'users',
                    localField: 'user',
                    foreignField: '_id',
                    as: 'userDoc',
                    pipeline: [
                        { $project: { firstName: 1, lastName: 1, email: 1, phone: 1 } },
                    ],
                },
            },
            {
                $addFields: {
                    user: { $arrayElemAt: ['$userDoc', 0] },
                },
            },
            { $project: { userDoc: 0 } },
        );

        if (search) {
            const searchRegex = new RegExp(escapeRegex(search), 'i');
            pipeline.push({
                $match: {
                    $or: [
                        { 'user.firstName': searchRegex },
                        { 'user.lastName': searchRegex },
                        { 'user.email': searchRegex },
                        { biography: searchRegex },
                        { skillTags: searchRegex },
                        { 'workHistory.title': searchRegex },
                        { 'workHistory.company': searchRegex },
                    ],
                },
            });
        }

        pipeline.push({
            $facet: {
                meta: [{ $count: 'total' }],
                data: [
                    { $sort: sortStage },
                    { $skip: skip },
                    { $limit: limit },
                    {
                        $project: {
                            _id: 1,
                            skillTags: 1,
                            expectedHourlyRate: 1,
                            'verificationStatus.overall': 1,
                            residencyStatus: 1,
                            'availability.customTimeSlots': 1,
                            'availability.suburb': 1,
                            'matchIndex.availableDays': 1,
                            'matchIndex.slotCount': 1,
                            'matchIndex.suburb': 1,
                            lastActiveDate: 1,
                            'user.firstName': 1,
                            'user.lastName': 1,
                            'user.email': 1,
                            'user.phone': 1,
                        },
                    },
                ],
            },
        });

        const [facet] = await WorkerProfile.aggregate(pipeline).allowDiskUse(true);
        const total = facet?.meta?.[0]?.total || 0;
        const rows = facet?.data || [];

        const transformedWorkers = rows.map((worker) => {
            const slots = worker.availability?.customTimeSlots || [];
            const availableDays = worker.matchIndex?.availableDays || [];
            const slotCount = worker.matchIndex?.slotCount ?? slots.length;
            return {
                id: worker._id,
                name: `${worker.user?.firstName || ''} ${worker.user?.lastName || ''}`.trim() || 'N/A',
                email: worker.user?.email || 'N/A',
                phone: worker.user?.phone || 'N/A',
                biography: '',
                skills: worker.skillTags || [],
                hourlyRate: worker.expectedHourlyRate || 0,
                verificationStatus: worker.verificationStatus?.overall || 'Unverified',
                residencyStatus: worker.residencyStatus || 'Not Specified',
                availability: availableDays.length
                    ? availableDays
                    : slots.map((s) => s.dayOfWeek).filter(Boolean),
                suburb: worker.matchIndex?.suburb || worker.availability?.suburb || null,
                slotCount,
                lastActive: worker.lastActiveDate || new Date(),
                isAvailable: slotCount > 0,
            };
        });

        const payload = {
            status: 'success',
            results: transformedWorkers.length,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            currentPage: page,
            data: {
                workers: transformedWorkers,
            },
        };

        setAdminWorkersCache(cacheKey, payload);
        res.set('Cache-Control', 'private, max-age=15');
        res.set('X-Workers-Cache', 'MISS');
        return res.status(200).json(payload);
    } catch (error) {
        logger.error('Error in getAllWorkers:', error);
        throw new AppError(error.message || 'Error fetching workers', 500);
    }
});

// Keep export available for mutation paths that should bust the list cache.
exports.invalidateAdminWorkersCache = invalidateAdminWorkersCache;

//  Get worker profile by id 
exports.getWorkerById = asyncHandler(async(req, res) => {
    try {
        const { workerId } = req.params;
        if (!workerId) {
            return  AppError("Worker ID is required", 400);
        }
        if (!mongoose.Types.ObjectId.isValid(workerId)) {
            return AppError('Invalid worker ID', 400);
        }

        // Accept WorkerProfile _id or User _id (admin user detail shares this route).
        const worker = await WorkerProfile.findOne({
            $or: [{ _id: workerId }, { user: workerId }],
        })
            .populate({
                path: 'user',
                select: 'firstName lastName email phone profilePicture role isVerified lastActiveAt active accountLocked authProvider onboardingStep createdAt',
                model: 'User'
            })
            .populate({
                path: 'certifications.certificationType',
                select: 'name description requiredFields isMandatory isVisa isResidencyProof isEducation',
                model: 'CertificationType'
            })
            .populate({
                path: 'certifications.verifiedBy',
                select: 'firstName lastName email',
                model: 'User'
            });

        if (!worker || !worker.user) {
            return new AppError("Worker not found", 404);
        }

        // Transform the response to include all necessary fields
        const transformedWorker = {
            _id: worker._id,
            user: {
                _id: worker.user._id,
                firstName: worker.user.firstName,
                lastName: worker.user.lastName,
                email: worker.user.email,
                phone: worker.user.phone,
                profilePicture: worker.user.profilePicture,
                role: worker.user.role,
                isVerified: worker.user.isVerified,
                lastActiveAt: worker.user.lastActiveAt,
                active: worker.user.active,
                accountLocked: worker.user.accountLocked,
                authProvider: worker.user.authProvider,
                onboardingStep: worker.user.onboardingStep,
                createdAt: worker.user.createdAt,
            },
            biography: worker.biography,
            skillTags: worker.skillTags,
            expectedHourlyRate: worker.expectedHourlyRate,
            languages: worker.languages,
            availability: {
                customTimeSlots: worker.availability?.customTimeSlots || [],
                suburb: worker.availability?.suburb,
                kmWillingToTravel: worker.availability?.kmWillingToTravel,
            },
            residencyStatus: worker.residencyStatus,
            certifications: worker.certifications.map(cert => ({
                _id: cert._id,
                certificationType: cert.certificationType,
                number: cert.number,
                issuer: cert.issuer,
                state: cert.state,
                issuedDate: cert.issuedDate,
                expiryDate: cert.expiryDate,
                degree: cert.degree,
                insuranceType: cert.insuranceType,
                documents: cert.documents,
                verificationStatus: cert.verificationStatus,
                verifiedBy: cert.verifiedBy,
                verificationDate: cert.verificationDate,
                rejectionReason: cert.rejectionReason,
                lastOcrReviewId: cert.lastOcrReviewId || null,
                lastOcrDocumentId: cert.lastOcrDocumentId || null,
                lastOcrAt: cert.lastOcrAt || null,
            })),
            otherCertifications: (worker.otherCertifications || []).map((cert) => ({
                _id: cert._id,
                certificationTitle: cert.certificationTitle,
                documentName: cert.documentName,
                number: cert.number,
                issuer: cert.issuer,
                issuedDate: cert.issuedDate,
                expiryDate: cert.expiryDate,
                documents: cert.documents,
                verificationStatus: cert.verificationStatus,
                rejectionReason: cert.rejectionReason,
                lastOcrReviewId: cert.lastOcrReviewId || null,
                lastOcrDocumentId: cert.lastOcrDocumentId || null,
                lastOcrAt: cert.lastOcrAt || null,
            })),
            documentTracking: null,
            healthInformation: {
                hasWorkersCompensation: worker.healthInformation.hasWorkersCompensation,
                workersCompensationDetails: worker.healthInformation.workersCompensationDetails,
                hasMedicalConditions: worker.healthInformation.hasMedicalConditions,
                medicalConditionsDescription: worker.healthInformation.medicalConditionsDescription,
                conditionsAffectingWork: worker.healthInformation.conditionsAffectingWork,
                covidVaccinated: worker.healthInformation.covidVaccinated,
                fluVaccinated: worker.healthInformation.fluVaccinated,
                otherVaccinations: worker.healthInformation.otherVaccinations,
                hasHealthClearance: worker.healthInformation.hasHealthClearance,
                healthClearanceDate: worker.healthInformation.healthClearanceDate,
                healthClearanceNotes: worker.healthInformation.healthClearanceNotes,
                canLiftPatients: worker.healthInformation.canLiftPatients,

                requiresSpecialAccommodation: worker.healthInformation.requiresSpecialAccommodation,

            },
            workHistory: worker.workHistory,
            CV: worker.CV,
            noWorkHistory: worker.noWorkHistory,
            references: worker.references,
            profileImage: worker.profileImage || null,
            verificationStatus: worker.verificationStatus,
            profileCompleteness: worker.profileCompleteness,
            eligibilitySummary: worker.eligibilitySummary || null,
            matchIndex: worker.matchIndex || null,
            onboardingComplete: worker.onboardingComplete,
            ratings: worker.ratings,
            lastActiveDate: worker.lastActiveDate,
            createdAt: worker.createdAt,
            updatedAt: worker.updatedAt
        };

        // Live eligibility dimensions (also refreshes cache)
        let eligibility = null;
        try {
            const {
                evaluateWorkerEligibility,
                cacheEligibilitySummary,
            } = require('../services/workerComplianceEvaluationService');
            eligibility = await evaluateWorkerEligibility({
                workerProfileId: worker._id,
            });
            cacheEligibilitySummary(worker._id, eligibility).catch(() => {});
            transformedWorker.eligibility = eligibility;
            transformedWorker.eligibilitySummary = {
                eligible: eligibility.eligible,
                blockerCodes: (eligibility.blockers || []).map((b) => b.code),
                warningCodes: (eligibility.warnings || []).map((w) => w.code),
                dimensions: eligibility.dimensions,
                evaluatedAt: eligibility.evaluatedAt,
                policyVersion: eligibility.policyVersion,
            };
        } catch (evalErr) {
            console.warn('Eligibility evaluate skipped:', evalErr.message);
        }

        try {
            const tracking = await DocumentTracking.findOne({ userId: worker.user._id })
                .select('overAlldocuments')
                .lean();
            transformedWorker.documentTracking = {
                documents: (tracking?.overAlldocuments || []).map((doc) => ({
                    documentName: doc.documentName,
                    documentType: doc.documentType,
                    documentUrl: doc.documentUrl || doc.url,
                    url: doc.documentUrl || doc.url,
                    uploadDate: doc.uploadDate,
                    isVerified: doc.isVerified,
                    fileName: doc.documentName,
                })),
            };
        } catch (trackErr) {
            console.warn('DocumentTracking load skipped:', trackErr.message);
            transformedWorker.documentTracking = { documents: [] };
        }

        res.status(200).json({
            success: true,
            data: transformedWorker
        });
    } catch (error) {
        console.error('Error in getWorkerById:', error);
        return  AppError(error.message || 'Error fetching worker details', 500);
    }
});

// Update certification verification status
exports.updateCertificationStatus = asyncHandler(async (req, res) => {
    try {
        const { workerId, certificationId } = req.params;
        const { verificationStatus, rejectionReason } = req.body;

        console.log('Received request with:', {
            workerId,
            certificationId,
            verificationStatus,
            rejectionReason
        });

        // Validate verification status
        const validStatuses = ['Pending', 'Verified', 'Rejected', 'Expiring Soon', 'Expired'];
        if (!validStatuses.includes(verificationStatus)) {
            throw new AppError('Invalid verification status', 400);
        }

        // Validate rejection reason if status is Rejected
        if (verificationStatus === 'Rejected' && (!rejectionReason || rejectionReason.trim() === '')) {
            throw new AppError('Rejection reason is required when rejecting a certification', 400);
        }

        // Find the worker profile by user ID
        const worker = await WorkerProfile.findOne({ user: workerId });
        
        console.log('Worker search result:', worker ? 'Found' : 'Not found');
        
        if (!worker) {
            throw new AppError(`Worker profile not found for user ID: ${workerId}`, 404);
        }

        // Find the certification in the array using certificationType
        const certification = worker.certifications.find(
            cert => cert.certificationType && cert.certificationType.toString() === certificationId
        );
        
        console.log('Certification search result:', certification ? 'Found' : 'Not found');
        
        if (!certification) {
            throw new AppError(`Certification not found with type ID: ${certificationId}`, 404);
        }

        const previousCertStatus = certification.verificationStatus;

        // Update the certification status
        certification.verificationStatus = verificationStatus;
        certification.verifiedBy = req.user._id; // Assuming req.user contains the admin's info
        certification.verificationDate = new Date();
        if (verificationStatus === 'Verified') {
          certification.verificationAxis = 'VERIFIED';
        } else if (verificationStatus === 'Rejected') {
          certification.verificationAxis = 'REJECTED';
        } else if (verificationStatus === 'Pending') {
          certification.verificationAxis = 'PENDING_REVIEW';
        }
        
        // Handle rejection reason
        if (verificationStatus === 'Rejected') {
            certification.rejectionReason = rejectionReason;
        } else {
            certification.rejectionReason = undefined; // Clear rejection reason if status is not Rejected
        }

        // Verified replacement stops reminders on the prior document
        if (verificationStatus === 'Verified' && certification.replacementFor) {
          try {
            const { markSupersededIfReplacementVerified } = require('../services/documentExpiryService');
            markSupersededIfReplacementVerified(worker.certifications, certification);
          } catch {
            /* non-fatal */
          }
        }

        // Recalculate overall verification status based on certificate statuses
        const newOverallStatus = calculateOverallVerificationStatus(worker);
        worker.verificationStatus.overall = newOverallStatus;

        // If any active certificate is not verified, set identityVerified to false
        const allCertifications = [...(worker.certifications || []), ...(worker.otherCertifications || [])]
          .filter((cert) => !cert.supersededAt && !cert.supersededBy);
        const hasNonVerifiedCert = allCertifications.some(cert => cert.verificationStatus !== 'Verified');
        
        if (hasNonVerifiedCert) {
            worker.verificationStatus.identityVerified = false;
            logger.info(`Set identityVerified to false for worker ${workerId} due to non-verified certificates`, {
                workerId,
                certificationId,
                certificationStatus: verificationStatus
            });
        }

        // Save the worker profile
        await worker.save();

        // Mandatory verification changes should refresh eligibility (optional certs do not blanket-suspend)
        try {
          const CertificationType = require('../models/certification-type-model');
          const typeDoc = certification.certificationType
            ? await CertificationType.findById(certification.certificationType).select('isMandatory').lean()
            : null;
          if (typeDoc?.isMandatory) {
            const { refreshEligibilitySummaries } = require('../services/workerComplianceEvaluationService');
            await refreshEligibilitySummaries([worker._id], { concurrency: 1 });
          }
        } catch (eligErr) {
          logger.warn('Eligibility refresh after cert status change failed', {
            workerId,
            error: eligErr.message,
          });
        }

        const workerAuditService = require('../services/workerAuditService');
        workerAuditService
            .logCertStatusChange({
                userId: worker.user,
                profileId: worker._id,
                certId: certificationId,
                fromStatus: previousCertStatus,
                toStatus: verificationStatus,
                actorId: req.user._id,
                meta: {
                    rejectionReason: verificationStatus === 'Rejected' ? rejectionReason : undefined,
                    overallStatus: newOverallStatus,
                },
            })
            .catch(() => {});

        logger.info(`Updated overall verification status for worker ${workerId}: ${newOverallStatus}`, {
            workerId,
            certificationId,
            certificationStatus: verificationStatus,
            overallStatus: newOverallStatus,
            identityVerified: worker.verificationStatus.identityVerified
        });

        // Create notification for the worker about certification status change
        try {
            const adminName = `${req.user.firstName} ${req.user.lastName}`;
            
            // Get the certification type name
            let certificationTitle = 'Certification'; // Default fallback
            if (certification.certificationType) {
                try {
                    const CertificationType = require('../models/certification-type-model');
                    const certType = await CertificationType.findById(certification.certificationType);
                    if (certType) {
                        certificationTitle = certType.name;
                    }
                } catch (certTypeError) {
                    logger.warn('Could not fetch certification type name:', certTypeError);
                }
            }
            
            await NotificationService.createCertificationStatusNotification(
                workerId,
                certificationId,
                verificationStatus,
                adminName,
                certificationTitle,
                rejectionReason
            );
            logger.info(`Notification created for certification status change: ${verificationStatus}`);
        } catch (notificationError) {
            // Log notification error but don't fail the main operation
            logger.error('Failed to create notification for certification status change:', notificationError);
        }

        console.log('Successfully updated certification status');

        res.status(200).json({
            success: true,
            message: 'Certification status updated successfully',
            data: {
                certification: {
                    _id: certification._id,
                    certificationType: certification.certificationType,
                    verificationStatus: certification.verificationStatus,
                    verifiedBy: certification.verifiedBy,
                    verificationDate: certification.verificationDate,
                    rejectionReason: certification.rejectionReason
                },
                overallVerificationStatus: worker.verificationStatus.overall
            }
        });

    } catch (error) {
        console.error('Error in updateCertificationStatus:', error);
        throw new AppError(error.message || 'Error updating certification status', error.statusCode || 500);
    }
});

// Delete a specific certification and its documents from a worker profile
exports.deleteCertificationFromWorker = asyncHandler(async (req, res) => {
    const { workerId, certificationId } = req.params;
    if (!workerId || !certificationId) {
        throw new AppError('Worker ID and Certification ID are required', 400);
    }

    // Find the worker profile by user ID
    const worker = await WorkerProfile.findOne({ user: workerId });
    if (!worker) {
        throw new AppError(`Worker profile not found for user ID: ${workerId}`, 404);
    }

    // Find the certification index in the array using certificationType
    const certIndex = worker.certifications.findIndex(
        cert => cert.certificationType && cert.certificationType.toString() === certificationId
    );
    if (certIndex === -1) {
        throw new AppError(`Certification not found with type ID: ${certificationId}`, 404);
    }

    // Get the certification to be deleted
    const certification = worker.certifications[certIndex];
    const deletionResults = [];

    // Delete all associated documents from Cloudinary
    if (Array.isArray(certification.documents)) {
        for (const doc of certification.documents) {
            let publicId = doc.publicId || (doc.url && extractCloudinaryPublicId(doc.url));
            let resourceType = doc.resourceType || (doc.url && getResourceTypeFromUrl(doc.url)) || 'image';
            if (publicId) {
                try {
                    const result = await deleteResource(publicId, { resource_type: resourceType });
                    deletionResults.push({ publicId, resourceType, result, status: 'success' });
                } catch (error) {
                    deletionResults.push({ publicId, resourceType, error: error.message, status: 'failed' });
                }
            }
        }
    }

    // Remove the certification from the array
    worker.certifications.splice(certIndex, 1);
    await worker.save();

    res.status(200).json({
        success: true,
        message: 'Certification and associated documents deleted successfully',
        data: {
            deletedCertificationType: certificationId,
            cloudinaryDeletions: deletionResults
        }
    });
});

//  Delete the worker profile and user details with cloudinary delete and also the document tracking delete
exports.deleteWorkerAndUserByUserId = asyncHandler(async (req, res) => {
    const { userId } = req.params;
    if (!userId) throw new AppError('User ID is required', 400);

    const workerProfile = await WorkerProfile.findOne({ user: userId });
    if (!workerProfile) throw new AppError('Worker profile not found for this user', 404);

    // Track all deletion operations
    const deletionResults = {
        cv: null,
        certifications: [],
        profileImage: null,
        errors: []
    };

    try {
        // 1. Delete CV from Cloudinary (if present)
        if (workerProfile.CV) {
            let publicId, resourceType;
            if (typeof workerProfile.CV === 'string') {
                publicId = extractCloudinaryPublicId(workerProfile.CV);
                resourceType = getResourceTypeFromUrl(workerProfile.CV);
            } else if (workerProfile.CV.publicId) {
                publicId = workerProfile.CV.publicId;
                resourceType = workerProfile.CV.resourceType || (workerProfile.CV.url && getResourceTypeFromUrl(workerProfile.CV.url)) || 'raw';
            }
            
            if (publicId) {
                try {
                    deletionResults.cv = await deleteResource(publicId, { resource_type: resourceType });
                    console.log(`CV deleted successfully: ${publicId}`);
                } catch (error) {
                    console.error(`Failed to delete CV: ${publicId}`, error);
                    deletionResults.errors.push(`CV deletion failed: ${error.message}`);
                }
            }
        }

        // 2. Delete all certification documents from Cloudinary
        if (Array.isArray(workerProfile.certifications)) {
            for (const cert of workerProfile.certifications) {
                if (Array.isArray(cert.documents)) {
                    for (const doc of cert.documents) {
                        let publicId = doc.publicId || (doc.url && extractCloudinaryPublicId(doc.url));
                        let resourceType = doc.resourceType || (doc.url && getResourceTypeFromUrl(doc.url)) || 'image';
                        
                        if (publicId) {
                            try {
                                const result = await deleteResource(publicId, { resource_type: resourceType });
                                deletionResults.certifications.push({ 
                                    publicId, 
                                    resourceType, 
                                    result, 
                                    status: 'success' 
                                });
                                console.log(`Certification document deleted successfully: ${publicId}`);
                            } catch (error) {
                                console.error(`Failed to delete certification document: ${publicId}`, error);
                                deletionResults.certifications.push({ 
                                    publicId, 
                                    resourceType, 
                                    error: error.message, 
                                    status: 'failed' 
                                });
                                deletionResults.errors.push(`Certification document deletion failed: ${error.message}`);
                            }
                        }
                    }
                }
            }
        }

        // 3. Delete profile image from Cloudinary (if present)
        if (workerProfile.profileImage) {
            let publicId, resourceType = 'image';
            if (typeof workerProfile.profileImage === 'string') {
                publicId = extractCloudinaryPublicId(workerProfile.profileImage);
            } else if (workerProfile.profileImage.publicId) {
                publicId = workerProfile.profileImage.publicId;
            }
            
            if (publicId) {
                try {
                    deletionResults.profileImage = await deleteResource(publicId, { resource_type: resourceType });
                    console.log(`Profile image deleted successfully: ${publicId}`);
                } catch (error) {
                    console.error(`Failed to delete profile image: ${publicId}`, error);
                    deletionResults.errors.push(`Profile image deletion failed: ${error.message}`);
                }
            }
        }

        // 4. Only delete DB records after all Cloudinary operations are attempted
        await WorkerProfile.findOneAndDelete({ user: userId });
        const user = await User.findByIdAndDelete(userId);
        if (!user) throw new AppError('User not found', 404);

        // 4.5. Delete the document tracking record for this user
        await DocumentTracking.findOneAndDelete({ userId });

        // 5. Log any errors but still return success if DB deletion succeeded
        if (deletionResults.errors.length > 0) {
            console.warn('Some Cloudinary deletions failed:', deletionResults.errors);
        }

        invalidateAdminWorkersCache();
        res.status(200).json({
            success: true,
            message: 'Worker profile and user deleted successfully',
            data: {
                deletedUserId: userId,
                deletedWorkerProfileId: workerProfile._id,
                cloudinaryDeletions: {
                    cv: deletionResults.cv ? 'deleted' : 'none',
                    certificationsDeleted: deletionResults.certifications.filter(c => c.status === 'success').length,
                    certificationsTotal: deletionResults.certifications.length,
                    profileImage: deletionResults.profileImage ? 'deleted' : 'none'
                },
                // Only include errors in development/debugging
                ...(process.env.NODE_ENV === 'development' && { 
                    deletionErrors: deletionResults.errors 
                })
            }
        });

    } catch (error) {
        // If any critical error occurs, log it and still try to clean up DB
        console.error('Error during worker deletion process:', error);
        
        // Still attempt to delete DB records to prevent orphaned data
        try {
            await WorkerProfile.findOneAndDelete({ user: userId });
            await User.findByIdAndDelete(userId);
        } catch (dbError) {
            console.error('Failed to delete DB records:', dbError);
        }
        
        throw new AppError('Deletion process encountered errors. Please check logs.', 500);
    }
});

// Enhanced Cloudinary deletion function


exports.updateVerificationStatusByAdmin = asyncHandler(async (req, res) => {
    const { workerId } = req.params;
    const { identityVerified, skillsVerified, backgroundCheckPassed } = req.body;

    // At least one field must be provided and must be boolean
    if (
        typeof identityVerified !== 'boolean' &&
        typeof skillsVerified !== 'boolean' &&
        typeof backgroundCheckPassed !== 'boolean'
    ) {
        return res.status(400).json({ message: 'At least one verification field must be provided and must be boolean' });
    }

    // Build update object
    const update = {};
    if (typeof identityVerified === 'boolean') update['verificationStatus.identityVerified'] = identityVerified;
    if (typeof skillsVerified === 'boolean') update['verificationStatus.skillsVerified'] = skillsVerified;
    if (typeof backgroundCheckPassed === 'boolean') update['verificationStatus.backgroundCheckPassed'] = backgroundCheckPassed;

    // Fetch current status to calculate new overall
    const worker = await WorkerProfile.findOne({ user: workerId }).select('verificationStatus');
    if (!worker) {
        return res.status(404).json({ message: 'Worker not found' });
    }

    // Use the new values if provided, otherwise keep the old ones
    const newIdentity = typeof identityVerified === 'boolean' ? identityVerified : worker.verificationStatus.identityVerified;
    const newSkills = typeof skillsVerified === 'boolean' ? skillsVerified : worker.verificationStatus.skillsVerified;
    const newBackground = typeof backgroundCheckPassed === 'boolean' ? backgroundCheckPassed : worker.verificationStatus.backgroundCheckPassed;

    // Calculate overall status
    if (newIdentity && newSkills && newBackground) {
        update['verificationStatus.overall'] = 'Fully Verified';
    } else if (newIdentity && newSkills) {
        update['verificationStatus.overall'] = 'Partially Verified';
    } else {
        update['verificationStatus.overall'] = 'Unverified';
    }

    // Update in one DB call and return the new status
    const updatedWorker = await WorkerProfile.findOneAndUpdate(
        { user: workerId },
        { $set: update },
        { new: true, select: 'verificationStatus' }
    );

    // Create notification for the worker about verification status change
    try {
        const adminName = `${req.user.firstName} ${req.user.lastName}`;
        await NotificationService.createVerificationStatusNotification(
            workerId,
            updatedWorker.verificationStatus,
            adminName
        );
        logger.info(`Notification created for verification status change: ${updatedWorker.verificationStatus.overall}`);
    } catch (notificationError) {
        // Log notification error but don't fail the main operation
        logger.error('Failed to create notification for verification status change:', notificationError);
    }

    invalidateAdminWorkersCache();
    res.status(200).json({
        success: true,
        message: 'Verification status updated successfully',
        data: {
            verificationStatus: updatedWorker.verificationStatus
        }
    });
});


//  for the handling of the deleting unwanted douments form the user and its associated documetns 
// Get all Cloudinary documents with worker mapping and usage status
exports.invalidateAdminCloudinaryDocsCache = invalidateAdminCloudinaryDocsCache;

const toWorkerInfo = (user) => {
    if (!user) return null;
    const firstName = user.firstName || '';
    const lastName = user.lastName || '';
    return {
        id: user._id,
        name: `${firstName} ${lastName}`.trim() || 'Unknown',
        email: user.email || '',
    };
};

exports.getAllCloudinaryDocuments = asyncHandler(async (req, res) => {
    try {
        const startTime = Date.now();
        const requestId = `cloudinary-docs-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const cacheKey = 'all';

        const cached = getAdminCloudinaryDocsCache(cacheKey);
        if (cached) {
            res.set('Cache-Control', 'private, max-age=60');
            res.set('X-Cloudinary-Docs-Cache', 'HIT');
            return res.status(200).json({
                ...cached,
                requestId,
                timestamp: new Date().toISOString(),
                executionTime: `${Date.now() - startTime}ms`,
            });
        }

        // Only pull records that can contribute files — skip empty profiles / notes.
        const profileHasDocs = {
            $or: [
                { CV: { $exists: true, $nin: [null, ''] } },
                { profileImage: { $exists: true, $nin: [null, ''] } },
                { 'certifications.documents.0': { $exists: true } },
                { 'otherCertifications.documents.0': { $exists: true } },
            ],
        };

        const [workerProfiles, documentTrackings, progressNotes] = await Promise.all([
            WorkerProfile.find(profileHasDocs)
                .select('user certifications.documents certifications.certificationType otherCertifications.documents otherCertifications.certificationTitle CV profileImage')
                .lean(),
            DocumentTracking.find({ 'overAlldocuments.0': { $exists: true } })
                .select('userId overAlldocuments')
                .lean(),
            ProgressNote.find({ 'attachments.0': { $exists: true } })
                .select('workerId attachments')
                .lean(),
        ]);

        const userIdSet = new Set();
        for (const profile of workerProfiles) {
            if (profile.user) userIdSet.add(String(profile.user));
        }
        for (const tracking of documentTrackings) {
            if (tracking.userId) userIdSet.add(String(tracking.userId));
        }
        for (const note of progressNotes) {
            if (note.workerId) userIdSet.add(String(note.workerId));
        }

        const users = userIdSet.size
            ? await User.find({ _id: { $in: Array.from(userIdSet) } })
                .select('firstName lastName email')
                .lean()
            : [];
        const userMap = new Map(users.map((user) => [String(user._id), user]));

        const usedDocumentsMap = new Map();
        const cloudinaryDocuments = [];
        const listedPublicIds = new Set();

        const slimUsage = (entry) => (entry
            ? { source: entry.source, type: entry.type }
            : null);

        const addDocumentToMap = (doc, workerInfo, source, type) => {
            if (!workerInfo) return;
            let publicId = null;
            let url = null;
            let uploadDate = new Date();

            if (typeof doc === 'string') {
                url = doc;
                publicId = extractCloudinaryPublicId(doc);
            } else if (doc && typeof doc === 'object') {
                publicId = doc.publicId || extractCloudinaryPublicId(doc.url);
                url = doc.url;
                uploadDate = doc.uploadDate || uploadDate;
            }

            if (!publicId) return;
            usedDocumentsMap.set(publicId, {
                publicId,
                url,
                worker: workerInfo,
                source,
                type,
                uploadDate,
            });
        };

        for (const profile of workerProfiles) {
            const workerInfo = toWorkerInfo(userMap.get(String(profile.user)));
            if (!workerInfo) continue;

            if (profile.CV) addDocumentToMap(profile.CV, workerInfo, 'worker_profile', 'CV');
            if (profile.profileImage) {
                addDocumentToMap(profile.profileImage, workerInfo, 'worker_profile', 'Profile Image');
            }

            if (Array.isArray(profile.certifications)) {
                for (const cert of profile.certifications) {
                    if (!Array.isArray(cert.documents)) continue;
                    const certLabel = (cert.certificationType && typeof cert.certificationType === 'object'
                        && cert.certificationType.name)
                        ? cert.certificationType.name
                        : 'Unknown Certification';
                    for (const doc of cert.documents) {
                        addDocumentToMap(doc, workerInfo, 'certification', certLabel);
                    }
                }
            }

            if (Array.isArray(profile.otherCertifications)) {
                for (const otherCert of profile.otherCertifications) {
                    if (!Array.isArray(otherCert.documents)) continue;
                    for (const doc of otherCert.documents) {
                        addDocumentToMap(
                            doc,
                            workerInfo,
                            'other_certification',
                            otherCert.certificationTitle || 'Other Certification',
                        );
                    }
                }
            }
        }

        for (const tracking of documentTrackings) {
            const workerInfo = toWorkerInfo(userMap.get(String(tracking.userId)));
            if (!workerInfo || !Array.isArray(tracking.overAlldocuments)) continue;

            for (const doc of tracking.overAlldocuments) {
                const publicId = extractCloudinaryPublicId(doc.documentUrl);
                if (!publicId) continue;

                const used = usedDocumentsMap.get(publicId);
                listedPublicIds.add(publicId);
                cloudinaryDocuments.push({
                    publicId,
                    url: doc.documentUrl,
                    documentName: doc.documentName,
                    documentType: doc.documentType,
                    worker: workerInfo,
                    source: 'document_tracking',
                    type: 'Uploaded Document',
                    isUsed: Boolean(used),
                    uploadDate: doc.uploadDate,
                    usageInfo: slimUsage(used),
                });
            }
        }

        for (const progressNote of progressNotes) {
            const workerInfo = toWorkerInfo(userMap.get(String(progressNote.workerId)));
            if (!workerInfo || !Array.isArray(progressNote.attachments)) continue;

            for (const attachment of progressNote.attachments) {
                if (!attachment.url) continue;
                const publicId = extractCloudinaryPublicId(attachment.url);
                if (!publicId) continue;

                const used = usedDocumentsMap.get(publicId);
                listedPublicIds.add(publicId);
                cloudinaryDocuments.push({
                    publicId,
                    url: attachment.url,
                    documentName: attachment.originalName || 'Progress Note Attachment',
                    documentType: 'Progress Note Attachment',
                    worker: workerInfo,
                    source: 'progress_note',
                    type: 'Progress Note Attachment',
                    isUsed: Boolean(used),
                    uploadDate: attachment.uploadedAt || new Date(),
                    usageInfo: slimUsage(used),
                });
            }
        }

        for (const [publicId, docInfo] of usedDocumentsMap) {
            if (listedPublicIds.has(publicId)) continue;
            listedPublicIds.add(publicId);
            cloudinaryDocuments.push({
                publicId,
                url: docInfo.url,
                documentName: `${docInfo.type} - ${docInfo.worker.name}`,
                documentType: docInfo.type,
                worker: docInfo.worker,
                source: docInfo.source,
                type: docInfo.type,
                isUsed: true,
                uploadDate: docInfo.uploadDate,
                usageInfo: slimUsage(docInfo),
            });
        }

        const totalDocuments = cloudinaryDocuments.length;
        let usedCount = 0;
        const documentsByWorkerMap = new Map();

        for (const doc of cloudinaryDocuments) {
            if (doc.isUsed) usedCount += 1;
            const workerId = String(doc.worker.id);
            let group = documentsByWorkerMap.get(workerId);
            if (!group) {
                group = {
                    worker: doc.worker,
                    totalDocuments: 0,
                    usedDocuments: 0,
                    unusedDocuments: 0,
                };
                documentsByWorkerMap.set(workerId, group);
            }
            group.totalDocuments += 1;
            if (doc.isUsed) group.usedDocuments += 1;
            else group.unusedDocuments += 1;
        }

        const unusedDocuments = totalDocuments - usedCount;
        const uniqueWorkers = documentsByWorkerMap.size;
        const executionTime = Date.now() - startTime;

        const payload = {
            success: true,
            message: 'Cloudinary documents analysis completed successfully',
            data: {
                statistics: {
                    totalDocuments,
                    usedDocuments: usedCount,
                    unusedDocuments,
                    uniqueWorkers,
                    usagePercentage: totalDocuments > 0
                        ? Math.round((usedCount / totalDocuments) * 100)
                        : 0,
                },
                documents: cloudinaryDocuments,
                // Summaries only — clients group flat `documents` for per-worker detail
                documentsByWorker: Array.from(documentsByWorkerMap.values()),
            },
        };

        setAdminCloudinaryDocsCache(cacheKey, payload);

        logger.info('Cloudinary documents analysis completed', {
            requestId,
            adminId: req.user._id,
            executionTime: `${executionTime}ms`,
            totalDocuments,
            usedDocuments: usedCount,
            unusedDocuments,
            uniqueWorkers,
        });

        res.set('Cache-Control', 'private, max-age=60');
        res.set('X-Cloudinary-Docs-Cache', 'MISS');
        return res.status(200).json({
            ...payload,
            requestId,
            timestamp: new Date().toISOString(),
            executionTime: `${executionTime}ms`,
        });
    } catch (error) {
        logger.error('Error in getAllCloudinaryDocuments:', {
            error: error.message,
            stack: error.stack,
            adminId: req.user?._id,
        });

        res.status(500).json({
            success: false,
            message: error.message || 'Failed to analyze Cloudinary documents'
        });
    }
});

exports.deleteUnwantedDocuments = asyncHandler(async(req,res) => {
    try {
        const {userId} = req.params;
        if(!userId){
            return res.status(404).json({
                success:false,
                message:"User ID is required"
            })
        }

        // Find the worker profile for the user
        const workerProfile = await WorkerProfile.findOne({ user: userId });
        if (!workerProfile) {
            return res.status(404).json({
                success: false,
                message: "Worker profile not found for this user"
            });
        }

        // Find the document tracking record for the user
        const documentTracking = await DocumentTracking.findOne({ userId: userId });
        if (!documentTracking) {
            return res.status(404).json({
                success: false,
                message: "Document tracking record not found for this user"
            });
        }

        // Collect all public IDs from worker profile documents using Set for O(1) lookup
        const workerProfilePublicIds = new Set();

        // Helper function to extract and add public ID
        const addPublicIdFromUrl = (url) => {
            if (url && typeof url === 'string') {
                const publicId = extractCloudinaryPublicId(url);
                if (publicId) {
                    workerProfilePublicIds.add(publicId);
                }
            }
        };

        // Helper function to add public ID from document object
        const addPublicIdFromDocument = (doc) => {
            if (doc?.publicId) {
                workerProfilePublicIds.add(doc.publicId);
            } else if (doc?.url) {
                addPublicIdFromUrl(doc.url);
            }
        };

        // Add CV public ID if exists
        if (workerProfile.CV) {
            if (typeof workerProfile.CV === 'string') {
                addPublicIdFromUrl(workerProfile.CV);
            } else if (workerProfile.CV && typeof workerProfile.CV === 'object') {
                addPublicIdFromDocument(workerProfile.CV);
            }
        }

        // Add certification documents public IDs
        if (Array.isArray(workerProfile.certifications)) {
            for (const cert of workerProfile.certifications) {
                if (Array.isArray(cert.documents)) {
                    for (const doc of cert.documents) {
                        addPublicIdFromDocument(doc);
                    }
                }
            }
        }

        // Add profile image public ID if exists
        if (workerProfile.profileImage) {
            if (typeof workerProfile.profileImage === 'string') {
                addPublicIdFromUrl(workerProfile.profileImage);
            } else if (workerProfile.profileImage && typeof workerProfile.profileImage === 'object') {
                addPublicIdFromDocument(workerProfile.profileImage);
            }
        }

        // Identify unused documents and prepare for deletion
        const unusedDocuments = [];
        const usedDocuments = [];
        const documentsToDelete = [];

        for (let i = 0; i < documentTracking.overAlldocuments.length; i++) {
            const doc = documentTracking.overAlldocuments[i];
            const docPublicId = doc.documentUrl?.trim();

            if (docPublicId && workerProfilePublicIds.has(docPublicId)) {
                // Document is being used
                usedDocuments.push({
                    documentName: doc.documentName,
                    documentType: doc.documentType,
                    documentUrl: doc.documentUrl,
                    publicId: docPublicId,
                    isUsed: true,
                    uploadDate: doc.uploadDate
                });
            } else {
                // Document is unused
                unusedDocuments.push({
                    documentName: doc.documentName,
                    documentType: doc.documentType,
                    documentUrl: doc.documentUrl,
                    publicId: docPublicId,
                    isUsed: false,
                    uploadDate: doc.uploadDate
                });
                
                if (docPublicId) {
                    documentsToDelete.push({
                        documentName: doc.documentName,
                        publicId: docPublicId
                    });
                }
            }
        }

        // If no unused documents, return early
        if (documentsToDelete.length === 0) {
            return res.status(200).json({
                success: true,
                message: "No unused documents found",
                data: {
                    userId: userId,
                    totalDocuments: documentTracking.overAlldocuments.length,
                    usedDocuments: usedDocuments.length,
                    unusedDocuments: 0,
                    isUsed: true,
                    deletedDocuments: 0,
                    deletionResults: [],
                    unusedDocumentsList: []
                }
            });
        }

        // Delete unused documents from Cloudinary with parallel processing
        const deletionPromises = documentsToDelete.map(async (docToDelete) => {
            try {
                const deleteResult = await deleteResource(docToDelete.publicId, { resource_type: 'image' });
                
                return {
                    documentName: docToDelete.documentName,
                    publicId: docToDelete.publicId,
                    status: deleteResult.success ? 'success' : 'failed',
                    message: deleteResult.success ? 'Successfully deleted from Cloudinary' : (deleteResult.error || 'Failed to delete from Cloudinary')
                };
            } catch (error) {
                return {
                    documentName: docToDelete.documentName,
                    publicId: docToDelete.publicId,
                    status: 'error',
                    message: error.message
                };
            }
        });

        // Wait for all deletions to complete
        const deletionResults = await Promise.all(deletionPromises);
        
        // Check if all deletions were successful
        const successfulDeletions = deletionResults.filter(result => result.status === 'success');
        const allDeletionsSuccessful = successfulDeletions.length === documentsToDelete.length;

        // If all Cloudinary deletions successful, delete entire document tracking record
        if (allDeletionsSuccessful) {
            await DocumentTracking.findOneAndDelete({ userId: userId });
            console.log(`✅ All documents deleted from Cloudinary. Document tracking record removed for user ${userId}`);
        } else {
            // If some deletions failed, update the document tracking with remaining documents
            const failedDeletions = deletionResults.filter(result => result.status !== 'success');
            console.log(`⚠️ Some deletions failed. Keeping document tracking record with ${failedDeletions.length} failed deletions`);
            
            // Update document tracking to remove successfully deleted documents
            documentTracking.overAlldocuments = documentTracking.overAlldocuments.filter(doc => {
                const deletionResult = deletionResults.find(result => result.publicId === doc.documentUrl?.trim());
                return !deletionResult || deletionResult.status !== 'success';
            });
            
            documentTracking.isUsed = documentTracking.overAlldocuments.length === 0;
            await documentTracking.save();
        }

        res.status(200).json({
            success: true,
            message: allDeletionsSuccessful 
                ? "All unused documents deleted successfully. Document tracking record removed." 
                : "Document cleanup completed with some failures.",
            data: {
                userId: userId,
                totalDocuments: allDeletionsSuccessful ? 0 : documentTracking.overAlldocuments.length,
                usedDocuments: usedDocuments.length,
                unusedDocuments: unusedDocuments.length,
                isUsed: allDeletionsSuccessful ? true : (documentTracking.overAlldocuments.length === 0),
                deletedDocuments: successfulDeletions.length,
                totalUnusedDocuments: documentsToDelete.length,
                allDeletionsSuccessful: allDeletionsSuccessful,
                deletionResults: deletionResults,
                unusedDocumentsList: unusedDocuments
            }
        });

    } catch (error) {
        console.error('Error in deleteUnwantedDocuments:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});



