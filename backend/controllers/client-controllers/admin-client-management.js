const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const ClientProfile = require('../../models/client-profile-model');
const AppError = require('../../utils/appError');
const { logger } = require('../../config/logger');
const {
  getPaginationOptions,
  buildFilterQuery,
  buildFilterQueryWithWarnings,
  buildSortOptions,
  validateDateRange,
  prepareSearchTerm
} = require('../../utils/queryHelpers');

// Response helpers for consistent API responses
const sendSuccess = (res, statusCode, data, meta = null, message = null) => {
  const response = { status: 'success', data };
  if (meta) response.meta = meta;
  if (message) response.message = message;
  return res.status(statusCode).json(response);
};

// Fallback wrapper to support environments where buildFilterQueryWithWarnings isn't available
const getFilterAndWarnings = (query, config) => {
  if (typeof buildFilterQueryWithWarnings === 'function') {
    return buildFilterQueryWithWarnings(query, config);
  }
  return { filter: buildFilterQuery(query, config), unknownKeys: [] };
};

// Build filter config for client profiles (whitelisted fields only)
const CLIENT_FILTER_CONFIG = {
  // direct top-level
  accountType: 'exact', // 'individual' | 'organization'
  status: 'exact',
  user: 'ObjectId',
  organizationName: 'string',
  ndisNumber: 'string',

  // address
  'address.state': 'string',
  'address.suburb': 'string',
  'address.postcode': 'string',

  // preferences
  'preferences.supportCategories': 'array',
  'preferences.serviceRegions': 'array',
  'preferences.workerPreferences.preferredGender': 'exact',

  // date ranges via startDate/endDate on createdAt
  createdAt: 'dateRange'                                                                    
};

// Map UI sort keys to collection fields (overrides default helper map)
const CLIENT_SORT_MAP = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  updated: { updatedAt: -1 },
  status: { status: 1, createdAt: -1 },
  organization: { organizationName: 1, createdAt: -1 },
  suburb: { 'address.suburb': 1, createdAt: -1 }
};

// Table view: filters, sorting, pagination, lean projection
exports.getClients = asyncHandler(async (req, res, next) => {
  try {
    // 1) pagination
    const { page, limit, skip } = getPaginationOptions(req.query);
    console.log('page', page);
    console.log('limit', limit);
    console.log('skip', skip);
    // 2) filters
    const { isValid, errors } = validateDateRange(req.query.startDate, req.query.endDate);
    if (!isValid) {
      return next(new AppError(errors.join(', '), 400));
    }

    // Compose filter from config and query
    const { filter: baseFilter, unknownKeys } = getFilterAndWarnings(req.query, CLIENT_FILTER_CONFIG);
    const queryFilter = { ...baseFilter };
    if (req.query.includeDeleted !== 'true') {
      queryFilter.isDeleted = { $ne: true }; // include docs where field is missing or false
    }

    // Optional keyword search - use regex on indexed fields for better performance
    // Note: For production, consider adding text index: 
    // clientProfileSchema.index({ organizationName: 'text', ndisNumber: 'text', 'address.suburb': 'text' });
    const search = prepareSearchTerm(req.query.search);
    if (search) {
      // Match org name / NDIS / suburb, plus linked user name/email for individuals
      const User = require('../../models/user-model');
      const matchingUsers = await User.find({
        role: 'client',
        $or: [
          { firstName: { $regex: search, $options: 'i' } },
          { lastName: { $regex: search, $options: 'i' } },
          { email: { $regex: search, $options: 'i' } },
        ],
      })
        .select('_id')
        .limit(50)
        .lean();

      queryFilter.$or = [
        { organizationName: { $regex: search, $options: 'i' } },
        { ndisNumber: { $regex: search, $options: 'i' } },
        { 'address.suburb': { $regex: search, $options: 'i' } },
        ...(matchingUsers.length
          ? [{ user: { $in: matchingUsers.map((u) => u._id) } }]
          : []),
      ];
    }

    // 3) sort
    const sortKey = req.query.sort || 'newest';
    const sort = CLIENT_SORT_MAP[sortKey] || CLIENT_SORT_MAP.newest;

    // 4) projection for table view (lean, minimal fields)
    const projection = {
      _id: 1,
      user: 1,
      accountType: 1,
      organizationName: 1,
      ndisNumber: 1,
      status: 1,
      createdAt: 1,
      updatedAt: 1,
      'address.suburb': 1,
      'address.state': 1,
      'address.postcode': 1,
      'preferences.supportCategories': 1,
      'preferences.preferredRegions': 1,
      'profileCompleteness.percentage': 1,
      'consents.dataSharing': 1,
      'consents.consentVersion': 1,
      'flags.onHold': 1,
      'flags.manualReviewRequired': 1,
      documents: 1,
    };

    // 5) query - populate user data for individual clients
    const [items, total] = await Promise.all([
      ClientProfile.find(queryFilter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .select(projection)
        .populate({ path: 'user', select: 'firstName lastName email' })
        .lean({ autopopulate: false }),
      ClientProfile.countDocuments(queryFilter)
    ]);

    const { computeClientReadiness } = require('../../services/clientReadinessService');
    const itemsWithReadiness = items.map((item) => {
      const readiness = computeClientReadiness(item);
      const { documents, ...rest } = item;
      return {
        ...rest,
        readiness: {
          readyForMatching: readiness.readyForMatching,
          blockerCount: readiness.blockers.length,
          warningCount: readiness.warnings.length,
        },
      };
    });

    const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

    return sendSuccess(res, 200, itemsWithReadiness, {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
      sort: sortKey,
      ...(unknownKeys && unknownKeys.length ? { unknownFilterKeys: unknownKeys } : {})
    });
  } catch (err) {
    next(err);
  }
});

// Detail view: fetch single profile by id (lean, optional populate)
exports.getClientById = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid client id', 400));
    }

    const includeDeleted = req.query.includeDeleted === 'true';
    
    // Build query - explicitly select isDeleted to query on it (since it has select: false)
    // First, find the document by ID and include isDeleted field
    let query = ClientProfile.findOne({ _id: id }).select('+isDeleted');
    
    // Conditionally add populate
    if (req.query.populateUser === 'true') {
      query = query.populate({ path: 'user', select: 'email firstName lastName role active' });
    }

    // Execute query
    const doc = await query.lean({ autopopulate: false });

    if (!doc) {
      return next(new AppError('Client not found', 404));
    }

    // Check if deleted and should be excluded
    if (!includeDeleted && doc.isDeleted === true) {
      return next(new AppError('Client profile has been deleted. Use ?includeDeleted=true to view deleted profiles.', 404));
    }

    const { computeClientReadiness } = require('../../services/clientReadinessService');
    const readiness = computeClientReadiness(doc);

    return sendSuccess(res, 200, { ...doc, readiness });
  } catch (err) {
    next(err);
  }
});

// Update client profile (partial update, whitelisted fields)
exports.updateClientById = asyncHandler(async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid client id', 400));
    }

    // Whitelist allowed fields
    // Includes core onboarding fields + enterprise fields for admin management
    const allowed = {
      accountType: true,
      organizationName: true,
      abn: true,
      ndisNumber: true,
      status: true,
      address: {
        street: true,
        suburb: true,
        state: true,
        postcode: true,
        coordinates: true
      },
      emergencyContact: true,
      preferences: {
        supportCategories: true,
        serviceRegions: true,
        specialRequirements: true,
        workerPreferences: {
          preferredGender: true,
          preferredAgeGroup: true,
          preferredExperienceAreas: true,
          notes: true
        },
        availability: true,
        culturalPreferences: true,
        serviceDelivery: {
          inPerson: true,
          remote: true,
          preferredStartDate: true,
          sessionDurationMins: true
        }
      },
      // Enterprise fields (optional, for dashboard management)
      contactPreferences: true,
      documents: true,
      billingPreferences: true,
      engagementMetrics: true,
      consents: true,
      organizationMembers: true,
      changeHistory: true, // Read-only, managed by system
      adminNotes: true,
      aiMetadata: true,
      localeSettings: true,
      carePlanSummary: true,
      flags: true
    };

    const buildUpdate = (source, allowSpec) => {
      const out = {};
      Object.keys(allowSpec).forEach((key) => {
        if (allowSpec[key] === true && source[key] !== undefined) {
          out[key] = source[key];
        } else if (typeof allowSpec[key] === 'object' && source[key] && typeof source[key] === 'object') {
          const nested = buildUpdate(source[key], allowSpec[key]);
          if (Object.keys(nested).length) out[key] = nested;
        }
      });
      return out;
    };

    const updatePayload = buildUpdate(req.body || {}, allowed);

    if (Object.keys(updatePayload).length === 0) {
      return next(new AppError('No valid fields provided for update', 400));
    }

    // PRODUCTION-READY: Remove preferences for organizations
    // Organizations define preferences per job, not at profile level
    const existingProfile = await ClientProfile.findById(id).select('accountType');
    if (existingProfile && existingProfile.accountType === 'organization' && updatePayload.preferences) {
      // Remove preferences from update payload for organizations
      delete updatePayload.preferences;
      logger.info(`Removed preferences from update payload for organization profile ${id}`, {
        profileId: id,
        accountType: existingProfile.accountType,
      });
    }

    // Add audit fields
    const adminId = req.user?._id;
    updatePayload.lastModifiedBy = adminId;
    updatePayload.lastModifiedAt = new Date();

    // If status change provided, prefer model method to set audit fields
    if (updatePayload.status) {
      const doc = await ClientProfile.findById(id);
      if (!doc) return next(new AppError('Client not found', 404));
      
      // Remove status from updatePayload temporarily to use model method
      const statusValue = updatePayload.status;
      delete updatePayload.status;

      const rejectionReason =
        typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason.trim() : '';
      if (statusValue === 'rejected' && !rejectionReason) {
        return next(new AppError('rejectionReason is required when status is rejected', 400));
      }
      
      doc.set(updatePayload);
      doc.updateStatus(statusValue, adminId, rejectionReason || null);
      await doc.save();
      
      // Notification and audit logging are handled in model post-save hooks (best-effort)
      return sendSuccess(res, 200, doc.toObject());
    }

    // If fields that affect completeness were changed, use load-and-save to trigger hooks
    const affectsCompleteness = ['accountType','organizationName','abn','ndisNumber','address','preferences']
      .some((k) => Object.prototype.hasOwnProperty.call(updatePayload, k));

    if (affectsCompleteness) {
      const doc = await ClientProfile.findById(id);
      if (!doc) return next(new AppError('Client not found', 404));
      doc.set(updatePayload);
      await doc.save();
      return sendSuccess(res, 200, doc.toObject());
    }

    const updated = await ClientProfile.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true, lean: true }
    );

    if (!updated) {
      return next(new AppError('Client not found', 404));
    }

    return sendSuccess(res, 200, updated);
  } catch (err) {
    next(err);
  }
});

// Soft delete client profile and associated user atomically
exports.deleteClientById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid client id', 400));
  }

  const session = await mongoose.startSession();
  
  try {
    await session.withTransaction(async () => {
      // Find client (including soft-deleted ones for this operation)
      const client = await ClientProfile.findOne({ _id: id })
        .select('+isDeleted')
        .session(session);
      
      if (!client) {
        throw new AppError('Client not found', 404);
      }

      // Check if already soft-deleted
      if (client.isDeleted) {
        throw new AppError('Client profile is already deleted', 400);
      }

      const userId = client.user;
      const adminId = req.user?._id;
      const now = new Date();

      // Soft delete client profile (mark as deleted, don't actually delete)
      await ClientProfile.updateOne(
        { _id: id },
        { 
          $set: { 
            isDeleted: true, 
            deletedAt: now, 
            deletedBy: adminId,
            lastModifiedBy: adminId,
            lastModifiedAt: now
          } 
        }
      ).session(session);

      // Soft delete associated user account (set active to false)
      // This prevents the user from logging in while preserving data
      if (userId) {
        const User = require('../../models/user-model');
        const userExists = await User.findById(userId).session(session);
        
        if (userExists) {
          // Set user as inactive (soft delete via active flag)
          // Query middleware will exclude inactive users from queries
          await User.updateOne(
            { _id: userId },
            { $set: { active: false } }
          ).session(session);
        }
      }
    });

    return sendSuccess(res, 200, null, null, 'Client profile and user account have been soft-deleted successfully');
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    next(err);
  } finally {
    await session.endSession();
  }
});

// Reactivate deleted client profile and associated user atomically
exports.reactivateClientById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid client id', 400));
  }

  const session = await mongoose.startSession();
  
  try {
    let reactivatedProfile;
    
    await session.withTransaction(async () => {
      // Find client (including soft-deleted ones)
      const client = await ClientProfile.findOne({ _id: id })
        .select('+isDeleted +deletedAt +deletedBy')
        .session(session);
      
      if (!client) {
        throw new AppError('Client not found', 404);
      }

      // Check if profile is actually deleted
      if (!client.isDeleted) {
        throw new AppError('Client profile is not deleted', 400);
      }

      const userId = client.user;
      const adminId = req.user?._id;
      const now = new Date();

      // Determine appropriate status after reactivation
      // If profile was complete before deletion, set to 'unverified' to require admin re-verification
      // If profile was incomplete, set back to 'draft' to allow completion
      const completeness = client.profileCompleteness?.percentage || 0;
      const newStatus = completeness === 100 ? 'unverified' : 'draft';

      // Reactivate client profile (unmark deleted, reset status appropriately)
      const updateData = {
        isDeleted: false,
        lastModifiedBy: adminId,
        lastModifiedAt: now,
        status: newStatus,
        // Clear deletion tracking fields
        $unset: {
          deletedAt: '',
          deletedBy: ''
        }
      };

      // If setting to unverified, clear previous verification/rejection fields
      if (newStatus === 'unverified') {
        updateData.$unset.verifiedBy = '';
        updateData.$unset.verifiedAt = '';
        updateData.$unset.rejectedBy = '';
        updateData.$unset.rejectedAt = '';
        updateData.$unset.rejectionReason = '';
        updateData.$unset.activationDate = '';
      }

      await ClientProfile.updateOne(
        { _id: id },
        updateData
      ).session(session);

      // Reactivate associated user account (set active to true)
      if (userId) {
        const User = require('../../models/user-model');
        const userExists = await User.findById(userId).session(session);
        
        if (userExists) {
          await User.updateOne(
            { _id: userId },
            { $set: { active: true } }
          ).session(session);
        }
      }

      // Fetch updated profile for response
      reactivatedProfile = await ClientProfile.findById(id).session(session).lean();
    });

    return sendSuccess(
      res, 
      200, 
      reactivatedProfile, 
      null, 
      `Client profile reactivated successfully. Status set to '${reactivatedProfile.status}'. ${reactivatedProfile.status === 'unverified' ? 'Profile requires re-verification before activation.' : 'Client can continue completing their profile.'}`
    );
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    next(err);
  } finally {
    await session.endSession();
  }
});

// Bulk status update for multiple clients (production-ready batch operation)
exports.bulkUpdateClientStatus = asyncHandler(async (req, res, next) => {
  try {
    const { clientIds, status, rejectionReason } = req.body;
    
    // Validation
    if (!Array.isArray(clientIds) || clientIds.length === 0) {
      return next(new AppError('clientIds must be a non-empty array', 400));
    }
    
    if (clientIds.length > 100) {
      return next(new AppError('Cannot update more than 100 clients at once', 400));
    }
    
    const validStatuses = ['draft', 'unverified', 'submitted', 'verified', 'rejected', 'active'];
    if (!status || !validStatuses.includes(status)) {
      return next(new AppError(`Invalid status. Must be one of: ${validStatuses.join(', ')}`, 400));
    }
    
    if (status === 'rejected' && !rejectionReason) {
      return next(new AppError('rejectionReason is required when status is rejected', 400));
    }
    
    // Validate all IDs
    const invalidIds = clientIds.filter(id => !mongoose.Types.ObjectId.isValid(id));
    if (invalidIds.length > 0) {
      return next(new AppError(`Invalid client IDs: ${invalidIds.join(', ')}`, 400));
    }
    
    const adminId = req.user?._id;
    const now = new Date();
    const results = {
      updated: [],
      failed: [],
      skipped: []
    };
    
    // Process each client individually for proper validation and audit trail
    for (const id of clientIds) {
      try {
        const client = await ClientProfile.findById(id);
        
        if (!client) {
          results.failed.push({ id, reason: 'Client not found' });
          continue;
        }
        
        // Skip if already in target status
        if (client.status === status) {
          results.skipped.push({ id, reason: `Already in ${status} status` });
          continue;
        }
        
        // Use model method to ensure proper audit trail
        const oldStatus = client.status;
        client.updateStatus(status, adminId, rejectionReason);
        await client.save();

        results.updated.push({ id, oldStatus, newStatus: status });
      } catch (error) {
        results.failed.push({ id, reason: error.message });
      }
    }
    
    return sendSuccess(res, 200, results, {
      totalRequested: clientIds.length,
      totalUpdated: results.updated.length,
      totalFailed: results.failed.length,
      totalSkipped: results.skipped.length
    }, `Bulk status update completed. ${results.updated.length} clients updated to ${status}`);
  } catch (err) {
    next(err);
  }
});

// CSV export: streams filtered clients using same logic as getClients
exports.exportClients = asyncHandler(async (req, res, next) => {
  try {
    // Reuse filters
    const { isValid, errors } = validateDateRange(req.query.startDate, req.query.endDate);
    if (!isValid) {
      return next(new AppError(errors.join(', '), 400));
    }

    const { filter: baseFilter } = getFilterAndWarnings(req.query, CLIENT_FILTER_CONFIG);
    const queryFilter = { ...baseFilter };
    if (req.query.includeDeleted === 'true') {
      // no filter on isDeleted
    } else {
      queryFilter.isDeleted = { $ne: true };
    }

    // Set headers for CSV
    const filename = `clients_export_${Date.now()}.csv`;
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    // CSV header
    const header = [
      'id','user','accountType','organizationName','ndisNumber','status','suburb','state','postcode','supportCategories','createdAt','updatedAt'
    ].join(',') + '\n';
    res.write(header);

    // Projection for export
    const projection = {
      _id: 1,
      user: 1,
      accountType: 1,
      organizationName: 1,
      ndisNumber: 1,
      status: 1,
      'address.suburb': 1,
      'address.state': 1,
      'address.postcode': 1,
      'preferences.supportCategories': 1,
      createdAt: 1,
      updatedAt: 1
    };

    const cursor = ClientProfile.find(queryFilter)
      .select(projection)
      .sort({ createdAt: -1 })
      .lean({ autopopulate: false })
      .cursor();

    cursor.on('data', (doc) => {
      const row = [
        doc._id,
        doc.user || '',
        doc.accountType || '',
        safeCsv(doc.organizationName),
        safeCsv(doc.ndisNumber),
        doc.status || '',
        safeCsv(doc.address?.suburb),
        safeCsv(doc.address?.state),
        safeCsv(doc.address?.postcode),
        safeCsv(Array.isArray(doc.preferences?.supportCategories) ? doc.preferences.supportCategories.join('|') : ''),
        doc.createdAt ? new Date(doc.createdAt).toISOString() : '',
        doc.updatedAt ? new Date(doc.updatedAt).toISOString() : ''
      ].map(csvCell).join(',') + '\n';
      res.write(row);
    });

    cursor.on('end', () => res.end());
    cursor.on('error', (err) => next(err));
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/v1/admin/client/:id/documents/:documentId/verify
 * Body: { verified: boolean, notes? }
 */
exports.verifyClientDocument = asyncHandler(async (req, res, next) => {
  const { id, documentId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(documentId)) {
    return next(new AppError('Invalid client or document id', 400));
  }

  const verified = req.body.verified !== false;
  const profile = await ClientProfile.findById(id);
  if (!profile) return next(new AppError('Client not found', 404));

  const doc = profile.documents?.id(documentId);
  if (!doc) return next(new AppError('Document not found', 404));

  const previous = { verified: doc.verified, verifiedAt: doc.verifiedAt };
  doc.verified = verified;
  doc.verifiedBy = verified ? req.user._id : undefined;
  doc.verifiedAt = verified ? new Date() : undefined;
  if (req.body.notes !== undefined) doc.notes = String(req.body.notes || '').trim();

  profile.changeHistory = profile.changeHistory || [];
  profile.changeHistory.push({
    field: `documents.${documentId}.verified`,
    oldValue: previous.verified,
    newValue: verified,
    changedBy: req.user._id,
    changedAt: new Date(),
    changeType: 'status_change',
    reason: 'admin_document_verify',
  });
  if (profile.changeHistory.length > 100) {
    profile.changeHistory = profile.changeHistory.slice(-100);
  }
  profile.lastModifiedBy = req.user._id;
  profile.lastModifiedAt = new Date();
  await profile.save();

  return sendSuccess(res, 200, { document: doc }, null, verified ? 'Document verified' : 'Document unmarked');
});

// Helpers for CSV encoding
function csvCell(value) {
  const v = value === undefined || value === null ? '' : String(value);
  // escape quotes
  const escaped = v.replace(/"/g, '""');
  // wrap in quotes if contains comma, newline, or quote
  return /[",\n]/.test(escaped) ? `"${escaped}"` : escaped;
}

function safeCsv(value) {
  return value === undefined || value === null ? '' : value;
}