const asyncHandler = require('express-async-handler');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const {validationResult} = require('express-validator');
const mongoose = require('mongoose');

//  later split it 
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
    'pay-desc': { totalPay: -1 },
    'pay-asc': { totalPay: 1 }
  };
  
  return sortMap[sortParam] || { createdAt: -1 };
};


// Helper function to get pagination options
const getPaginationOptions = (query) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 10;
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

// Helper function to build filter query
const buildFilterQuery = (query, allowedFilters) => {
  const filterQuery = {};
  
  Object.keys(allowedFilters).forEach(key => {
    if (query[key]) {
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
        case 'boolean':
          filterQuery[key] = query[key] === 'true';
          break;
        case 'array':
          if (Array.isArray(query[key])) {
            filterQuery[key] = { $in: query[key] };
          }
          break;
        case 'dateRange':
          if (query.startDate || query.endDate) {
            filterQuery.clockIn = {};
            if (query.startDate) filterQuery.clockIn.$gte = new Date(query.startDate);
            if (query.endDate) filterQuery.clockIn.$lte = new Date(query.endDate);
          }
          break;
        default:
          filterQuery[key] = query[key];
      }
    }
  });
  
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

  const timesheetData = {
    ...req.body,
    workerId: req.user._id,
    createdBy: req.user._id
  };

  const timesheet = new Timesheet(timesheetData);
  await timesheet.save();
  
  await timesheet.populate(['workerId', 'createdBy']);

  res.status(201).json({
    success: true,
    timesheet,
    message: 'Timesheet created successfully'
  });
});


//  Get All Timesheets for the admin for now 
exports.getTimesheets = asyncHandler(async (req, res, next) => {
  const { page, limit, skip } = getPaginationOptions(req.query);
  
  // Build dynamic filter query
  const filterQuery = buildFilterQuery(req.query, {
    workerId: 'ObjectId',
    clientName: 'string',
    status: 'string',
    workType: 'string',
    dateRange: 'dateRange',
    tags: 'array',
    billable: 'boolean'
  });

  // Advanced sorting
  const sortOptions = buildSortOptions(req.query.sort);

  // Execute query with aggregation for better performance
  const pipeline = [
    { $match: filterQuery },
    {
      $lookup: {
        from: 'users',
        localField: 'workerId',
        foreignField: '_id',
        as: 'worker',
        pipeline: [{ $project: { firstName: 1,lastName:1, email: 1, avatar: 1 } }]
      }
    },
    { $sort: sortOptions },
    {
      $facet: {
        data: [{ $skip: skip }, { $limit: limit }],
        totalCount: [{ $count: 'count' }],
        analytics: [
          {
            $group: {
              _id: null,
              totalHours: { $sum: '$totalHours' },
              totalPay: { $sum: '$totalPay' },
              avgHours: { $avg: '$totalHours' },
              statusCounts: {
                $push: {
                  status: '$status',
                  count: 1
                }
              }
            }
          }
        ]
      }
    }
  ];

  const [result] = await Timesheet.aggregate(pipeline);
  const total = result.totalCount[0]?.count || 0;
  const analytics = result.analytics[0] || {};

  res.json({
    success: true,
    message: 'Timesheets retrieved successfully',
    data: {
      timesheets: result.data,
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
        statusBreakdown: processStatusCounts(analytics.statusCounts)
      }
    }
  });
});

//  get my timesheets
// Get worker's own timesheets
exports.getMyTimesheets = asyncHandler(async (req, res, next) => {
  const { page, limit, skip } = getPaginationOptions(req.query);
  const { status, startDate, endDate, workType, clientName, completed } = req.query;

  const filterQuery = { workerId: req.user._id };
  
  if (status) filterQuery.status = status;
  if (workType) filterQuery.workType = workType;
  if (clientName) filterQuery.clientName = { $regex: clientName, $options: 'i' };
  if (completed === 'true') filterQuery.clockOut = { $ne: null };
  if (completed === 'false') filterQuery.clockOut = null;
  if (startDate || endDate) {
    filterQuery.clockIn = {};
    if (startDate) filterQuery.clockIn.$gte = new Date(startDate);
    if (endDate) filterQuery.clockIn.$lte = new Date(endDate);
  }

  const sortOptions = buildSortOptions(req.query.sort);

  const [timesheets, total, analyticsAgg] = await Promise.all([
    Timesheet.find(filterQuery)
      .populate('workerId', 'firstName lastName email avatar')
      .populate('createdBy', 'firstName lastName email')
      .populate('updatedBy', 'firstName lastName email')
      .populate('approvedBy', 'firstName lastName email')
      .sort(sortOptions)
      .skip(skip)
      .limit(limit),
    Timesheet.countDocuments(filterQuery),
    Timesheet.aggregate([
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

  const { clientName, location, workType, clockIn } = req.body;

  // Check for existing active timesheet
  const activeTimesheet = await Timesheet.findOne({
    workerId: req.user._id,
    clockOut: null
  });

  if (activeTimesheet) {
    return res.status(400).json({
      success: false,
      message: 'You already have an active timesheet. Please clock out first.'
    });
  }

  const timesheet = new Timesheet({
    workerId: req.user.id,
    clientName,
    clockIn: clockIn ? new Date(clockIn) : new Date(),
    location,
    workType,
    createdBy: req.user.id
  });

  await timesheet.save();
  await timesheet.populate('workerId', 'name email avatar');

  res.status(201).json({
    success: true,
    message: 'Clocked in successfully',
    timesheet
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

// Submit timesheet for approval
exports.submitTimesheet = asyncHandler(async (req, res, next) => {
  const timesheet = await Timesheet.findById(req.params.id);

  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Timesheet not found'
    });
  }

  if (timesheet.workerId.toString() !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to submit this timesheet'
    });
  }

  if (timesheet.status !== 'draft') {
    return res.status(400).json({
      success: false,
      message: 'Only draft timesheets can be submitted'
    });
  }

  if (!timesheet.clockOut) {
    return res.status(400).json({
      success: false,
      message: 'Cannot submit timesheet without clocking out'
    });
  }

  timesheet.status = 'submitted';
  timesheet.updatedBy = req.user.id;
  await timesheet.save();

  res.json({
    success: true,
    message: 'Timesheet submitted successfully',
    timesheet
  });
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

  if (duration <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid break duration'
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

  if (timesheet.status === 'approved') {
    return res.status(400).json({ success: false, message: 'Cannot update approved timesheet' });
  }

  const updatableFields = ['clientName', 'clockIn', 'clockOut', 'workType', 'hourlyRate', 'notes', 'billable', 'tags', 'status'];
  for (const field of updatableFields) {
    if (req.body[field] !== undefined) {
      if ((field === 'clockIn' || field === 'clockOut') && req.body[field]) {
        timesheet[field] = new Date(req.body[field]);
      } else {
        timesheet[field] = req.body[field];
      }
    }
  }

  timesheet.updatedBy = req.user.id;
  await timesheet.save();

  await timesheet.populate('workerId', 'firstName lastName email avatar');
  res.json({ success: true, message: 'Timesheet updated successfully', timesheet });
});

//  Delete Timesheet by id
exports.deleteTimesheet = asyncHandler(async (req, res, next) => {
  const timesheet = await Timesheet.findById(req.params.id);

  if (!timesheet) {
    return res.status(404).json({
      success: false,
      message: 'Timesheet not found'
    });
  }

  // Check if user can delete this timesheet
  console.log("Req.user",req.user)
  if (timesheet.workerId.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Not authorized to delete this timesheet'
    });
  }

  // Prevent deleting approved timesheets unless admin
  if (timesheet.status === 'approved' && req.user.role !== 'admin') {
    return res.status(400).json({
      success: false,
      message: 'Cannot delete approved timesheet'
    });
  }

  await timesheet.deleteOne();

  res.json({
    success: true,
    message: 'Timesheet deleted successfully'
  });
});

//  Get timesheets by id & maybe later pass the progress note
exports.getTimesheetById = asyncHandler(async(req,res,next) => {
  
  try {
    
    const timesheet = await Timesheet.findById(req.params.id)
        .populate('workerId','fullName email')
        .populate('createdBy','fullName')
        .populate('updatedBy')
        .populate('approvedBy')
        .populate('progressNotes')

    if(!timesheet){
      return res.status(404).json({
        success:false,
        message:"Timesheet Not Found"
      })
    }
    res.json({
      status:true,
      message:"TimeSeet Retrived Successfully",
      timesheet
    })
  } catch (error) {
    res.status(500).json({
      success:false,
      message:error.message
    })
    
  }
})