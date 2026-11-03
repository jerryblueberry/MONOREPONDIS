const mongoose = require('mongoose');

// Optionally, move questionSchema to its own file if reused elsewhere
const questionSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true },
  type: { 
    type: String, 
    enum: ['text', 'textarea', 'yesno', 'rating', 'date', 'multiple_choice', 'single_choice', 'number', 'email', 'phone'],
    default: 'text' 
  },
  required: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
  section: { type: String, trim: true, default: 'General' },
  options: [{
    value: String,
    label: String,
    order: { type: Number, default: 0 }
  }],
  ratingConfig: {
    min: { type: Number, default: 1 },
    max: { type: Number, default: 5 },
    labels: { min: String, max: String }
  },
  validation: {
    minLength: Number,
    maxLength: Number,
    pattern: String
  },
  conditionalLogic: {
    showIf: {
      questionId: mongoose.Schema.Types.ObjectId,
      operator: { type: String, enum: ['equals', 'not_equals', 'contains', 'greater_than', 'less_than'] },
      value: mongoose.Schema.Types.Mixed
    }
  },
  helpText: String,
  placeholder: String,
  isActive: { type: Boolean, default: true }
}, { _id: true });

const questionnaireSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  version: { type: String, required: true, default: '1.0.0' },
  category: {
    type: String,
    enum: ['reference_check', 'skill_assessment', 'background_check', 'general'],
    default: 'reference_check'
  },
  questions: [questionSchema],
  emailTemplate: {
    subject: { type: String, default: 'Reference Check Request for {{workerName}}' },
    greeting: { type: String, default: 'Dear {{referenceName}},' },
    introduction: { type: String, default: 'We are conducting a reference check for {{workerName}}...' },
    instructions: { type: String, default: 'Please click the link below...' },
    footer: { type: String, default: 'Thank you for your time...' },
    reminderSchedule: [{
      days: { type: Number, required: true },
      subject: String,
      message: String
    }]
  },
  settings: {
    allowSaveProgress: { type: Boolean, default: true },
    showProgressBar: { type: Boolean, default: true },
    randomizeQuestions: { type: Boolean, default: false },
    timeLimit: Number,
    expirationDays: { type: Number, default: 14 },
    requireAllQuestions: { type: Boolean, default: false },
    allowAnonymous: { type: Boolean, default: false }
  },
  analytics: {
    totalSent: { type: Number, default: 0 },
    totalCompleted: { type: Number, default: 0 },
    averageCompletionTime: Number,
    completionRate: { type: Number, default: 0 }
  },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastModifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
questionnaireSchema.index({ name: 1, version: 1 });
questionnaireSchema.index({ category: 1, isActive: 1 });
questionnaireSchema.index({ createdAt: -1 });

// Statics/Methods
questionnaireSchema.statics.getActiveQuestionnaires = function(category) {
  const query = { isActive: true };
  if (category) query.category = category;
  return this.find(query)
    .select('-__v')
    .sort({ createdAt: -1 });
};

questionnaireSchema.methods.updateAnalytics = function(completed = false, completionTime = null) {
  this.analytics.totalSent += 1;
  if (completed) {
    this.analytics.totalCompleted += 1;
    if (completionTime) {
      this.analytics.averageCompletionTime = 
        ((this.analytics.averageCompletionTime || 0) * (this.analytics.totalCompleted - 1) + completionTime) / this.analytics.totalCompleted;
    }
  }
  this.analytics.completionRate = (this.analytics.totalCompleted / this.analytics.totalSent) * 100;
  return this;
};

module.exports = mongoose.model('Questionnaire', questionnaireSchema);