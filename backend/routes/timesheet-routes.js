const express = require('express');
const { body, param, query } = require('express-validator');
const router = express.Router();
const TimesheetController = require('../controllers/timesheet-controller');
const authMiddleware = require('../middlewares/authMiddleware');

const createTimesheetValidation = [
  body('clientId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid client ID'),
  body('jobId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid job ID'),
  body('clientName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Client name must be between 1 and 200 characters'),
  body('supportCategory')
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage('Support category must not exceed 120 characters'),
  body('supportItemCode')
    .optional()
    .trim()
    .isLength({ max: 40 })
    .withMessage('Support item code must not exceed 40 characters'),
  body('workType')
    .isIn(['support', 'care', 'administrative', 'training', 'travel', 'other'])
    .withMessage('Invalid work type'),
  body('location.address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address must not exceed 200 characters'),
  body('location.coordinates.latitude')
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage('Invalid latitude'),
  body('location.coordinates.longitude')
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage('Invalid longitude'),
  body('hourlyRate')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Hourly rate must be a positive number'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Notes must not exceed 1000 characters'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('tags.*')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Each tag must not exceed 50 characters'),
  body('billable')
    .optional()
    .isBoolean()
    .withMessage('Billable must be a boolean'),
];

const updateTimesheetValidation = [
  body('clientName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Client name must be between 1 and 200 characters'),
  body('clockIn')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .toDate()
    .withMessage('Invalid clock in time'),
  body('clockOut')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .toDate()
    .withMessage('Invalid clock out time'),
  body('workType')
    .optional()
    .isIn(['support', 'care', 'administrative', 'training', 'travel', 'other'])
    .withMessage('Invalid work type'),
  body('status')
    .optional()
    .isIn(['draft', 'submitted', 'approved', 'rejected', 'pending_review', 'returned'])
    .withMessage('Invalid status'),
  body('hourlyRate')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Hourly rate must be a positive number'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Notes must not exceed 1000 characters'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('billable')
    .optional()
    .isBoolean()
    .withMessage('Billable must be a boolean'),
];

const clockInValidation = [
  body('clientId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid client ID'),
  body('jobId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid job ID'),
  body('clientName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Client name must be between 1 and 200 characters'),
  body('supportCategory')
    .optional()
    .trim()
    .isLength({ max: 120 }),
  body('supportItemCode')
    .optional()
    .trim()
    .isLength({ max: 40 }),
  body('workType')
    .isIn(['support', 'care', 'administrative', 'training', 'travel', 'other'])
    .withMessage('Work type is required and must be valid'),
  body('clockIn')
    .optional()
    .isISO8601()
    .toDate()
    .withMessage('Invalid clock in time'),
  body('location.address')
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage('Address must not exceed 200 characters'),
  body('location.coordinates.latitude')
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage('Invalid latitude'),
  body('location.coordinates.longitude')
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage('Invalid longitude'),
];

const clockOutValidation = [
  body('timesheetId')
    .isMongoId()
    .withMessage('Valid timesheet ID is required'),
  body('clockOut')
    .optional()
    .isISO8601()
    .toDate()
    .withMessage('Invalid clock out time'),
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Notes must not exceed 1000 characters'),
  body('breaks')
    .optional()
    .isArray()
    .withMessage('Breaks must be an array'),
  body('breaks.*.startTime')
    .optional()
    .isISO8601()
    .toDate()
    .withMessage('Invalid break start time'),
  body('breaks.*.endTime')
    .optional()
    .isISO8601()
    .toDate()
    .withMessage('Invalid break end time'),
  body('breaks.*.reason')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Break reason must not exceed 100 characters'),
];

const addBreakValidation = [
  body('startTime')
    .isISO8601()
    .toDate()
    .withMessage('Valid start time is required'),
  body('endTime')
    .isISO8601()
    .toDate()
    .withMessage('Valid end time is required'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Reason must not exceed 100 characters'),
];

const mongoIdValidation = [
  param('id').isMongoId().withMessage('Invalid timesheet ID'),
];

const breakIdValidation = [
  param('id').isMongoId().withMessage('Invalid timesheet ID'),
  param('breakId').isMongoId().withMessage('Invalid break ID'),
];

router.use(authMiddleware.protect);

// --- Worker: author own timesheets ---
router.get(
  '/overview',
  authMiddleware.restrictTo('worker'),
  TimesheetController.getOverview,
);
router.get(
  '/my-timesheets',
  authMiddleware.restrictTo('worker'),
  TimesheetController.getMyTimesheets,
);
router.get(
  '/active',
  authMiddleware.restrictTo('worker'),
  TimesheetController.getActiveTimesheet,
);
router.get(
  '/support-clients',
  authMiddleware.restrictTo('worker'),
  TimesheetController.getMySupportClients,
);
router.get(
  '/evidence-export',
  authMiddleware.restrictTo('worker', 'admin', 'client'),
  TimesheetController.exportEvidencePack,
);
router.post(
  '/',
  authMiddleware.restrictTo('worker'),
  createTimesheetValidation,
  TimesheetController.createTimesheet,
);
router.post(
  '/clock-in',
  authMiddleware.restrictTo('worker'),
  clockInValidation,
  TimesheetController.clockIn,
);
router.post(
  '/clock-out',
  authMiddleware.restrictTo('worker'),
  clockOutValidation,
  TimesheetController.clockOut,
);
router.patch(
  '/:id/submit',
  authMiddleware.restrictTo('worker'),
  mongoIdValidation,
  TimesheetController.submitTimesheet,
);
router.put(
  '/:id',
  authMiddleware.restrictTo('worker'),
  mongoIdValidation,
  updateTimesheetValidation,
  TimesheetController.updateTimesheet,
);
router.delete(
  '/:id',
  authMiddleware.restrictTo('worker', 'admin'),
  mongoIdValidation,
  TimesheetController.deleteTimesheet,
);
router.post(
  '/:id/breaks',
  authMiddleware.restrictTo('worker'),
  mongoIdValidation,
  addBreakValidation,
  TimesheetController.addBreak,
);
router.delete(
  '/:id/breaks/:breakId',
  authMiddleware.restrictTo('worker'),
  breakIdValidation,
  TimesheetController.removeBreak,
);
router.get(
  '/my-timesheets/:id',
  authMiddleware.restrictTo('worker'),
  mongoIdValidation,
  TimesheetController.getTimesheetById,
);
router.get(
  '/:id/activity',
  authMiddleware.restrictTo('worker', 'admin', 'client'),
  mongoIdValidation,
  TimesheetController.getTimesheetActivity,
);

// --- Client: read-only session history ---
router.get(
  '/client-sessions',
  authMiddleware.restrictTo('client'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  TimesheetController.getClientSessions,
);

// --- Admin: organisation-wide list + approval ---
router.get(
  '/',
  authMiddleware.restrictTo('admin'),
  TimesheetController.getTimesheets,
);
router.patch(
  '/bulk-approve',
  authMiddleware.restrictTo('admin'),
  [
    body('timesheetIds').isArray({ min: 1 }).withMessage('timesheetIds required'),
    body('timesheetIds.*').isMongoId(),
  ],
  TimesheetController.bulkApproveTimesheets,
);
router.patch(
  '/bulk-reject',
  authMiddleware.restrictTo('admin'),
  [
    body('timesheetIds').isArray({ min: 1 }).withMessage('timesheetIds required'),
    body('timesheetIds.*').isMongoId(),
    body('rejectionReason')
      .notEmpty()
      .trim()
      .isLength({ min: 1, max: 500 }),
  ],
  TimesheetController.bulkRejectTimesheets,
);
router.patch(
  '/:id/approve',
  authMiddleware.restrictTo('admin'),
  mongoIdValidation,
  TimesheetController.approveTimesheet,
);
router.patch(
  '/:id/return',
  authMiddleware.restrictTo('admin'),
  mongoIdValidation,
  [
    body('returnReason')
      .optional()
      .trim()
      .isLength({ min: 1, max: 500 }),
    body('rejectionReason')
      .optional()
      .trim()
      .isLength({ min: 1, max: 500 }),
  ],
  TimesheetController.returnTimesheet,
);
router.patch(
  '/:id/reject',
  authMiddleware.restrictTo('admin'),
  mongoIdValidation,
  [
    body('rejectionReason')
      .notEmpty()
      .trim()
      .isLength({ min: 1, max: 500 }),
    body('mode').optional().isIn(['return', 'reject']),
    body('rejectionReasonCode').optional().isIn(['duplicate', 'fraud', 'void', 'other']),
  ],
  TimesheetController.rejectTimesheet,
);
router.post(
  '/:id/acknowledge',
  authMiddleware.restrictTo('worker', 'admin', 'client'),
  mongoIdValidation,
  [
    body('signedByRole')
      .isIn(['participant', 'nominee', 'guardian', 'child_representative']),
    body('signatureMethod').isIn(['drawn', 'typed', 'otp']),
    body('signerName').trim().isLength({ min: 1, max: 200 }),
    body('evidenceRef').optional().trim().isLength({ max: 100000 }),
  ],
  TimesheetController.acknowledgeTimesheet,
);

module.exports = router;
