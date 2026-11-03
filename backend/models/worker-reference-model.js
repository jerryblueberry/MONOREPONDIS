const mongoose = require('mongoose');

// Response schema (can be moved to its own file if reused)
const referenceResponseSchema = new mongoose.Schema({
  questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  questionText: String,
  questionType: String,
  answer: mongoose.Schema.Types.Mixed,
  skipped: { type: Boolean, default: false },
  timeSpent: Number,
  answeredAt: { type: Date, default: Date.now }
}, { _id: false });

const workerReferenceSchema = new mongoose.Schema({
  worker: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  referenceInfo: {
    name: { type: String, required: true, trim: true },
    company: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    position: { type: String, trim: true },
    relationship: { type: String, trim: true },
    workingPeriod: { from: Date, to: Date }
  },
  questionnaire: { type: mongoose.Schema.Types.ObjectId, ref: 'Questionnaire', required: true },
  status: {
    type: String,
    enum: ['Pending', 'EmailSent', 'Viewed', 'InProgress', 'Completed', 'Rejected', 'Expired', 'Bounced'],
    default: 'Pending'
  },
  statusHistory: [{
    status: String,
    timestamp: { type: Date, default: Date.now },
    notes: String,
    triggeredBy: { type: String, enum: ['system', 'admin', 'reference'] }
  }],
  responses: [referenceResponseSchema],
  progress: {
    totalQuestions: { type: Number, default: 0 },
    answeredQuestions: { type: Number, default: 0 },
    skippedQuestions: { type: Number, default: 0 },
    percentageComplete: { type: Number, default: 0 }
  },
  emailTracking: {
    emailsSent: { type: Number, default: 0 },
    lastEmailSent: Date,
    emailBounced: { type: Boolean, default: false },
    bounceReason: String,
    opened: { type: Boolean, default: false },
    openedAt: Date,
    clicked: { type: Boolean, default: false },
    clickedAt: Date
  },
  verificationToken: { type: String },
  verificationTokenExpires: { type: Date },
  ipAddress: String,
  userAgent: String,
  startedAt: Date,
  completedAt: Date,
  timeSpent: Number,
  scoring: {
    overallRating: Number,
    categoryScores: [{
      category: String,
      score: Number,
      maxScore: Number
    }],
    flaggedResponses: [{
      questionId: mongoose.Schema.Types.ObjectId,
      reason: String,
      severity: { type: String, enum: ['low', 'medium', 'high'] }
    }]
  },
  metadata: {
    browserInfo: String,
    deviceType: String,
    referrer: String,
    language: String,
    timezone: String
  },
  adminNotes: [{
    note: String,
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    addedAt: { type: Date, default: Date.now },
    isPrivate: { type: Boolean, default: false }
  }],
  reminders: [{
    sentAt: Date,
    type: { type: String, enum: ['first_reminder', 'second_reminder', 'final_reminder'] },
    emailId: String
  }],
  integrations: {
    hrSystem: {
      synced: { type: Boolean, default: false },
      syncedAt: Date,
      externalId: String
    },
    backgroundCheck: {
      linked: { type: Boolean, default: false },
      checkId: String,
      status: String
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
workerReferenceSchema.index({ worker: 1, status: 1 });
workerReferenceSchema.index({ verificationToken: 1 });
workerReferenceSchema.index({ verificationTokenExpires: 1 });
workerReferenceSchema.index({ 'referenceInfo.email': 1 });
workerReferenceSchema.index({ createdAt: -1 });
workerReferenceSchema.index({ completedAt: -1 });
workerReferenceSchema.index({ status: 1, createdAt: -1 });
workerReferenceSchema.index({ status: 1, completedAt: -1 });
workerReferenceSchema.index({ 'referenceInfo.name': 1 });
workerReferenceSchema.index({ 'referenceInfo.company': 1 });

// Virtuals
workerReferenceSchema.virtual('completionPercentage').get(function() {
  if (this.progress.totalQuestions === 0) return 0;
  return Math.round((this.progress.answeredQuestions / this.progress.totalQuestions) * 100);
});

workerReferenceSchema.virtual('daysSinceLastActivity').get(function() {
  const lastActivity = this.emailTracking.clickedAt || this.emailTracking.openedAt || this.emailTracking.lastEmailSent || this.createdAt;
  return Math.floor((Date.now() - lastActivity) / (1000 * 60 * 60 * 24));
});

// Pre-save middleware
workerReferenceSchema.pre('save', function(next) {
  if (this.responses && this.responses.length > 0) {
    const totalQuestions = this.progress.totalQuestions || this.responses.length;
    const answeredQuestions = this.responses.filter(r => !r.skipped && r.answer !== null && r.answer !== undefined).length;
    const skippedQuestions = this.responses.filter(r => r.skipped).length;
    this.progress = {
      totalQuestions,
      answeredQuestions,
      skippedQuestions,
      percentageComplete: Math.round((answeredQuestions / totalQuestions) * 100)
    };
  }
  next();
});

// Instance methods
workerReferenceSchema.methods.addResponse = function(questionId, answer, questionText, questionType) {
  const existingIndex = this.responses.findIndex(r => r.questionId.toString() === questionId.toString());
  const responseData = { questionId, questionText, questionType, answer, answeredAt: new Date() };
  if (existingIndex !== -1) {
    this.responses[existingIndex] = responseData;
  } else {
    this.responses.push(responseData);
  }
  return this;
};

workerReferenceSchema.methods.updateStatus = function(newStatus, notes = '', triggeredBy = 'system') {
  this.status = newStatus;
  this.statusHistory.push({
    status: newStatus,
    timestamp: new Date(),
    notes,
    triggeredBy
  });
  if (newStatus === 'Completed') {
    this.completedAt = new Date();
  }
  return this;
};

workerReferenceSchema.methods.isExpired = function() {
  return this.verificationTokenExpires && this.verificationTokenExpires < new Date();
};

workerReferenceSchema.methods.calculateScore = function() {
  if (!this.responses || this.responses.length === 0) return 0;
  const ratingResponses = this.responses.filter(r => r.questionType === 'rating' && !r.skipped);
  if (ratingResponses.length === 0) return 0;
  const totalScore = ratingResponses.reduce((sum, r) => sum + (parseInt(r.answer) || 0), 0);
  return Math.round((totalScore / (ratingResponses.length * 5)) * 100);
};

// Statics
workerReferenceSchema.statics.findPendingReminders = function() {
  const reminderThreshold = new Date();
  reminderThreshold.setDate(reminderThreshold.getDate() - 3);
  return this.find({
    status: { $in: ['EmailSent', 'Viewed', 'InProgress'] },
    'emailTracking.lastEmailSent': { $lt: reminderThreshold },
    'reminders.type': { $ne: 'final_reminder' }
  });
};

workerReferenceSchema.statics.getCompletionStats = function(dateRange) {
  const matchStage = dateRange ? { createdAt: { $gte: dateRange.start, $lte: dateRange.end } } : {};
  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        avgTimeSpent: { $avg: '$timeSpent' }
      }
    },
    {
      $group: {
        _id: null,
        statuses: {
          $push: {
            status: '$_id',
            count: '$count',
            avgTimeSpent: '$avgTimeSpent'
          }
        },
        totalReferences: { $sum: '$count' }
      }
    }
  ]);
};

module.exports = mongoose.model('WorkerReference', workerReferenceSchema);