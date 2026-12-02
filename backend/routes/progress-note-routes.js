const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const ProgressNoteController = require('../controllers/progress-note-controller');
const authMiddleware = require('../middlewares/authMiddleware');

const CATEGORIES = [
  'daily_activities',
  'behavioral_observations',
  'medical_notes',
  'goals_progress',
  'incidents',
  'medications',
  'appointments',
  'other',
];

const createProgressNoteValidation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Title is required and must be between 1 and 200 characters'),
  body('content')
    .trim()
    .isLength({ min: 1, max: 5000 })
    .withMessage('Content is required and must be between 1 and 5000 characters'),
  body('clientName')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Client name must be between 1 and 200 characters'),
  body('category').isIn(CATEGORIES).withMessage('Invalid category'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Invalid priority level'),
  body('confidentialityLevel')
    .optional()
    .isIn(['public', 'internal', 'restricted', 'confidential'])
    .withMessage('Invalid confidentiality level'),
  body('status')
    .optional()
    .isIn(['draft', 'submitted'])
    .withMessage('Status must be draft or submitted'),
  body('submit').optional().isBoolean().withMessage('submit must be boolean'),
  body('timesheetId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid timesheet ID'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('tags.*')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Each tag must not exceed 50 characters'),
  body('lateReason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Late reason must be 500 characters or fewer'),
  body('templateId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid template ID'),
  body('structuredData').optional().isObject().withMessage('structuredData must be an object'),
  body('attachments').optional().isArray().withMessage('attachments must be an array'),
];

const updateDraftValidation = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Title must be between 1 and 200 characters'),
  body('content')
    .optional()
    .trim()
    .isLength({ min: 1, max: 5000 })
    .withMessage('Content must be between 1 and 5000 characters'),
  body('clientName')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Client name must be between 1 and 200 characters'),
  body('category').optional().isIn(CATEGORIES).withMessage('Invalid category'),
  body('priority')
    .optional()
    .isIn(['low', 'medium', 'high', 'urgent'])
    .withMessage('Invalid priority level'),
  body('confidentialityLevel')
    .optional()
    .isIn(['public', 'internal', 'restricted', 'confidential'])
    .withMessage('Invalid confidentiality level'),
  body('status').not().exists().withMessage('Use POST /:id/submit to change status'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('tags.*')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Each tag must not exceed 50 characters'),
  body('lateReason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Late reason must be 500 characters or fewer'),
  body('templateId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid template ID'),
  body('structuredData').optional().isObject().withMessage('structuredData must be an object'),
  body('attachments').optional().isArray().withMessage('attachments must be an array'),
];

router.use(authMiddleware.protect);

const templateBodyValidation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage('Name is required (max 120 characters)'),
  body('description')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description must be 500 characters or fewer'),
  body('category').optional().isIn(CATEGORIES).withMessage('Invalid category'),
  body('definition').optional().isObject().withMessage('definition must be an object'),
  body('definition.titleHint')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 200 }),
  body('definition.contentHint')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 }),
  body('isActive').optional().isBoolean().withMessage('isActive must be boolean'),
  body('scope').optional().isIn(['shared', 'personal']).withMessage('Invalid scope'),
];

const templateUpdateValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage('Name must be between 1 and 120 characters'),
  body('description')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description must be 500 characters or fewer'),
  body('category').optional().isIn(CATEGORIES).withMessage('Invalid category'),
  body('definition').optional().isObject().withMessage('definition must be an object'),
  body('definition.titleHint')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 200 }),
  body('definition.contentHint')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 500 }),
  body('isActive').optional().isBoolean().withMessage('isActive must be boolean'),
];

router.get(
  '/templates',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    query('includeInactive')
      .optional()
      .isIn(['true', 'false', '1', '0'])
      .withMessage('includeInactive must be a boolean string'),
  ],
  ProgressNoteController.listProgressNoteTemplates,
);

router.post(
  '/templates',
  authMiddleware.restrictTo('worker', 'admin'),
  templateBodyValidation,
  ProgressNoteController.createProgressNoteTemplate,
);

router.get(
  '/templates/:templateId',
  authMiddleware.restrictTo('worker', 'admin'),
  [param('templateId').isMongoId().withMessage('Invalid template ID')],
  ProgressNoteController.getProgressNoteTemplate,
);

router.put(
  '/templates/:templateId',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    param('templateId').isMongoId().withMessage('Invalid template ID'),
    ...templateUpdateValidation,
  ],
  ProgressNoteController.updateProgressNoteTemplate,
);

router.delete(
  '/templates/:templateId',
  authMiddleware.restrictTo('worker', 'admin'),
  [param('templateId').isMongoId().withMessage('Invalid template ID')],
  ProgressNoteController.deactivateProgressNoteTemplate,
);

router.post(
  '/',
  authMiddleware.restrictTo('worker', 'admin'),
  createProgressNoteValidation,
  ProgressNoteController.createProgressNote,
);

router.get(
  '/get/:timesheetId',
  authMiddleware.restrictTo('worker', 'admin', 'client'),
  [
    param('timesheetId').isMongoId().withMessage('Invalid timesheet ID'),
    query('workerId').optional().isMongoId().withMessage('Invalid worker ID'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be >= 1'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('includeAuditLogs').optional().isIn(['true', 'false']).withMessage('includeAuditLogs must be true or false'),
  ],
  ProgressNoteController.getProgressNotesByTimesheet,
);

router.get(
  '/review-queue',
  authMiddleware.restrictTo('admin'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  ProgressNoteController.listProgressNotesForReview,
);

router.get(
  '/correction-queue',
  authMiddleware.restrictTo('admin'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  ProgressNoteController.listOpenCorrectionRequests,
);

router.post(
  '/:id/correction-request/:requestId/resolve',
  authMiddleware.restrictTo('admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    param('requestId').isMongoId().withMessage('Invalid correction request ID'),
    body('decision').isIn(['resolve', 'decline']).withMessage("decision must be 'resolve' or 'decline'"),
    body('note').optional().trim().isLength({ max: 500 }),
  ],
  ProgressNoteController.resolveCorrectionRequest,
);

router.post(
  '/:id/submit',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    body('lateReason')
      .optional()
      .trim()
      .isLength({ max: 500 })
      .withMessage('Late reason must be 500 characters or fewer'),
  ],
  ProgressNoteController.submitProgressNote,
);

router.post(
  '/:id/review',
  authMiddleware.restrictTo('admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    body('decision').isIn(['approve', 'return']).withMessage("decision must be 'approve' or 'return'"),
    body('comment').optional().trim().isLength({ max: 500 }),
  ],
  ProgressNoteController.reviewProgressNote,
);

router.post(
  '/:id/correction-request',
  authMiddleware.restrictTo('client', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    body('reason').trim().isLength({ min: 1, max: 1000 }).withMessage('Reason is required'),
  ],
  ProgressNoteController.requestProgressNoteCorrection,
);

router.post(
  '/:id/addenda',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    body('reason')
      .trim()
      .isLength({ min: 1, max: 500 })
      .withMessage('Reason is required (max 500 characters)'),
    body('body')
      .trim()
      .isLength({ min: 1, max: 5000 })
      .withMessage('Addendum body is required (max 5000 characters)'),
  ],
  ProgressNoteController.addAddendum,
);

router.post(
  '/:id/attachments',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    body('url').trim().isURL().withMessage('A valid attachment URL is required'),
    body('originalName').optional().trim().isLength({ max: 200 }),
    body('filename').optional().trim().isLength({ max: 200 }),
    body('mimeType').optional().trim().isLength({ max: 120 }),
    body('size').optional().isInt({ min: 0 }),
  ],
  ProgressNoteController.addProgressNoteAttachment,
);

router.delete(
  '/:id/attachments/:attachmentId',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    param('attachmentId').isMongoId().withMessage('Invalid attachment ID'),
  ],
  ProgressNoteController.removeProgressNoteAttachment,
);

router.get(
  '/:id/audit-logs',
  authMiddleware.restrictTo('worker', 'admin', 'client'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be >= 1'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  ],
  ProgressNoteController.getProgressNoteAuditLogs,
);

router.get(
  '/:id/versions',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  require('../controllers/care-record-compliance-controller').getNoteVersions,
);

router.get(
  '/:id',
  authMiddleware.restrictTo('worker', 'admin', 'client'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    query('includeAuditLogs').optional().isBoolean().withMessage('includeAuditLogs must be boolean'),
  ],
  ProgressNoteController.getProgressNoteById,
);

router.put(
  '/:id',
  authMiddleware.restrictTo('worker', 'admin'),
  [param('id').isMongoId().withMessage('Invalid progress note ID'), ...updateDraftValidation],
  ProgressNoteController.updateProgressNote,
);

router.delete(
  '/:id',
  authMiddleware.restrictTo('worker', 'admin'),
  [
    param('id').isMongoId().withMessage('Invalid progress note ID'),
    body('reason').optional().trim().isLength({ max: 500 }),
  ],
  ProgressNoteController.deleteProgressNote,
);

module.exports = router;
