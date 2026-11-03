const express = require('express');
const { body, param, query } = require('express-validator');
const router = express.Router();
const TimesheetController = require('../controllers/timesheet-controller')
const authMiddleware = require('../middlewares/authMiddleware');

// Validation rules
const createTimesheetValidation = [
  body('clientName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Client name must be between 1 and 200 characters'),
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
    .withMessage('Billable must be a boolean')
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
    .isIn(['draft', 'submitted', 'approved', 'rejected', 'pending_review'])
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
    .withMessage('Billable must be a boolean')
];

const clockInValidation = [
  body('clientName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Client name must be between 1 and 200 characters'),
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
    .withMessage('Invalid longitude')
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
    .withMessage('Break reason must not exceed 100 characters')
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
    .withMessage('Reason must not exceed 100 characters')
];

const rejectTimesheetValidation = [
  body('rejectionReason')
    .notEmpty()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Rejection reason is required and must not exceed 500 characters')
];

const bulkApproveValidation = [
  body('timesheetIds')
    .isArray({ min: 1 })
    .withMessage('Timesheet IDs array is required'),
  body('timesheetIds.*')
    .isMongoId()
    .withMessage('All timesheet IDs must be valid MongoDB ObjectIds')
];

const bulkRejectValidation = [
  body('timesheetIds')
    .isArray({ min: 1 })
    .withMessage('Timesheet IDs array is required'),
  body('timesheetIds.*')
    .isMongoId()
    .withMessage('All timesheet IDs must be valid MongoDB ObjectIds'),
  body('rejectionReason')
    .notEmpty()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('Rejection reason is required and must not exceed 500 characters')
];

const mongoIdValidation = [
  param('id')
    .isMongoId()
    .withMessage('Invalid timesheet ID')
];

const breakIdValidation = [ 
  param('id')
    .isMongoId()
    .withMessage('Invalid timesheet ID'),
  param('breakId')
    .isMongoId()
    .withMessage('Invalid break ID')
];



router.use(authMiddleware.protect);

// Lightweight overview for dashboard (declare before param routes)
router.get('/overview', TimesheetController.getOverview);

router.post('/',  createTimesheetValidation,TimesheetController.createTimesheet);
router.get('/my-timesheets', TimesheetController.getMyTimesheets);
router.get('/active', TimesheetController.getActiveTimesheet);
router.post('/clock-in',  clockInValidation,TimesheetController.clockIn);
router.post('/clock-out',  clockOutValidation, TimesheetController.clockOut);
router.patch('/:id/submit', mongoIdValidation, TimesheetController.submitTimesheet);
router.delete('/:id', mongoIdValidation, TimesheetController.deleteTimesheet);  
router.put('/:id', mongoIdValidation, updateTimesheetValidation, TimesheetController.updateTimesheet);
router.get('/my-timesheets/:id',mongoIdValidation,TimesheetController.getTimesheetById);


//  for the admin 
router.get('/',TimesheetController.getTimesheets);

// for the break 
router.post('/:id/breaks', mongoIdValidation, addBreakValidation, TimesheetController.addBreak);
router.delete('/:id/breaks/:breakId',  breakIdValidation, TimesheetController.removeBreak);
module.exports = router;        