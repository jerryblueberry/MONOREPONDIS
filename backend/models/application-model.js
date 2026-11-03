const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema({
  job: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Job',
    required: true
  },
  worker: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  coverLetter: {
    type: String,
    required: true
  },
  proposedRate: {
    type: Number,
    required: true
  },
  availability: [{
    date: Date,
    startTime: String,
    endTime: String
  }],
  status: {
    type: String,
    enum: ['pending', 'viewed', 'shortlisted', 'rejected', 'hired', 'withdrawn'],
    default: 'pending'
  },
  notes: {
    type: String
  },
  employerFeedback: {
    type: String
  },
  appliedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Unique compound index to prevent duplicate applications
applicationSchema.index({ job: 1, worker: 1 }, { unique: true });

module.exports = mongoose.model('Application', applicationSchema);