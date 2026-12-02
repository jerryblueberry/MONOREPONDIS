const { validationResult } = require('express-validator');
const ProgressNoteService = require('../services/progressNoteService');
const { ApiResponse } = require('../utils/apiResponse');
const { logger } = require('../config/logger');
const AppError = require('../utils/appError');

const sendServiceError = (res, error) => {
  if (error instanceof AppError || error?.isOperational) {
    return res.status(error.statusCode || 400).json(
      new ApiResponse(error.statusCode || 400, error.message, {
        code: error.code,
        ...(error.serverNote ? { serverNote: error.serverNote } : {}),
        ...(error.blockers ? { blockers: error.blockers } : {}),
      }),
    );
  }
  logger.error('Progress note unexpected error', { error: error.message });
  return res.status(500).json(new ApiResponse(500, 'Unexpected error processing progress note'));
};

const requireValid = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json(new ApiResponse(400, 'Validation failed', errors.array()));
    return false;
  }
  return true;
};

exports.createProgressNote = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.create(req.user, {
      ...req.body,
      submit: req.body.status === 'submitted' || req.body.submit === true,
    });
    return res.status(201).json(new ApiResponse(201, 'Progress note created successfully', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.getProgressNotesByTimesheet = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const data = await ProgressNoteService.listByTimesheet(req.user, req.params.timesheetId, {
      page: req.query.page,
      limit: req.query.limit,
      workerId: req.query.workerId,
      includeAuditLogs: req.query.includeAuditLogs,
    });
    return res.status(200).json(new ApiResponse(200, 'Progress notes fetched', data));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.updateProgressNote = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.updateDraft(req.user, req.params.id, req.body);
    return res.status(200).json(new ApiResponse(200, 'Progress note updated successfully', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.submitProgressNote = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.submit(req.user, req.params.id, {
      lateReason: req.body.lateReason,
    });
    return res.status(200).json(new ApiResponse(200, 'Progress note submitted successfully', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.addAddendum = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.addAddendum(req.user, req.params.id, {
      reason: req.body.reason,
      body: req.body.body,
    });
    return res.status(200).json(new ApiResponse(200, 'Addendum added successfully', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

/** Soft-discard draft or soft-archive locked note. Never hard-deletes. */
exports.deleteProgressNote = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const result = await ProgressNoteService.softRemove(req.user, req.params.id, {
      reason: req.body?.reason || req.query?.reason,
    });
    const message =
      result.outcome === 'discarded'
        ? 'Draft discarded successfully'
        : 'Progress note archived successfully';
    return res.status(200).json(new ApiResponse(200, message, result));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.getProgressNoteById = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const data = await ProgressNoteService.getById(req.user, req.params.id, {
      includeAuditLogs: req.query.includeAuditLogs === 'true',
    });
    return res.status(200).json(new ApiResponse(200, 'Progress note fetched successfully', data));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.getProgressNoteAuditLogs = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const auditData = await ProgressNoteService.getAuditLogs(req.user, req.params.id, {
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.status(200).json(new ApiResponse(200, 'Audit logs fetched successfully', auditData));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.reviewProgressNote = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.review(req.user, req.params.id, {
      decision: req.body.decision,
      comment: req.body.comment,
    });
    return res.status(200).json(new ApiResponse(200, 'Progress note reviewed', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.listOpenCorrectionRequests = async (req, res) => {
  try {
    const data = await ProgressNoteService.listOpenCorrectionRequests(req.user, {
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json({ status: 'success', data });
  } catch (error) {
    throw error;
  }
};

exports.resolveCorrectionRequest = async (req, res) => {
  try {
    const data = await ProgressNoteService.resolveCorrectionRequest(
      req.user,
      req.params.id,
      req.params.requestId,
      {
        decision: req.body.decision,
        note: req.body.note,
      },
    );
    res.status(200).json({ status: 'success', data });
  } catch (error) {
    throw error;
  }
};

exports.listProgressNotesForReview = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const data = await ProgressNoteService.listForReview(req.user, {
      page: req.query.page,
      limit: req.query.limit,
      clientName: req.query.clientName,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      status: req.query.status,
    });
    return res.status(200).json(new ApiResponse(200, 'Review queue fetched', data));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.requestProgressNoteCorrection = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.requestCorrection(req.user, req.params.id, {
      reason: req.body.reason,
    });
    return res
      .status(200)
      .json(new ApiResponse(200, 'Correction request recorded', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.listProgressNoteTemplates = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const includeInactive =
      req.query.includeInactive === 'true' || req.query.includeInactive === '1';
    const templates = await ProgressNoteService.listTemplates(req.user, { includeInactive });
    return res.status(200).json(new ApiResponse(200, 'Templates fetched', templates));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.getProgressNoteTemplate = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const template = await ProgressNoteService.getTemplate(req.user, req.params.templateId);
    return res.status(200).json(new ApiResponse(200, 'Template fetched', template));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.createProgressNoteTemplate = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const template = await ProgressNoteService.createTemplate(req.user, req.body);
    return res.status(201).json(new ApiResponse(201, 'Template created', template));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.updateProgressNoteTemplate = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const template = await ProgressNoteService.updateTemplate(
      req.user,
      req.params.templateId,
      req.body,
    );
    return res.status(200).json(new ApiResponse(200, 'Template updated', template));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.deactivateProgressNoteTemplate = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const template = await ProgressNoteService.deactivateTemplate(
      req.user,
      req.params.templateId,
    );
    return res.status(200).json(new ApiResponse(200, 'Template deactivated', template));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.addProgressNoteAttachment = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.addAttachment(req.user, req.params.id, req.body);
    return res.status(200).json(new ApiResponse(200, 'Attachment added', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};

exports.removeProgressNoteAttachment = async (req, res) => {
  try {
    if (!requireValid(req, res)) return;
    const note = await ProgressNoteService.removeAttachment(
      req.user,
      req.params.id,
      req.params.attachmentId,
    );
    return res.status(200).json(new ApiResponse(200, 'Attachment removed', note));
  } catch (error) {
    return sendServiceError(res, error);
  }
};
