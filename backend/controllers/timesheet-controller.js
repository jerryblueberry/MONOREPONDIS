const asyncHandler = require('express-async-handler');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const {validationResult} = require('express-validator');
const mongoose = require('mongoose');
const access = require('../utils/careRecordAccess');
const AuditService = require('../services/auditService');
const TimesheetCompliance = require('../services/timesheetComplianceService');
const CareRecordNotificationService = require('../services/careRecordNotificationService');

//  later split it 
const CSV_EXPORT_LIMIT = 5000;
const CALENDAR_FETCH_LIMIT = 500;

// Helper function to build sort options
const buildSortOptions = (sortParam) => {
  const sortMap = {
    'newest': { createdAt: -1 },
    'oldest': { createdAt: 1 },
    'hours-desc': { totalHours: -1 },
    'hours-asc': { totalHours: 1 },
    'date-desc': { clockIn: -1 },
    'date-asc': { clockIn: 1 },
    'status': { status: 1, createdAt: -1 },
    'client': { clientName: 1, clockIn: -1 },
    'updated': { updatedAt: -1 },
    'pay-desc': { totalPay: -1 },
    'pay-asc': { totalPay: 1 }
  };
  
  return sortMap[sortParam] || { createdAt: -1 };
};


// Helper function to get pagination options
const getPaginationOptions = (query) => {
  const page = parseInt(query.page) || 1;
  const rawLimit = parseInt(query.limit) || 10;
  const limit = Math.min(Math.max(rawLimit, 1), CALENDAR_FETCH_LIMIT);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

/** Inclusive end-of-day when the client sends a date-only string (YYYY-MM-DD). */
const parseEndOfRange = (endDate) => {
  if (!endDate) return null;
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return null;
  if (String(endDate).length <= 10) {
    end.setHours(23, 59, 59, 999);
  }
  return end;
};

const applyClockInDateRange = (filterQuery, startDate, endDate) => {
  if (!startDate && !endDate) return filterQuery;
  filterQuery.clockIn = filterQuery.clockIn || {};
  if (startDate) {
    const start = new Date(startDate);
    if (!Number.isNaN(start.getTime())) filterQuery.clockIn.$gte = start;
  }
  if (endDate) {
    const end = parseEndOfRange(endDate);
    if (end) filterQuery.clockIn.$lte = end;
  }
  return filterQuery;
};

const wantsCsv = (query) => {
  const format = String(query?.format || '').toLowerCase();
  return format === 'csv' || format === 'text/csv';
};

const csvEscape = (value) => {
  if (value == null) return '';
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
};

const personLabel = (person) => {
  if (!person) return '';
  if (typeof person === 'string') return person;
  const first = person.firstName || '';
  const last = person.lastName || '';
  return `${first} ${last}`.trim() || person.email || '';
};

const timesheetCsvRows = (rows) => {
  const header = [
    'id',
    'worker',
    'client',
    'clockIn',
    'clockOut',
    'hours',
    'pay',
    'workType',
    'status',
    'billable',
    'acknowledged',
    'noteStatuses',
    'complianceReady',
  ];
  const lines = [header.join(',')];
  for (const row of rows) {
    const worker =
      personLabel(Array.isArray(row.worker) ? row.worker[0] : row.worker) ||
      personLabel(row.workerId);
    const notes = row.progressNotes || row.progressNoteRefs || [];
    const noteStatuses = notes.map((n) => n.status).filter(Boolean).join('|');
    const acknowledged = Boolean(
      row.participantAcknowledgement?.signedAt || row.clientAcknowledgement?.acknowledgedAt,
    );
    lines.push(
      [
        row._id,
        worker,
        row.clientName || '',
        row.clockIn ? new Date(row.clockIn).toISOString() : '',
        row.clockOut ? new Date(row.clockOut).toISOString() : '',
        row.totalHours ?? '',
        row.totalPay ?? '',
        row.workType || '',
        row.status || '',
        row.billable == null ? '' : String(Boolean(row.billable)),
        acknowledged ? 'true' : 'false',
        noteStatuses,
        row.compliance?.readyForApproval == null
          ? ''
          : String(Boolean(row.compliance.readyForApproval)),
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  return `${lines.join('\n')}\n`;
};

const sendTimesheetCsv = (res, rows, filename = 'timesheets.csv') => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(timesheetCsvRows(rows));
};

// Helper function to build filter query
const buildFilterQuery = (query, allowedFilters) => {
  const filterQuery = {};
  
  Object.keys(allowedFilters).forEach(key => {
    if (key === 'dateRange' || key === 'startDate' || key === 'endDate') return;
    if (query[key] == null || query[key] === '') return;

    const filterType = allowedFilters[key];
      
      switch (filterType) {
        case 'ObjectId':
          if (mongoose.Types.ObjectId.isValid(query[key])) {
            filterQuery[key] = new mongoose.Types.ObjectId(query[key]);
          }
          break;
        case 'string':
          filterQuery[key] = { $regex: query[key], $options: 'i' };
          break;
        case 'exact':
          filterQuery[key] = query[key];
          break;
        case 'boolean':
          filterQuery[key] = query[key] === 'true';
          break;
        case 'array':
          if (Array.isArray(query[key])) {
            filterQuery[key] = { $in: query[key] };
          }
          break;
        default:
          filterQuery[key] = query[key];
      }
  });

  applyClockInDateRange(filterQuery, query.startDate, query.endDate);
  return filterQuery;
};

// Helper function to process breakdown data
const processBreakdown = (array) => {
  const breakdown = {};
  if (array && array.length) {
    array.forEach(item => {
      breakdown[item] = (breakdown[item] || 0) + 1;
    });
  }
  return breakdown;
};

// Helper function to process status counts
const processStatusCounts = (statusCounts) => {
  const counts = {};
  if (statusCounts && statusCounts.length) {
    statusCounts.forEach(item => {
      counts[item.status] = (counts[item.status] || 0) + 1;
    });
  }
  return counts;
};
//  create New Timesheet
exports.createTimesheet = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const subjectFields = await TimesheetCompliance.bindSubjectFields(req.body, {
    requireConsent: true,
  });

  if (!subjectFields.clientId && !subjectFields.clientName) {
    return res.status(400).json({
      success: false,
      message: 'clientId (preferred) or clientName is required',
      code: 'VALIDATION_FAILED',
    });
  }

  const timesheetData = {
    ...req.body,
    ...subjectFields,
    workerId: req.user._id,
    createdBy: req.user._id,
  };

  const session = await mongoose.startSession();
  let timesheet;
  try {
    await session.withTransaction(async () => {
      const [created] = await Timesheet.create([timesheetData], { session });
      timesheet = created;
      await AuditService.logTimesheetAction({
        entityId: created._id,
        action: 'created',
        createdBy: req.user._id,
        subjectUserId: created.workerId,
        description: `Timesheet ${created._id} created`,
        changes: {
          clientId: created.clientId,
          ndisNumber: created.ndisNumber,
          workType: created.workType,
        },
        session,
        failClosed: true,
      });
    });
  } finally {
    session.endSession();
  }

  await timesheet.populate(['workerId', 'createdBy', 'clientId']);

  res.status(201).json({
    success: true,
    timesheet,
    message: 'Timesheet created successfully',
  });
});


//  Get All Timesheets for the admin for now 
exports.getTimesheets = asyncHandler(async (req, res, next) => {
  if (!access.canApproveTimesheet(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Only admins can list all timesheets',
      code: 'NOT_AUTHORIZED',
    });
  }

  const { page, limit, skip } = getPaginationOptions(req.query);
  const csv = wantsCsv(req.query);
  
  // Build dynamic filter query (startDate/endDate applied inside buildFilterQuery)
  const filterQuery = buildFilterQuery(req.query, {
    workerId: 'ObjectId',
    clientName: 'string',
    status: 'exact',
    workType: 'exact',
    tags: 'array',
    billable: 'boolean'
  });

  // Advanced sorting
  const sortOptions = buildSortOptions(req.query.sort);
  const dataLimit = csv ? CSV_EXPORT_LIMIT : limit;
  const dataSkip = csv ? 0 : skip;

  // Execute query with aggregation for better performance
  const pipeline = [
    { $match: filterQuery },
    {
      $lookup: {
        from: 'users',
        localField: 'workerId',
        foreignField: '_id',
        as: 'worker',
        pipeline: [{ $project: { firstName: 1, lastName: 1, email: 1, avatar: 1 } }],
      },
    },
    {
      $lookup: {
        from: 'progressnotes',
        localField: '_id',
        foreignField: 'timesheetId',
        as: 'progressNoteRefs',
        pipeline: [
          { $match: { discardedAt: null, archivedAt: null } },
          {
            $project: {
              status: 1,
              submittedAt: 1,
              lockedAt: 1,
              createdAt: 1,
              isLateEntry: 1,
            },
          },
        ],
      },
    },
    { $sort: sortOptions },
    {
      $facet: {
        data: [{ $skip: dataSkip }, { $limit: dataLimit }],
        totalCount: [{ $count: 'count' }],
        analytics: csv
          ? []
          : [
              {
                $group: {
                  _id: null,
                  totalHours: { $sum: '$totalHours' },
                  totalPay: { $sum: '$totalPay' },
                  avgHours: { $avg: '$totalHours' },
                  statusCounts: {
                    $push: {
                      status: '$status',
                      count: 1,
                    },
                  },
                },
              },
            ],
      },
    },
  ];

  const [result] = await Timesheet.aggregate(pipeline);
  const total = result.totalCount[0]?.count || 0;
  const analytics = result.analytics[0] || {};

  const timesheets = (result.data || []).map((row) => {
    const notes = row.progressNoteRefs || [];
    const compliance = TimesheetCompliance.toListFlags(
      TimesheetCompliance.computeComplianceState(row, notes),
    );
    const { progressNoteRefs, ...rest } = row;
    return {
      ...rest,
      progressNotes: notes,
      compliance,
    };
  });

  if (csv) {
    return sendTimesheetCsv(res, timesheets, `timesheets_${Date.now()}.csv`);
  }

  res.json({
    success: true,
    message: 'Timesheets retrieved successfully',
    data: {
      timesheets,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total,
        limit,
      },
      analytics: {
        totalHours: analytics.totalHours || 0,
        totalPay: analytics.totalPay || 0,
        avgHours: analytics.avgHours || 0,
        statusBreakdown: processStatusCounts(analytics.statusCounts),
      },
    },
  });
});

//  get my timesheets
// Get worker's own timesheets
exports.getMyTimesheets = asyncHandler(async (req, res, next) => {
  const { page, limit, skip } = getPaginationOptions(req.query);
  const { status, startDate, endDate, workType, clientName, completed } = req.query;
  const csv = wantsCsv(req.query);

  const filterQuery = { workerId: req.user._id };
  
  if (status) filterQuery.status = status;
  if (workType) filterQuery.workType = workType;
  if (clientName) filterQuery.clientName = { $regex: clientName, $options: 'i' };
  if (completed === 'true') filterQuery.clockOut = { $ne: null };
  if (completed === 'false') filterQuery.clockOut = null;
  applyClockInDateRange(filterQuery, startDate, endDate);

  const sortOptions = buildSortOptions(req.query.sort);
  const dataLimit = csv ? CSV_EXPORT_LIMIT : limit;
  const dataSkip = csv ? 0 : skip;

  const [timesheetsRaw, total, analyticsAgg] = await Promise.all([
    Timesheet.find(filterQuery)
      .populate('workerId', 'firstName lastName email avatar')
      .populate('createdBy', 'firstName lastName email')
      .populate('updatedBy', 'firstName lastName email')
      .populate('approvedBy', 'firstName lastName email')
      .populate({
        path: 'progressNotes',
        select: 'status createdAt submittedAt lockedAt isLateEntry',
      })
      .sort(sortOptions)
      .skip(dataSkip)
      .limit(dataLimit),
    Timesheet.countDocuments(filterQuery),
    csv
      ? Promise.resolve([])
      : Timesheet.aggregate([
          { $match: filterQuery },
          {
            $group: {
              _id: null,
              totalHours: { $sum: '$totalHours' },
              totalPay: { $sum: '$totalPay' },
              avgHours: { $avg: '$totalHours' },
              statusCounts: { $push: { status: '$status', count: 1 } },
            },
          },
        ]),
  ]);

  const analytics = analyticsAgg[0] || {};

  const timesheets = timesheetsRaw.map((doc) => {
    const row = doc.toObject({ virtuals: true });
    row.compliance = TimesheetCompliance.toListFlags(
      TimesheetCompliance.computeComplianceState(row, row.progressNotes || []),
    );
    return row;
  });

  if (csv) {
    return sendTimesheetCsv(res, timesheets, `my-timesheets_${Date.now()}.csv`);
  }

  res.json({
    success: true,
    message: 'My timesheets retrieved successfully',
    data: {
      timesheets,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total,
        limit
      },
      analytics: {
        totalHours: analytics.totalHours || 0,
        totalPay: analytics.totalPay || 0,
        avgHours: analytics.avgHours || 0,
        statusBreakdown: processStatusCounts(analytics.statusCounts),
      },
    }
  });
});

// Lightweight overview for dashboard
exports.getOverview = asyncHandler(async (req, res, next) => {
  const userId = req.user._id;

  const [statsAgg, recent] = await Promise.all([
    Timesheet.aggregate([
      { $match: { workerId: new mongoose.Types.ObjectId(userId) } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    Timesheet.find({ workerId: userId })
      .sort({ clockIn: -1 })
      .limit(5)
      .select('clientName status totalHours totalPay clockIn createdAt')
      .lean()
  ]);

  const stats = statsAgg.reduce((acc, curr) => {
    acc[curr._id] = curr.count;
    return acc;
  }, {});

  res.json({
    stats: {
      approved: stats.approved || stats.Approved || 0,
      submitted: stats.submitted || stats.Submitted || 0,
      pending_review: stats.pending_review || stats.Pending_review || stats.Pending || 0,
      draft: stats.draft || stats.Draft || 0
    },
    recent: recent.map(t => ({
      clientName: t.clientName,
      status: t.status,
      totalHours: t.totalHours || 0,
      totalPay: t.totalPay || 0,
      clockIn: t.clockIn,
      createdAt: t.createdAt
    }))
  });
});
// Clock in functionality
exports.clockIn = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { location, workType, clockIn, clientId, jobId, supportCategory, supportItemCode, clientName } =
    req.body;

  const activeTimesheet = await Timesheet.findOne({
    workerId: req.user._id,
    clockOut: null,
  });

  if (activeTimesheet) {
    return res.status(400).json({
      success: false,
      message: 'You already have an active timesheet. Please clock out first.',
    });
  }

  const subjectFields = await TimesheetCompliance.bindSubjectFields(
    { clientId, jobId, supportCategory, supportItemCode, clientName },
    { requireConsent: true },
  );

  if (!subjectFields.clientId && !subjectFields.clientName) {
    return res.status(400).json({
      success: false,
      message: 'Select a client (clientId) or provide clientName',
      code: 'VALIDATION_FAILED',
    });
  }

  const session = await mongoose.startSession();
  let timesheet;
  try {
    await session.withTransaction(async () => {
      const [created] = await Timesheet.create(
        [
          {
            workerId: req.user.id,
            ...subjectFields,
            clockIn: clockIn ? new Date(clockIn) : new Date(),
            location,
            workType,
            createdBy: req.user.id,
          },
        ],
        { session },
      );
      timesheet = created;
      await AuditService.logTimesheetAction({
        entityId: created._id,
        action: 'created',
        createdBy: req.user.id,
        subjectUserId: created.workerId,
        description: `Timesheet ${created._id} clock-in`,
        changes: {
          clientId: created.clientId,
          ndisNumber: created.ndisNumber,
          workType: created.workType,
        },
        session,
        failClosed: true,
      });
    });
  } finally {
    session.endSession();
  }

  await timesheet.populate('workerId', 'firstName lastName email avatar');
  await timesheet.populate('clientId', 'firstName lastName email');

  res.status(201).json({
    success: true,
    message: 'Clocked in successfully',
    timesheet,
  });
});

// Clock out functionality
exports.clockOut = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { timesheetId, notes, breaks, clockOut } = req.body;
  
  const timesheet = await Timesheet.findOne({
    _id: timesheetId,
    workerId: req.user.id,
    clockOut: null
  });

  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Active timesheet not found'
    });
  }

  timesheet.clockOut = clockOut ? new Date(clockOut) : new Date();

  if (timesheet.clockIn && timesheet.clockOut <= timesheet.clockIn) {
    return res.status(400).json({
      success: false,
      message: 'Clock out must be after clock in'
    });
  }
  if (notes) timesheet.notes = notes;
  if (breaks) timesheet.breaks = breaks;
  timesheet.updatedBy = req.user.id;
  
  await timesheet.save(); // Pre-save middleware will calculate hours and pay

  try {
    await AuditService.logTimesheetAction({
      entityId: timesheet._id,
      action: 'updated',
      createdBy: req.user.id,
      subjectUserId: timesheet.workerId,
      description: `Timesheet ${timesheet._id} clocked out`,
      changes: {
        clockOut: timesheet.clockOut,
        totalHours: timesheet.totalHours,
        breakCount: Array.isArray(timesheet.breaks) ? timesheet.breaks.length : 0,
      },
      failClosed: true,
    });
  } catch (auditError) {
    return next(auditError);
  }

  res.json({
    success: true,
    message: 'Clocked out successfully',
    timesheet
  });
});

// Get current active timesheet
exports.getActiveTimesheet = asyncHandler(async (req, res, next) => {
  const activeTimesheet = await Timesheet.findOne({
    workerId: req.user.id,
    clockOut: null
  }).populate('workerId', 'firstName lastName email avatar');

  res.json({
    success: true,
    message: 'Active timesheet retrieved',
    activeTimesheet
  });
});

// Submit timesheet for approval (draft | returned → submitted)
exports.submitTimesheet = asyncHandler(async (req, res, next) => {
  const timesheet = await Timesheet.findById(req.params.id);

  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Timesheet not found',
    });
  }

  if (timesheet.workerId.toString() !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to submit this timesheet',
    });
  }

  if (!['draft', 'returned'].includes(timesheet.status)) {
    return res.status(400).json({
      success: false,
      message: 'Only draft or returned timesheets can be submitted',
      code: 'INVALID_TRANSITION',
    });
  }

  if (!timesheet.clockOut) {
    return res.status(400).json({
      success: false,
      message: 'Cannot submit timesheet without clocking out',
    });
  }

  const previousSnapshot = {
    clockIn: timesheet.clockIn,
    clockOut: timesheet.clockOut,
    breaks: timesheet.breaks,
    totalHours: timesheet.totalHours,
    totalPay: timesheet.totalPay,
  };

  try {
    const result = await TimesheetCompliance.submitTimesheetForReview(req.user, timesheet, {
      req,
      previousSnapshot: timesheet.status === 'returned' ? previousSnapshot : null,
    });
    res.json({
      success: true,
      message: 'Timesheet submitted successfully',
      timesheet: result.timesheet,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
      code: error.code,
    });
  }
});




  // Add break to timesheet
exports.addBreak = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { startTime, endTime, reason } = req.body;
  const timesheetId = req.params.id;

  const timesheet = await Timesheet.findById(timesheetId);

  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Timesheet not found'
    });
  }

  if (timesheet.workerId.toString() !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to modify this timesheet'
    });
  }

  const start = new Date(startTime);
  const end = new Date(endTime);
  const duration = Math.round((end - start) / (1000 * 60)); // minutes

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || duration <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Break end must be after break start'
    });
  }

  if (timesheet.clockIn && start < new Date(timesheet.clockIn)) {
    return res.status(400).json({
      success: false,
      message: 'Break must start at or after clock in'
    });
  }

  if (
    timesheet.clockOut
    && new Date(timesheet.clockOut) > new Date(timesheet.clockIn)
    && end > new Date(timesheet.clockOut)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Break must end at or before clock out'
    });
  }

  timesheet.breaks.push({
    startTime: start,
    endTime: end,
    duration,
    reason
  });

  timesheet.updatedBy = req.user.id;
  await timesheet.save();

  try {
    await AuditService.logTimesheetAction({
      entityId: timesheet._id,
      action: 'updated',
      createdBy: req.user.id,
      subjectUserId: timesheet.workerId,
      description: `Break added to timesheet ${timesheet._id}`,
      changes: {
        breakStart: start,
        breakEnd: end,
        breakDurationMinutes: duration,
        reason: reason || '',
        breakCount: Array.isArray(timesheet.breaks) ? timesheet.breaks.length : 0,
      },
      failClosed: true,
    });
  } catch (auditError) {
    return next(auditError);
  }

  res.json({
    success: true,
    message: 'Break added successfully',
    timesheet
  });
});

// Remove break from timesheet
exports.removeBreak = asyncHandler(async (req, res, next) => {
  const { breakId } = req.params;
  const timesheetId = req.params.id;

  const timesheet = await Timesheet.findById(timesheetId);

  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Timesheet not found'
    });
  }

  if (timesheet.workerId.toString() !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to modify this timesheet'
    });
  }

  timesheet.breaks = timesheet.breaks.filter(
    (breakItem) => breakItem._id.toString() !== breakId
  );

  timesheet.updatedBy = req.user.id;
  await timesheet.save();

  res.json({
    success: true,
    message: 'Break removed successfully',
    timesheet
  });
});

// Update an existing timesheet (worker-owned; not approved)
exports.updateTimesheet = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const timesheet = await Timesheet.findById(req.params.id);
  if (!timesheet) {
    return res.status(404).json({ success: false, message: 'Timesheet not found' });
  }

  if (timesheet.workerId.toString() !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Not authorized to update this timesheet' });
  }

  if (['approved', 'rejected'].includes(timesheet.status)) {
    return res.status(400).json({
      success: false,
      message: 'Cannot update approved or rejected timesheet',
      code: 'INVALID_TRANSITION',
    });
  }

  if (req.body.clientId || req.body.jobId) {
    const subjectFields = await TimesheetCompliance.bindSubjectFields(req.body, {
      requireConsent: true,
    });
    Object.assign(timesheet, subjectFields);
  }

  const updatableFields = [
    'clientName',
    'clockIn',
    'clockOut',
    'workType',
    'hourlyRate',
    'notes',
    'billable',
    'tags',
    'supportCategory',
    'supportItemCode',
    'breaks',
  ];
  for (const field of updatableFields) {
    if (req.body[field] !== undefined) {
      if ((field === 'clockIn' || field === 'clockOut') && req.body[field]) {
        timesheet[field] = new Date(req.body[field]);
      } else {
        timesheet[field] = req.body[field];
      }
    }
  }

  const ackCleared = TimesheetCompliance.clearAcknowledgementIfStale(timesheet);
  timesheet.updatedBy = req.user.id;
  await timesheet.save();
  if (ackCleared) {
    await AuditService.logTimesheetAction({
      entityId: timesheet._id,
      action: 'ack_invalidated',
      createdBy: req.user.id,
      subjectUserId: timesheet.workerId,
      description: `Acknowledgement cleared after hours change on ${timesheet._id}`,
      failClosed: false,
    });
  }

  await AuditService.logTimesheetAction({
    entityId: timesheet._id,
    action: 'updated',
    createdBy: req.user.id,
    subjectUserId: timesheet.workerId,
    description: `Timesheet ${timesheet._id} updated`,
    failClosed: true,
  });

  await timesheet.populate('workerId', 'firstName lastName email avatar');
  res.json({ success: true, message: 'Timesheet updated successfully', timesheet });
});

// Soft-discard draft / soft-archive submitted+ (no hard delete)
exports.deleteTimesheet = asyncHandler(async (req, res) => {
  try {
    const result = await TimesheetCompliance.softDeleteTimesheet(req.user, req.params.id);
    res.json({
      success: true,
      message:
        result.mode === 'discarded'
          ? 'Timesheet draft discarded'
          : 'Timesheet archived for retention',
      timesheet: result.timesheet,
    });
  } catch (error) {
    const status = error.statusCode || 500;
    res.status(status).json({
      success: false,
      message: error.message || 'Failed to delete timesheet',
      code: error.code,
    });
  }
});

//  Get timesheets by id & maybe later pass the progress note
exports.getTimesheetById = asyncHandler(async (req, res) => {
  const timesheet = await Timesheet.findById(req.params.id)
    .populate('workerId', 'firstName lastName email')
    .populate('createdBy', 'firstName lastName')
    .populate('updatedBy', 'firstName lastName')
    .populate('approvedBy', 'firstName lastName')
    .populate({
      path: 'progressNotes',
      select: 'status createdAt submittedAt lockedAt isLateEntry title category',
    });

  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Timesheet not found',
      code: 'NOT_FOUND',
    });
  }

  if (!access.canReadTimesheet(req.user, timesheet)) {
    return res.status(403).json({
      success: false,
      message: 'Not authorised to view this timesheet',
      code: 'NOT_AUTHORIZED',
    });
  }

  const row = timesheet.toObject({ virtuals: true });
  row.compliance = TimesheetCompliance.toListFlags(
    TimesheetCompliance.computeComplianceState(row, row.progressNotes || []),
  );

  res.json({
    success: true,
    message: 'Timesheet retrieved successfully',
    data: { timesheet: row },
  });
});

/**
 * Combined activity trail: timesheet + linked progress-note audit events.
 * Worker / client (own) / admin. Used for compliance activity history in UI.
 */
exports.getTimesheetActivity = asyncHandler(async (req, res) => {
  const timesheet = await Timesheet.findById(req.params.id).lean();
  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Timesheet not found',
      code: 'NOT_FOUND',
    });
  }

  if (!access.canReadTimesheet(req.user, timesheet)) {
    return res.status(403).json({
      success: false,
      message: 'Not authorised to view this activity trail',
      code: 'NOT_AUTHORIZED',
    });
  }

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const ProgressNote = require('../models/ProgressNote/progress-note-model');
  const AuditLog = require('../models/AuditLog/audit-log-model');
  const noteIds = await ProgressNote.find({ timesheetId: timesheet._id })
    .select('_id status')
    .lean();

  const noteObjectIds = noteIds.map((n) => n._id);
  const auditMatch = noteObjectIds.length
    ? {
        $or: [
          { entityType: 'Timesheet', entityId: timesheet._id },
          { entityType: 'ProgressNote', entityId: { $in: noteObjectIds } },
        ],
      }
    : { entityType: 'Timesheet', entityId: timesheet._id };

  // One indexed query + limit+1 (no countDocuments / populate) — Atlas RTT was ~1.2s+ with extras.
  const auditRows = await AuditLog.find(auditMatch)
    .select('entityType entityId action description createdAt createdBy')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit + 1)
    .lean();
  const hasMore = auditRows.length > limit;
  const logs = hasMore ? auditRows.slice(0, limit) : auditRows;

  const submittedNotes = noteIds.filter((n) =>
    ['submitted', 'reviewed', 'approved'].includes(n.status)
  ).length;

  const listFlags = TimesheetCompliance.toListFlags(
    TimesheetCompliance.computeComplianceState(timesheet, noteIds),
  );

  res.json({
    success: true,
    data: {
      logs,
      pagination: {
        page,
        limit,
        hasMore,
        total: hasMore ? skip + limit + 1 : skip + logs.length,
        totalPages: hasMore ? page + 1 : page,
      },
      compliance: {
        ...listFlags,
        hasClockOut: Boolean(timesheet.clockOut),
        status: timesheet.status,
        progressNoteCount: noteIds.length,
        submittedProgressNoteCount: submittedNotes,
        participantAcknowledged: Boolean(listFlags?.hasAck),
        canSubmit:
          timesheet.status === 'draft' && Boolean(timesheet.clockOut),
        needsProgressNoteForApproval: !listFlags?.hasLockedNote,
      },
    },
  });
});

/**
 * Client read-only sessions: submitted+ timesheets for clientId (legacy name fallback).
 */
exports.getClientSessions = asyncHandler(async (req, res) => {
  if (!access.isClient(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Only clients can access session history',
      code: 'NOT_AUTHORIZED',
    });
  }

  const { page, limit, skip } = getPaginationOptions(req.query);
  const filterQuery = access.clientTimesheetListFilter(req.user);
  const { status, startDate, endDate, workType } = req.query;
  const csv = wantsCsv(req.query);

  if (
    status &&
    access.CLIENT_VISIBLE_TIMESHEET_STATUSES.includes(String(status))
  ) {
    filterQuery.status = String(status);
  }

  if (
    workType &&
    ['support', 'care', 'administrative', 'training', 'travel', 'other'].includes(String(workType))
  ) {
    filterQuery.workType = String(workType);
  }

  applyClockInDateRange(filterQuery, startDate, endDate);

  const sortOptions = buildSortOptions(req.query.sort || 'date-desc');
  const dataLimit = csv ? CSV_EXPORT_LIMIT : limit;
  const dataSkip = csv ? 0 : skip;

  const ProgressNote = require('../models/ProgressNote/progress-note-model');

  const [timesheetsRaw, total] = await Promise.all([
    Timesheet.find(filterQuery)
      .populate('workerId', 'firstName lastName email')
      .populate('approvedBy', 'firstName lastName email')
      .sort(sortOptions)
      .skip(dataSkip)
      .limit(dataLimit)
      .lean(),
    Timesheet.countDocuments(filterQuery),
  ]);

  const ids = timesheetsRaw.map((t) => t._id);
  const notes = ids.length
    ? await ProgressNote.find({
        timesheetId: { $in: ids },
        status: { $in: [...access.CLIENT_VISIBLE_NOTE_STATUSES] },
        confidentialityLevel: { $in: [...access.CLIENT_VISIBLE_CONFIDENTIALITY] },
      })
        .select('timesheetId status submittedAt correctionRequests category title')
        .lean()
    : [];

  const notesByTs = new Map();
  for (const n of notes) {
    const key = String(n.timesheetId);
    if (!notesByTs.has(key)) notesByTs.set(key, []);
    notesByTs.get(key).push(n);
  }

  const timesheets = timesheetsRaw.map((row) => {
    const linked = notesByTs.get(String(row._id)) || [];
    return {
      ...row,
      progressNotes: linked,
      compliance: TimesheetCompliance.toListFlags(
        TimesheetCompliance.computeComplianceState(row, linked),
      ),
    };
  });

  if (csv) {
    return sendTimesheetCsv(res, timesheets, `sessions_${Date.now()}.csv`);
  }

  res.status(200).json({
    success: true,
    message: 'Sessions fetched',
    data: {
      timesheets,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
});

exports.getMySupportClients = asyncHandler(async (req, res) => {
  const clients = await TimesheetCompliance.listWorkerSupportClients(req.user._id || req.user.id);
  res.status(200).json({
    success: true,
    message: 'Support clients fetched',
    data: { clients },
  });
});

exports.approveTimesheet = asyncHandler(async (req, res) => {
  try {
    const result = await TimesheetCompliance.approveTimesheet(req.user, req.params.id, {
      forceWithoutNote: req.body?.forceWithoutNote === true,
      forceReason: req.body?.forceReason || null,
      dryRun: req.body?.dryRun === true,
      req,
    });
    res.json({
      success: true,
      message: result.dryRun ? 'Approval preflight ok' : 'Timesheet approved successfully',
      timesheet: result.timesheet,
      warnings: result.warnings,
      compliance: result.compliance,
      forced: result.forced,
      dryRun: result.dryRun || false,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
      code: error.code,
      blockers: error.blockers,
      warnings: error.warnings,
    });
  }
});

exports.returnTimesheet = asyncHandler(async (req, res) => {
  try {
    const result = await TimesheetCompliance.returnTimesheet(
      req.user,
      req.params.id,
      req.body?.returnReason || req.body?.rejectionReason,
      { req },
    );
    res.json({
      success: true,
      message: 'Timesheet returned to worker',
      timesheet: result.timesheet,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
      code: error.code,
    });
  }
});

exports.rejectTimesheet = asyncHandler(async (req, res) => {
  try {
    // Default admin reject → return (resubmittable). Pass mode: 'reject' for terminal close.
    const mode = req.body?.mode === 'reject' ? 'reject' : 'return';
    const result = await TimesheetCompliance.rejectTimesheet(
      req.user,
      req.params.id,
      req.body?.rejectionReason,
      {
        req,
        rejectionReasonCode: req.body?.rejectionReasonCode,
        mode,
      },
    );
    res.json({
      success: true,
      message:
        result.timesheet.status === 'returned'
          ? 'Timesheet returned to worker'
          : 'Timesheet rejected successfully',
      timesheet: result.timesheet,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
      code: error.code,
    });
  }
});

exports.bulkApproveTimesheets = asyncHandler(async (req, res) => {
  try {
    const result = await TimesheetCompliance.bulkApproveTimesheets(req.user, req.body?.timesheetIds, {
      forceWithoutNote: req.body?.forceWithoutNote === true,
      forceReason: req.body?.forceReason || null,
      dryRun: req.body?.dryRun === true,
      req,
    });
    res.json({
      success: true,
      ...result,
      results: [
        ...result.approved.map((r) => ({ id: r.id, ok: true, warnings: r.warnings })),
        ...result.forced.map((r) => ({ id: r.id, ok: true, forced: true, warnings: r.warnings })),
        ...result.blocked.map((r) => ({
          id: r.id,
          ok: false,
          blockers: r.blockers,
          message: r.message,
          code: r.code,
        })),
      ],
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
      code: error.code,
    });
  }
});

exports.bulkRejectTimesheets = asyncHandler(async (req, res) => {
  const ids = req.body?.timesheetIds;
  const reason = req.body?.rejectionReason;
  if (!Array.isArray(ids) || !ids.length) {
    return res.status(400).json({ success: false, message: 'timesheetIds array is required' });
  }
  const mode = req.body?.mode === 'reject' ? 'reject' : 'return';
  const results = [];
  let modifiedCount = 0;
  for (const id of ids) {
    try {
      const result = await TimesheetCompliance.rejectTimesheet(req.user, id, reason, {
        req,
        mode,
        rejectionReasonCode: req.body?.rejectionReasonCode,
      });
      modifiedCount += 1;
      results.push({ id, ok: true, status: result.timesheet?.status });
    } catch (error) {
      results.push({ id, ok: false, message: error.message, code: error.code });
    }
  }
  res.json({ success: true, modifiedCount, results });
});

exports.acknowledgeTimesheet = asyncHandler(async (req, res) => {
  try {
    const result = await TimesheetCompliance.acknowledgeTimesheet(req.user, req.params.id, req.body);
    res.json({
      success: true,
      message: 'Participant acknowledgment recorded',
      timesheet: result.timesheet,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
      code: error.code,
    });
  }
});

exports.exportEvidencePack = asyncHandler(async (req, res) => {
  try {
    const pack = await TimesheetCompliance.buildEvidencePack(req.user, {
      clientId: req.query.clientId || req.body?.clientId,
      startDate: req.query.startDate || req.body?.startDate,
      endDate: req.query.endDate || req.body?.endDate,
    });
    res.status(200).json({
      success: true,
      message: 'Evidence pack generated',
      data: pack,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
      code: error.code,
    });
  }
});