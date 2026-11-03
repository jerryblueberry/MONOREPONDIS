const asyncHandler = require('express-async-handler');
const { ReferenceCheckManager } = require('../helpers/worker-reference-helper');
const WorkerReference = require('../models/worker-reference-model');
const WorkerProfile = require('../models/worker-profile-model');
const mongoose = require('mongoose');
const referenceListCache = require('../utils/referenceListCache');

/**
 * Sync references from a worker profile to the WorkerReference collection
 * @route POST /api/references/sync
 * @access Protected
 */
exports.syncReferences = asyncHandler(async (req, res) => {
  let workerProfile = req.body.workerProfile;
  const { workerProfileId, questionnaireId } = req.body;
  if (!workerProfile && workerProfileId) {
    workerProfile = await WorkerProfile.findOne({user:workerProfileId}).populate('user');
    if (!workerProfile) {
      return res.status(404).json({ message: 'Worker profile not found.' });
    }
  }
  if (!workerProfile) {
    return res.status(400).json({ message: 'workerProfile (object or workerProfileId) is required.' });
  }
  if (!workerProfile.references || workerProfile.references.length === 0) {
    return res.status(400).json({ message: 'No references found in worker profile.' });
  }
  
  // questionnaireId is now optional - will use default if not provided
  let questionnaireObjectId = null;
  if (questionnaireId) {
    if (!mongoose.Types.ObjectId.isValid(questionnaireId)) {
      return res.status(400).json({ message: 'Invalid questionnaireId format.' });
    }
    questionnaireObjectId = new mongoose.Types.ObjectId(questionnaireId);
  }
  
  const references = await ReferenceCheckManager.syncReferencesFromProfile(workerProfile, questionnaireObjectId);
  res.status(200).json({ 
    success: true,
    message: `Successfully synced ${references.length} reference(s)`,
    references 
  });
});

/**
 * Send a reference check email to a specific reference
 * @route POST /api/references/:id/send-email
 * @access Protected
 */
exports.sendReferenceEmail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!id) return res.status(400).json({ message: 'Reference ID required.' });
  try {
    const reference = await ReferenceCheckManager.sendReferenceCheckEmail(id);
    res.status(200).json({ message: 'Reference check email sent.', reference });
  } catch (err) {
    console.error('Error in sendReferenceEmail:', err);
    res.status(500).json({ message: err.message || 'Failed to send reference check email.' });
  }
});

/**
 * Submit a reference check response (by the reference, using the token)
 * @route POST /api/references/respond/:token
 * @access Public (token-based)
 */
exports.submitReferenceResponse = asyncHandler(async (req, res) => {
  const { token } = req.params;
  const { responses } = req.body;
  if (!token || !responses) return res.status(400).json({ message: 'Token and responses required.' });
  const reference = await ReferenceCheckManager.processReferenceResponse(token, responses);
  res.status(200).json({ message: 'Reference response submitted.', reference });
});

/**
 * Get all reference checks for a worker (for dashboard/stats)
 * @route GET /api/references/worker/:workerId
 * @access Protected
 */
exports.getWorkerReferences = asyncHandler(async (req, res) => {
  const { workerId } = req.params;
  if (!workerId) return res.status(400).json({ message: 'workerId required.' });
  const stats = await ReferenceCheckManager.getWorkerReferenceStats(workerId);
  res.status(200).json(stats);
});

/**
 * Get a single reference check by ID
 * @route GET /api/references/:id
 * @access Protected
 */
exports.getReferenceById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const reference = await WorkerReference.findById(id)
    .populate('worker questionnaire');
  if (!reference) return res.status(404).json({ message: 'Reference not found.' });
  res.status(200).json(reference);
});

/**
 * Get a single reference check by token
 * @route GET /api/references/respond/:token
 * @access Public
 */
exports.getReferenceByToken = asyncHandler(async (req, res) => {
  const { token } = req.params;
  
  // First check if reference exists at all
  const reference = await WorkerReference.findOne({ verificationToken: token })
    .populate('worker questionnaire');
  
  if (!reference) {
    return res.status(404).json({ 
      message: 'Reference not found. The link may be invalid.' 
    });
  }
  
  // Check if token has expired
  if (reference.verificationTokenExpires && reference.verificationTokenExpires < new Date()) {
    return res.status(400).json({ 
      message: 'This reference link has expired. Please contact the administrator for a new link.',
      expired: true
    });
  }
  
  // Check if already completed
  if (reference.status === 'Completed') {
    return res.status(400).json({
      message: 'This reference check has already been completed. Thank you!',
      completed: true
    });
  }
  
  res.status(200).json({ reference });
});

/**
 * Lightweight overview for dashboard
 * @route GET /api/references/overview
 * @access Protected
 */
exports.getOverview = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  // Aggregate status counts and fetch recent references for this worker
  const [statusAgg, recent] = await Promise.all([
    WorkerReference.aggregate([
      { $match: { worker: new mongoose.Types.ObjectId(userId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    WorkerReference.find({ worker: userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('referenceInfo.name referenceInfo.company referenceInfo.email status progress.percentageComplete createdAt emailTracking')
      .lean()
  ]);

  const stats = statusAgg.reduce((acc, curr) => {
    acc[curr._id] = curr.count;
    return acc;
  }, {});

  res.status(200).json({
    stats: {
      total: Object.values(stats).reduce((a, b) => a + b, 0) || 0,
      completed: stats.Completed || 0,
      pending: stats.Pending || 0,
      inProgress: stats.InProgress || 0,
      rejected: stats.Rejected || 0
    },
    recent: recent.map(r => ({
      name: r.referenceInfo?.name,
      company: r.referenceInfo?.company || r.referenceInfo?.companyName,
      companyName: r.referenceInfo?.company || r.referenceInfo?.companyName,
      email: r.referenceInfo?.email,
      status: r.status,
      progress: r.progress?.percentageComplete || 0,
      createdAt: r.createdAt,
      emailTracking: r.emailTracking || {}
    }))
  });
});

/**
 * Get all reference checks with filtering, pagination, and search.
 * Reading the list does not sync worker profiles. Profile saves already sync,
 * and POST /references/sync remains for a manual catch-up. Pass autoSync=true
 * to run that catch-up on this request.
 * @route GET /api/references
 * @access Protected (Admin)
 */
exports.getAllReferences = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    status,
    workerId,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
    dateFrom,
    dateTo,
    autoSync
  } = req.query;

  if (autoSync === 'true') {
    try {
      const workersWithProfileRefs = await WorkerProfile.find({
        references: { $exists: true, $not: { $size: 0 } },
        user: { $exists: true }
      }).select('user references').populate('user', '_id').limit(10);

      const workerIds = workersWithProfileRefs
        .map(p => p.user?._id)
        .filter(Boolean);

      if (workerIds.length > 0) {
        const existingRefs = await WorkerReference.find({
          worker: { $in: workerIds }
        }).select('worker referenceInfo.email').lean();

        const syncedByWorker = {};
        existingRefs.forEach(ref => {
          const workerId = ref.worker?.toString();
          if (!workerId) return;
          if (!syncedByWorker[workerId]) {
            syncedByWorker[workerId] = new Set();
          }
          if (ref.referenceInfo?.email) {
            syncedByWorker[workerId].add(ref.referenceInfo.email.toLowerCase());
          }
        });

        for (const profile of workersWithProfileRefs) {
          if (!profile.user?._id) continue;

          const workerIdStr = profile.user._id.toString();
          const syncedEmails = syncedByWorker[workerIdStr] || new Set();
          const hasUnsynced = profile.references.some(ref =>
            ref.email && !syncedEmails.has(ref.email.toLowerCase())
          );

          if (hasUnsynced) {
            try {
              const fullProfile = await WorkerProfile.findOne({ _id: profile._id })
                .populate('user');
              if (fullProfile) {
                await ReferenceCheckManager.syncReferencesFromProfile(fullProfile, null);
              }
            } catch (error) {
              console.warn(`Failed to sync references for profile ${profile._id}:`, error.message);
            }
          }
        }
      }
    } catch (error) {
      console.warn('Auto-sync warning:', error.message);
    }
  }

  const pageNumber = Math.max(parseInt(page, 10) || 1, 1);
  const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const filter = {};

  if (status) {
    filter.status = status;
  }

  if (workerId && mongoose.Types.ObjectId.isValid(workerId)) {
    filter.worker = new mongoose.Types.ObjectId(workerId);
  }

  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
    if (dateTo) filter.createdAt.$lte = new Date(dateTo);
  }

  if (search) {
    const term = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { 'referenceInfo.name': { $regex: term, $options: 'i' } },
      { 'referenceInfo.email': { $regex: term, $options: 'i' } },
      { 'referenceInfo.company': { $regex: term, $options: 'i' } },
      { 'referenceInfo.position': { $regex: term, $options: 'i' } }
    ];
  }

  const sortFields = {
    createdAt: 'createdAt',
    status: 'status',
    completedAt: 'completedAt',
    updatedAt: 'updatedAt'
  };
  const sortField = sortFields[sortBy] || 'createdAt';
  const sort = { [sortField]: sortOrder === 'asc' ? 1 : -1 };
  const skip = (pageNumber - 1) * pageSize;
  const cacheKey = referenceListCache.keyFrom({
    page: pageNumber,
    limit: pageSize,
    status: status || '',
    workerId: workerId || '',
    search: search || '',
    sortBy: sortField,
    sortOrder: sortOrder === 'asc' ? 'asc' : 'desc',
    dateFrom: dateFrom || '',
    dateTo: dateTo || ''
  });

  if (autoSync !== 'true') {
    const cached = referenceListCache.get(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }
  }

  const cacheStamp = referenceListCache.generation();
  // Slim find + parallel count avoids sorting full docs (responses, notes, etc.) through $facet.
  const [references, total] = await Promise.all([
    WorkerReference.find(filter)
      .select('worker referenceInfo questionnaire status progress emailTracking createdAt')
      .sort(sort)
      .skip(skip)
      .limit(pageSize)
      .populate('worker', 'firstName lastName email profilePicture')
      .populate('questionnaire', 'name description')
      .lean(),
    WorkerReference.countDocuments(filter)
  ]);
  const totalPages = Math.ceil(total / pageSize);
  const payload = {
    success: true,
    data: {
      references,
      total,
      currentPage: pageNumber,
      totalPages,
      hasNextPage: pageNumber < totalPages,
      hasPrevPage: pageNumber > 1
    }
  };

  if (autoSync !== 'true') {
    referenceListCache.set(cacheKey, payload, cacheStamp);
  }

  res.status(200).json(payload);
});

/**
 * Get reference statistics
 * @route GET /api/references/stats
 * @access Protected (Admin)
 */
exports.getReferenceStats = asyncHandler(async (req, res) => {
  const stats = await WorkerReference.aggregate([
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        avgCompletionTime: { $avg: '$timeSpent' }
      }
    },
    {
      $group: {
        _id: null,
        statusCounts: {
          $push: {
            status: '$_id',
            count: '$count',
            avgCompletionTime: '$avgCompletionTime'
          }
        },
        totalReferences: { $sum: '$count' }
      }
    },
    {
      $addFields: {
        completionRate: {
          $multiply: [
            {
              $divide: [
                {
                  $arrayElemAt: [
                    {
                      $map: {
                        input: '$statusCounts',
                        as: 'status',
                        in: {
                          $cond: [
                            { $eq: ['$$status.status', 'Completed'] },
                            '$$status.count',
                            0
                          ]
                        }
                      }
                    },
                    0
                  ]
                },
                '$totalReferences'
              ]
            },
            100
          ]
        }
      }
    }
  ]);

  const emailStats = await WorkerReference.aggregate([
    {
      $group: {
        _id: null,
        totalEmailsSent: { $sum: '$emailTracking.emailsSent' },
        totalOpened: { $sum: { $cond: ['$emailTracking.opened', 1, 0] } },
        totalClicked: { $sum: { $cond: ['$emailTracking.clicked', 1, 0] } },
        totalBounced: { $sum: { $cond: ['$emailTracking.emailBounced', 1, 0] } }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      ...stats[0],
      emailStats: emailStats[0] || {
        totalEmailsSent: 0,
        totalOpened: 0,
        totalClicked: 0,
        totalBounced: 0
      }
    }
  });
});

/**
 * Get completion statistics
 * @route GET /api/references/completion-stats
 * @access Protected (Admin)
 */
exports.getCompletionStats = asyncHandler(async (req, res) => {
  const { dateFrom, dateTo } = req.query;
  
  const matchStage = {};
  if (dateFrom || dateTo) {
    matchStage.createdAt = {};
    if (dateFrom) matchStage.createdAt.$gte = new Date(dateFrom);
    if (dateTo) matchStage.createdAt.$lte = new Date(dateTo);
  }

  const stats = await WorkerReference.getCompletionStats(matchStage);
  
  res.status(200).json({
    success: true,
    data: stats[0] || { statuses: [], totalReferences: 0 }
  });
});

/**
 * Update reference status
 * @route PUT /api/references/:id/status
 * @access Protected (Admin)
 */
exports.updateReferenceStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, notes } = req.body;

  if (!status) {
    return res.status(400).json({ message: 'Status is required.' });
  }

  const validStatuses = ['Pending', 'EmailSent', 'Viewed', 'InProgress', 'Completed', 'Rejected', 'Expired', 'Bounced'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: 'Invalid status.' });
  }

  const reference = await WorkerReference.findById(id);
  if (!reference) {
    return res.status(404).json({ message: 'Reference not found.' });
  }

  reference.updateStatus(status, notes || '', 'admin');
  await reference.save();
  referenceListCache.clear();

  res.status(200).json({
    success: true,
    message: 'Reference status updated successfully.',
    data: reference
  });
});

/**
 * Add admin note to reference
 * @route POST /api/references/:id/notes
 * @access Protected (Admin)
 */
exports.addAdminNote = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { note, isPrivate = false } = req.body;

  if (!note || note.trim() === '') {
    return res.status(400).json({ message: 'Note is required.' });
  }

  const reference = await WorkerReference.findById(id);
  if (!reference) {
    return res.status(404).json({ message: 'Reference not found.' });
  }

  reference.adminNotes.push({
    note: note.trim(),
    addedBy: req.user.id,
    isPrivate
  });

  await reference.save();

  res.status(200).json({
    success: true,
    message: 'Admin note added successfully.',
    data: reference
  });
});

/**
 * Delete reference
 * @route DELETE /api/references/:id
 * @access Protected (Admin)
 */
exports.deleteReference = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const reference = await WorkerReference.findById(id);
  if (!reference) {
    return res.status(404).json({ message: 'Reference not found.' });
  }

  await WorkerReference.findByIdAndDelete(id);
  referenceListCache.clear();

  res.status(200).json({
    success: true,
    message: 'Reference deleted successfully.'
  });
});

/**
 * Refresh reference token (extend expiration)
 * @route POST /api/references/:id/refresh-token
 * @access Protected (Admin)
 */
exports.refreshReferenceToken = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { daysToExtend = 14 } = req.body; // Default 14 days

  const reference = await WorkerReference.findById(id);
  if (!reference) {
    return res.status(404).json({ message: 'Reference not found.' });
  }

  // Extend the token expiration
  const newExpirationDate = new Date();
  newExpirationDate.setDate(newExpirationDate.getDate() + daysToExtend);
  
  reference.verificationTokenExpires = newExpirationDate;
  await reference.save();

  res.status(200).json({
    success: true,
    message: `Reference token extended by ${daysToExtend} days.`,
    newExpirationDate,
    reference
  });
});

/**
 * Bulk update reference status
 * @route PUT /api/references/bulk/status
 * @access Protected (Admin)
 */
exports.bulkUpdateStatus = asyncHandler(async (req, res) => {
  const { ids, status, notes } = req.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: 'Reference IDs are required.' });
  }

  if (!status) {
    return res.status(400).json({ message: 'Status is required.' });
  }

  const validStatuses = ['Pending', 'EmailSent', 'Viewed', 'InProgress', 'Completed', 'Rejected', 'Expired', 'Bounced'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: 'Invalid status.' });
  }

  const result = await WorkerReference.updateMany(
    { _id: { $in: ids } },
    {
      $set: { status },
      $push: {
        statusHistory: {
          status,
          timestamp: new Date(),
          notes: notes || 'Bulk update',
          triggeredBy: 'admin'
        }
      }
    }
  );
  referenceListCache.clear();

  res.status(200).json({
    success: true,
    message: `${result.modifiedCount} references updated successfully.`,
    data: { modifiedCount: result.modifiedCount }
  });
});

/**
 * Bulk send reference emails
 * @route POST /api/references/bulk/send-emails
 * @access Protected (Admin)
 */
exports.bulkSendEmails = asyncHandler(async (req, res) => {
  const { ids } = req.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ message: 'Reference IDs are required.' });
  }

  const results = [];
  const errors = [];

  for (const id of ids) {
    try {
      const reference = await ReferenceCheckManager.sendReferenceCheckEmail(id);
      results.push({ id, success: true, reference });
    } catch (error) {
      errors.push({ id, success: false, error: error.message });
    }
  }

  res.status(200).json({
    success: true,
    message: `${results.length} emails sent successfully.`,
    data: {
      successful: results,
      failed: errors
    }
  });
});

/**
 * Bulk sync all unsynced references from worker profiles
 * @route POST /api/references/bulk/sync
 * @access Protected (Admin)
 */
exports.bulkSyncReferences = asyncHandler(async (req, res) => {
  const { questionnaireId } = req.body;
  
  try {
    const result = await ReferenceCheckManager.syncAllUnsyncedReferences(questionnaireId || null);
    
    res.status(200).json({
      success: true,
      message: `Sync completed. ${result.totalReferencesSynced} references synced from ${result.totalProfilesProcessed} profiles.`,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to sync references',
      error: error.message
    });
  }
});

/**
 * Export references data
 * @route GET /api/references/export
 * @access Protected (Admin)
 */
exports.exportReferences = asyncHandler(async (req, res) => {
  const { status, search, dateFrom, dateTo } = req.query;

  // Build filter object (same as getAllReferences)
  const filter = {};
  
  if (status) filter.status = status;
  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) filter.createdAt.$gte = new Date(dateFrom);
    if (dateTo) filter.createdAt.$lte = new Date(dateTo);
  }
  
  if (search) {
    filter.$or = [
      { 'referenceInfo.name': { $regex: search, $options: 'i' } },
      { 'referenceInfo.email': { $regex: search, $options: 'i' } },
      { 'referenceInfo.company': { $regex: search, $options: 'i' } },
      { 'referenceInfo.position': { $regex: search, $options: 'i' } }
    ];
  }

  const references = await WorkerReference.find(filter)
    .populate('worker', 'firstName lastName email')
    .populate('questionnaire', 'title')
    .sort({ createdAt: -1 })
    .lean();

  // Convert to CSV format
  const csvHeaders = [
    'Reference Name',
    'Email',
    'Company',
    'Position',
    'Status',
    'Created Date',
    'Completed Date',
    'Progress %',
    'Emails Sent',
    'Email Opened',
    'Email Clicked',
    'Email Bounced'
  ];

  const csvRows = references.map(ref => [
    ref.referenceInfo?.name || '',
    ref.referenceInfo?.email || '',
    ref.referenceInfo?.company || '',
    ref.referenceInfo?.position || '',
    ref.status || '',
    ref.createdAt ? new Date(ref.createdAt).toISOString().split('T')[0] : '',
    ref.completedAt ? new Date(ref.completedAt).toISOString().split('T')[0] : '',
    ref.progress?.percentageComplete || 0,
    ref.emailTracking?.emailsSent || 0,
    ref.emailTracking?.opened ? 'Yes' : 'No',
    ref.emailTracking?.clicked ? 'Yes' : 'No',
    ref.emailTracking?.emailBounced ? 'Yes' : 'No'
  ]);

  const csvContent = [csvHeaders, ...csvRows]
    .map(row => row.map(field => `"${field}"`).join(','))
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=references-export-${new Date().toISOString().split('T')[0]}.csv`);
  res.send(csvContent);
});

//  