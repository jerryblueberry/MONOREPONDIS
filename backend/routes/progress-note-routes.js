const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const ProgressNoteController = require('../controllers/progress-note-controller');
const authMiddleware = require('../middlewares/authMiddleware');

// Validation rules
const createProgressNoteValidation = [
    body('title')
        //   .notEmpty()
        .trim()
        .isLength({ min: 1, max: 200 })
        .withMessage('Title is required and must be between 1 and 200 characters'),
    body('workerId')
        .notEmpty()
        .withMessage('WorkerId is required '),
    body('content')
        .notEmpty()
        .trim()
        .isLength({ min: 1, max: 5000 })
        .withMessage('Content is required and must be between 1 and 5000 characters'),
    body('clientName')
        .optional()
        .trim()
        .isLength({ min: 1, max: 200 })
        .withMessage('Client name must be between 1 and 200 characters'),
    body('category')
        .isIn(['daily_activities', 'behavioral_observations', 'medical_notes', 'goals_progress', 'incidents', 'medications', 'appointments', 'other'])
        .withMessage('Invalid category'),
    body('priority')
        .optional()
        .isIn(['low', 'medium', 'high', 'urgent'])
        .withMessage('Invalid priority level'),
    body('confidentialityLevel')
        .optional()
        .isIn(['public', 'internal', 'restricted', 'confidential'])
        .withMessage('Invalid confidentiality level'),
    body('timesheetId')
        .optional()
        .isMongoId()
        .withMessage('Invalid timesheet ID'),
    body('tags')
        .optional()
        .isArray()
        .withMessage('Tags must be an array'),
    body('tags.*')
        .optional()
        .trim()
        .isLength({ max: 50 })
        .withMessage('Each tag must not exceed 50 characters'),

    // Structured data validations
    body('structuredData.behaviors')
        .optional()
        .isArray()
        .withMessage('Behaviors must be an array'),
    body('structuredData.behaviors.*.behavior')
        .optional()
        .trim()
        .isLength({ min: 1, max: 200 })
        .withMessage('Behavior description is required and must not exceed 200 characters'),
    body('structuredData.behaviors.*.frequency')
        .optional()
        .trim()
        .isLength({ max: 100 })
        .withMessage('Frequency must not exceed 100 characters'),
    body('structuredData.behaviors.*.triggers')
        .optional()
        .isArray()
        .withMessage('Triggers must be an array'),
    body('structuredData.behaviors.*.interventions')
        .optional()
        .isArray()
        .withMessage('Interventions must be an array'),

    body('structuredData.goals')
        .optional()
        .isArray()
        .withMessage('Goals must be an array'),
    body('structuredData.goals.*.goalId')
        .optional()
        .isMongoId()
        .withMessage('Invalid goal ID'),
    body('structuredData.goals.*.progress')
        .optional()
        .isFloat({ min: 0, max: 100 })
        .withMessage('Progress must be between 0 and 100'),

    body('structuredData.incident.incidentType')
        .optional()
        .trim()
        .isLength({ max: 100 })
        .withMessage('Incident type must not exceed 100 characters'),
    body('structuredData.incident.severity')
        .optional()
        .isIn(['low', 'medium', 'high', 'critical'])
        .withMessage('Invalid incident severity'),
    body('structuredData.incident.witnesses')
        .optional()
        .isArray()
        .withMessage('Witnesses must be an array'),
    body('structuredData.incident.actionsTaken')
        .optional()
        .isArray()
        .withMessage('Actions taken must be an array'),
    body('structuredData.incident.followUpRequired')
        .optional()
        .isBoolean()
        .withMessage('Follow up required must be a boolean'),

    body('structuredData.medical.vitalSigns.temperature')
        .optional()
        .isFloat({ min: 90, max: 110 })
        .withMessage('Temperature must be between 90 and 110 degrees'),
    body('structuredData.medical.vitalSigns.heartRate')
        .optional()
        .isInt({ min: 30, max: 200 })
        .withMessage('Heart rate must be between 30 and 200 bpm'),
    body('structuredData.medical.vitalSigns.respiratoryRate')
        .optional()
        .isInt({ min: 8, max: 40 })
        .withMessage('Respiratory rate must be between 8 and 40 breaths per minute'),
    body('structuredData.medical.vitalSigns.bloodPressure')
        .optional()
        .trim()
        .matches(/^\d{2,3}\/\d{2,3}$/)
        .withMessage('Blood pressure must be in format XXX/XX'),
    body('structuredData.medical.symptoms')
        .optional()
        .isArray()
        .withMessage('Symptoms must be an array'),
    body('structuredData.medical.medications')
        .optional()
        .isArray()
        .withMessage('Medications must be an array'),
    body('structuredData.medical.concerns')
        .optional()
        .isArray()
        .withMessage('Concerns must be an array'),

    // Custom fields validation
    body('customFields')
        .optional()
        .isArray()
        .withMessage('Custom fields must be an array'),
    body('customFields.*.fieldName')
        .optional()
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage('Field name is required and must not exceed 100 characters'),
    body('customFields.*.fieldType')
        .optional()
        .isIn(['text', 'number', 'boolean', 'date', 'select'])
        .withMessage('Invalid field type')
];



router.use(authMiddleware.protect);


router.post('/', createProgressNoteValidation, ProgressNoteController.createProgressNote)

router.get(
    '/get/:timesheetId',
    [
      param('timesheetId').isMongoId().withMessage('Invalid timesheet ID'),
      query('workerId').isMongoId().withMessage('Invalid worker ID'),
      query('page').optional().isInt({ min: 1 }).withMessage('Page must be >= 1'),
      query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
    ],
    ProgressNoteController.getProgressNotesByTimesheet
  );

// Get single progress note by ID
router.get(
    '/:id',
    [
      param('id').isMongoId().withMessage('Invalid progress note ID'),
      query('includeAuditLogs').optional().isBoolean().withMessage('includeAuditLogs must be boolean')
    ],
    ProgressNoteController.getProgressNoteById
  );

// Update progress note
router.put(
    '/:id',
    createProgressNoteValidation,
    [
      param('id').isMongoId().withMessage('Invalid progress note ID')
    ],
    ProgressNoteController.updateProgressNote
  );

// Delete progress note
router.delete(
    '/:id',
    [
      param('id').isMongoId().withMessage('Invalid progress note ID')
    ],
    ProgressNoteController.deleteProgressNote
  );

// Get audit logs for a specific progress note
router.get(
    '/:id/audit-logs',
    [
      param('id').isMongoId().withMessage('Invalid progress note ID'),
      query('page').optional().isInt({ min: 1 }).withMessage('Page must be >= 1'),
      query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
    ],
    ProgressNoteController.getProgressNoteAuditLogs
  );

module.exports = router;