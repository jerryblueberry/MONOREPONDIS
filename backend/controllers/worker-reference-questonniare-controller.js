// Modern, engaging sample questionnaire for POST /api/references/questionnaires
// {
//   "name": "Modern Reference Check",
//   "description": "A fun, interactive reference check for candidates.",
//   "version": "2.0.0",
//   "category": "reference_check",
//   "questions": [
//     {
//       "text": "How long have you known the candidate?",
//       "type": "text",
//       "required": true,
//       "order": 1,
//       "section": "About the Candidate",
//       "placeholder": "e.g., 2 years, 6 months",
//       "helpText": "Please be as specific as possible."
//     },
//     {
//       "text": "What is your relationship to the candidate?",
//       "type": "single_choice",
//       "required": true,
//       "order": 2,
//       "section": "About the Candidate",
//       "options": [
//         { "value": "supervisor", "label": "Supervisor" },
//         { "value": "colleague", "label": "Colleague" },
//         { "value": "subordinate", "label": "Subordinate" },
//         { "value": "client", "label": "Client" },
//         { "value": "other", "label": "Other" }
//       ]
//     },
//     {
//       "text": "How would you rate the candidate's reliability?",
//       "type": "rating",
//       "required": true,
//       "order": 3,
//       "section": "Performance",
//       "ratingConfig": {
//         "min": 1,
//         "max": 5,
//         "labels": { "min": "Poor", "max": "Excellent" }
//       }
//     },
//     {
//       "text": "Would you recommend this candidate?",
//       "type": "yesno",
//       "required": true,
//       "order": 4,
//       "section": "Recommendation"
//     },
//     {
//       "text": "Any additional comments?",
//       "type": "textarea",
//       "required": false,
//       "order": 5,
//       "section": "Additional Feedback",
//       "placeholder": "Type your comments here...",
//       "helpText": "Optional, but appreciated!"
//     }
//   ],
//   "emailTemplate": {
//     "subject": "Reference Check for {{workerName}}",
//     "greeting": "Dear {{referenceName}},",
//     "introduction": "We value your feedback for {{workerName}}.",
//     "instructions": "Please answer the following questions.",
//     "footer": "Thank you for your time!"
//   },
//   "settings": {
//     "allowSaveProgress": true,
//     "showProgressBar": true,
//     "expirationDays": 14,
//     "requireAllQuestions": false
//   }
// }
const asyncHandler = require('express-async-handler');
const Questionnaire = require('../models/reference-questions-model');
const questionnaireListCache = require('../utils/questionnaireListCache');

// Create a new questionnaire
exports.createQuestionnaire = asyncHandler(async (req, res) => {
  const data = req.body;
  const questionnaire = await Questionnaire.create(data);
  questionnaireListCache.clear();
  res.status(201).json({ 
    questionnaire,
    note: "Use the '_id' field as questionnaireId in all future requests."
  });
});

// Get all questionnaires (optionally filter by category)
exports.getAllQuestionnaires = asyncHandler(async (req, res) => {
  const { category } = req.query;
  const cacheKey = questionnaireListCache.keyFrom({
    category: category || '',
    active: true
  });
  const cached = questionnaireListCache.get(cacheKey);
  if (cached) {
    return res.status(200).json(cached);
  }

  const stamp = questionnaireListCache.generation();
  const questionnaires = await Questionnaire.getActiveQuestionnaires(category).lean();
  const payload = { questionnaires };
  questionnaireListCache.set(cacheKey, payload, stamp);
  res.status(200).json(payload);
});

// Get a single questionnaire by ID
exports.getQuestionnaireById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const questionnaire = await Questionnaire.findById(id).lean();
  if (!questionnaire) return res.status(404).json({ message: 'Questionnaire not found' });
  res.status(200).json({ questionnaire });
});

// Update a questionnaire by ID
exports.updateQuestionnaire = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  const questionnaire = await Questionnaire.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
  if (!questionnaire) return res.status(404).json({ message: 'Questionnaire not found' });
  questionnaireListCache.clear();
  res.status(200).json({ questionnaire });
});

// Deactivate (soft delete) a questionnaire
exports.deactivateQuestionnaire = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const questionnaire = await Questionnaire.findByIdAndUpdate(id, { isActive: false }, { new: true });
  if (!questionnaire) return res.status(404).json({ message: 'Questionnaire not found' });
  questionnaireListCache.clear();
  res.status(200).json({ message: 'Questionnaire deactivated', questionnaire });
});
