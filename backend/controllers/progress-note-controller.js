const ProgressNote = require('../models/ProgressNote/progress-note-model');
const TimeSheet = require('../models/TimeSheet/time-sheet-model');
const { validationResult } = require('express-validator');
const { ApiResponse } = require('../utils/apiResponse');
const AppError = require('../utils/appError');
const mongoose = require('mongoose');
const { getPaginationOptions, buildFilterQuery } = require('../utils/queryHelpers')
const { logger } = require('../config/logger');
const progressNoteModel = require('../models/ProgressNote/progress-note-model');
const AuditLog = require('../models/AuditLog/audit-log-model');
const AuditService = require('../services/auditService');


// Helper function for building sort options
const buildSortOptions = (sortParam, hasSearch) => {
  const sortMap = {
    'newest': { createdAt: -1 },
    'oldest': { createdAt: 1 },
    'priority': { priority: -1, createdAt: -1 },
    'category': { category: 1, createdAt: -1 },
    'updated': { updatedAt: -1 },
    'status': { status: 1, createdAt: -1 },
    'client': { clientName: 1, createdAt: -1 }
  };

  if (hasSearch) {
    return { score: { $meta: 'textScore' }, ...sortMap[sortParam] || { createdAt: -1 } };
  }

  return sortMap[sortParam] || { createdAt: -1 };
};


// Create a new Progress Note
exports.createProgressNote = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return AppError("Validation failed", 400);
    }
    const progressNoteData = {
      ...req.body,

      createdBy: req.user.id,


    };
    logger.info("Progress Note Data", progressNoteData);

    const ProgressNote = new progressNoteModel(progressNoteData);
    await ProgressNote.save();
    await ProgressNote.populate(['workerId', 'createdBy', 'timesheetId']);
    
    // Create audit log entry for progress note creation
    await AuditService.logProgressNoteAction({
      entityId: ProgressNote._id,
      action: 'created',
      createdBy: req.user.id,
      description: `Progress note "${ProgressNote.title}" created for client ${ProgressNote.clientName}`,
      changes: {
        title: ProgressNote.title,
        category: ProgressNote.category,
        priority: ProgressNote.priority,
        clientName: ProgressNote.clientName
      }
    });

    res.status(201).json(
      new ApiResponse(201, 'Progress note created successfully', ProgressNote)
    )
  } catch (error) {
    throw new AppError(error.message || 'Error Creating Progress Note', 500);
  }
}

// more better verison for gettig the progress note by timehseet 

// exports.getProgressNotesByTimesheet = async (req, res) => {
//   try {
//     const { timesheetId } = req.params;
//     const { workerId, page = 1, limit = 10 } = req.query;

//     // ✅ Always sanitize pagination inputs
//     const numericPage = Math.max(parseInt(page, 10) || 1, 1);
//     const numericLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);

//     // ✅ Always cast IDs to ObjectId for performance
//     const filter = {
//       workerId: new mongoose.Types.ObjectId(workerId),
//       timesheetId: new mongoose.Types.ObjectId(timesheetId),
//     };

//     // ✅ Run queries in parallel for speed
//     const [items, total] = await Promise.all([
//       ProgressNote.find(filter)
//         .sort({ createdAt: -1 })
//         .skip((numericPage - 1) * numericLimit)
//         .limit(numericLimit)
//         .select("title content category priority createdAt createdBy workerId timesheetId") // ✅ only return required fields
//         .populate("createdBy", "name email")       // ✅ minimal populate fields
//         .populate("workerId", "fullName")          // ✅ no extra junk
//         .populate("timesheetId", "date status")    // ✅ only lightweight fields
//         .lean(),                                   // ✅ faster, plain JS objects

//       ProgressNote.countDocuments(filter),
//     ]);

//     return res
//       .status(200)
//       .json(
//         new ApiResponse(200, "Progress notes fetched successfully", {
//           items,
//           pagination: {
//             page: numericPage,
//             limit: numericLimit,
//             total,
//             totalPages: Math.ceil(total / numericLimit),
//           },
//         })
//       );
//   } catch (error) {
//     console.error("Error fetching progress notes:", error);
//     return res
//       .status(500)
//       .json({ success: false, message: error.message || "Server error" });
//   }
// };


//  Get Progress Note by Timesheet
// FOr the admin use it 
exports.getProgressNotesByTimesheet = async (req, res) => {
  try {
    const { timesheetId } = req.params;
    const { workerId, page = 1, limit = 10 } = req.query;
   console.log("WorkerId",workerId)

    const numericPage = Math.max(parseInt(page, 10) || 1, 1);
    const numericLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);

    const filter = {
      workerId: new mongoose.Types.ObjectId(String(workerId)),
      timesheetId: new mongoose.Types.ObjectId(String(timesheetId))
    };


    const [items, total] = await Promise.all([
      progressNoteModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((numericPage - 1) * numericLimit)
        .limit(numericLimit)
        .populate(['createdBy', 'workerId', 'timesheetId']),

      progressNoteModel.countDocuments(filter)
    ]);

    // Get audit logs for all progress notes in this timesheet
    const progressNoteIds = items.map(item => item._id);
    const auditLogs = progressNoteIds.length > 0 
      ? await AuditService.getProgressNotesAuditLogs(progressNoteIds, { limit: 100 })
      : { logs: [], pagination: { total: 0 } };

    res.status(200).json(new ApiResponse(200, 'Progress notes fetched', {
      items,
      page: numericPage,
      limit: numericLimit,
      total,
      totalPages: Math.ceil(total / numericLimit),
      auditLogs: auditLogs.logs
    }));
  } catch (error) {
    //   throw new AppError(error.message || 'Error fetching progress notes', 500);
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
};

// Update Progress Note
exports.updateProgressNote = async (req, res) => {
  try {
    const { id } = req.params;
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json(new ApiResponse(400, "Validation failed", errors.array()));
    }

    // Get the original progress note to track changes
    const originalNote = await progressNoteModel.findById(id);
    if (!originalNote) {
      return res.status(404).json(new ApiResponse(404, "Progress note not found"));
    }

    // Track changes for audit log
    const changes = {};
    const updateData = req.body;
    
    Object.keys(updateData).forEach(key => {
      if (originalNote[key] !== updateData[key]) {
        changes[key] = {
          from: originalNote[key],
          to: updateData[key]
        };
      }
    });

    // Update the progress note
    const updatedNote = await progressNoteModel.findByIdAndUpdate(
      id,
      { ...updateData, updatedBy: req.user.id },
      { new: true, runValidators: true }
    ).populate(['workerId', 'createdBy', 'timesheetId']);

    // Create audit log entry for update
    await AuditService.logProgressNoteAction({
      entityId: id,
      action: 'updated',
      createdBy: req.user.id,
      description: `Progress note "${updatedNote.title}" updated`,
      changes: Object.keys(changes).length > 0 ? changes : null
    });

    res.status(200).json(new ApiResponse(200, 'Progress note updated successfully', updatedNote));
  } catch (error) {
    logger.error('Error updating progress note:', error);
    res.status(500).json(new ApiResponse(500, error.message || 'Error updating progress note'));
  }
};

// Delete Progress Note
exports.deleteProgressNote = async (req, res) => {
  try {
    const { id } = req.params;

    const progressNote = await progressNoteModel.findById(id);
    if (!progressNote) {
      return res.status(404).json(new ApiResponse(404, "Progress note not found"));
    }

    // Create audit log entry before deletion
    await AuditService.logProgressNoteAction({
      entityId: id,
      action: 'deleted',
      createdBy: req.user.id,
      description: `Progress note "${progressNote.title}" deleted`,
      changes: {
        title: progressNote.title,
        category: progressNote.category,
        clientName: progressNote.clientName
      }
    });

    // Delete the progress note
    await progressNoteModel.findByIdAndDelete(id);

    res.status(200).json(new ApiResponse(200, 'Progress note deleted successfully'));
  } catch (error) {
    logger.error('Error deleting progress note:', error);
    res.status(500).json(new ApiResponse(500, error.message || 'Error deleting progress note'));
  }
};

// Get single Progress Note with audit logs
exports.getProgressNoteById = async (req, res) => {
  try {
    const { id } = req.params;
    const { includeAuditLogs = 'false' } = req.query;

    const progressNote = await progressNoteModel.findById(id)
      .populate(['workerId', 'createdBy', 'timesheetId']);

    if (!progressNote) {
      return res.status(404).json(new ApiResponse(404, "Progress note not found"));
    }

    let auditLogs = null;
    if (includeAuditLogs === 'true') {
      const auditData = await AuditService.getAuditLogs('ProgressNote', id, { limit: 50 });
      auditLogs = auditData.logs;
    }

    const responseData = {
      progressNote,
      ...(auditLogs && { auditLogs })
    };

    res.status(200).json(new ApiResponse(200, 'Progress note fetched successfully', responseData));
  } catch (error) {
    logger.error('Error fetching progress note:', error);
    res.status(500).json(new ApiResponse(500, error.message || 'Error fetching progress note'));
  }
};

// Get audit logs for a specific progress note
exports.getProgressNoteAuditLogs = async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 20 } = req.query;

    // Verify progress note exists
    const progressNote = await progressNoteModel.findById(id);
    if (!progressNote) {
      return res.status(404).json(new ApiResponse(404, "Progress note not found"));
    }

    const auditData = await AuditService.getAuditLogs('ProgressNote', id, { 
      page: parseInt(page), 
      limit: parseInt(limit) 
    });

    res.status(200).json(new ApiResponse(200, 'Audit logs fetched successfully', auditData));
  } catch (error) {
    logger.error('Error fetching audit logs:', error);
    res.status(500).json(new ApiResponse(500, error.message || 'Error fetching audit logs'));
  }
};
