const mongoose = require('mongoose');

const progressNoteSchema = new mongoose.Schema({
  // Multi-tenancy support
//   organizationId: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'Organization',
//     required: true,
//     index: true
//   },

  // Relationships
  workerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
//   clientId: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'Client',
//     required: true,
//     index: true
//   },

clientName: {
    type: String,
    maxlength: 200
  },
  
  timesheetId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Timesheet'
  },

  // Core content
  title: {
    type: String,
    required: true,
    maxlength: 200,
    trim: true
  },
  content: {
    type: String,
    required: true,
    maxlength: 5000,
    trim: true
  },

  // Categorization
  category: {
    type: String,
    enum: ['daily_activities', 'behavioral_observations', 'medical_notes', 
           'goals_progress', 'incidents', 'medications', 'appointments', 'other'],
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },

  // Structured data for different note types
  structuredData: {
    behaviors: {
      type: [{
        behavior: String,
        frequency: String,
        triggers: [String],
        interventions: [String]
      }],
      default: []
    },

    goals: {
      type: [{
        goalId: mongoose.Schema.Types.ObjectId,
        progress: { type: Number, min: 0, max: 100 },
        notes: String
      }],
      default: []
    },

    incident: {
      incidentType: { type: String },  // renamed from `type` to avoid conflict
      severity: String,
      witnesses: { type: [String], default: [] },
      actionsTaken: { type: [String], default: [] },
      followUpRequired: Boolean
    },

    medical: {
      vitalSigns: {
        temperature: Number,
        bloodPressure: String,
        heartRate: Number,
        respiratoryRate: Number
      },
      symptoms: { type: [String], default: [] },
      medications: { type: [String], default: [] },
      concerns: { type: [String], default: [] }
    }
  },

  // Media attachments
  attachments: {
    type: [{
      filename: String,
      originalName: String,
      mimeType: String,
      size: Number,
      url: String,
      uploadedAt: { type: Date, default: Date.now }
    }],
    default: []
  },

  // Privacy and sharing
  confidentialityLevel: {
    type: String,
    enum: ['public', 'internal', 'restricted', 'confidential'],
    default: 'internal',
    index: true
  },
  sharedWith: {
    type: [{
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      role: String,
      sharedAt: { type: Date, default: Date.now },
      permissions: {
        read: { type: Boolean, default: true },
        edit: { type: Boolean, default: false },
        share: { type: Boolean, default: false }
      }
    }],
    default: []
  },

  // Workflow
  status: {
    type: String,
    enum: ['draft', 'submitted', 'reviewed', 'approved', 'archived'],
    default: 'draft'
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reviewedAt: Date,
  reviewNotes: { type: String, maxlength: 500 },

  // Templates and forms
  templateId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProgressNoteTemplate'
  },
  customFields: {
    type: [{
      fieldName: String,
      fieldType: String,
      value: mongoose.Schema.Types.Mixed
    }],
    default: []
  },

  // Analytics and tracking
  tags: {
    type: [{ type: String, maxlength: 50 }],
    default: []
  },
  readCount: { type: Number, default: 0 },
  lastReadAt: Date,

  // Audit trail
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  version: { type: Number, default: 1 }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for advanced filtering and searching
// progressNoteSchema.index({ organizationId: 1, clientId: 1, createdAt: -1 });
// progressNoteSchema.index({ organizationId: 1, workerId: 1, createdAt: -1 });
// progressNoteSchema.index({ organizationId: 1, category: 1, priority: 1 });
// progressNoteSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
// progressNoteSchema.index({ organizationId: 1, tags: 1 });
// progressNoteSchema.index({ 
//   title: 'text', 
//   content: 'text', 
//   tags: 'text' 
// }, {
//   weights: { title: 3, content: 2, tags: 1 }
// });

// INdex new after removing the clientId and the organizationId
progressNoteSchema.index({ clientName: 1, createdAt: -1 });
progressNoteSchema.index({ clientName: 1, workerId: 1, createdAt: -1 });
progressNoteSchema.index({ clientName: 1, category: 1, priority: 1 });
progressNoteSchema.index({ status: 1, createdAt: -1 });
progressNoteSchema.index({  tags: 1 });
progressNoteSchema.index({ 
  title: 'text', 
  content: 'text', 
  tags: 'text' 
}, {
  weights: { title: 3, content: 2, tags: 1 }
});
// On ProgressNote schema
progressNoteSchema.index({ workerId: 1, timesheetId: 1, createdAt: -1 });



module.exports = mongoose.model('ProgressNote', progressNoteSchema);
