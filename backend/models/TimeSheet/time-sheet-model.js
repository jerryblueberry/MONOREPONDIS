const mongoose = require('mongoose');

const timesheetSchema = new mongoose.Schema({
  // Multi-tenancy support
//   organizationId: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'Organization',
//     required: true,
//     index: true
//   },
  
  // Worker information
  workerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Client information (optional)
//   clientId: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: 'Client',
//     sparse: true,
//     index: true
//   },
clientName: {
    type: String,
    maxlength: 200
  },
  
  // Time tracking
  clockIn: {
    type: Date,
    required: true
  },
  clockOut: {
    type: Date,
    validate: {
      validator: function(value) {
        if (!value) return true; // allow empty clockOut
        if (!this.clockIn) return true; // no clockIn yet, skip
        return value > this.clockIn;
      },
      message: 'Clock out time must be after clock in time'
    }
  },
  
  // Calculated fields
  totalHours: {
    type: Number,
    default: 0,
    min: 0
    // removed max: 24 to allow overnight shifts
  },
  
  // Break time tracking
  breaks: {
    type: [{
      startTime: { type: Date, required: true },
      endTime: { type: Date, required: true },
      duration: { type: Number, required: true }, // in minutes
      reason: { type: String, maxlength: 100 }
    }],
    default: []
  },
  
  // Location tracking
  location: {
    address: { type: String, maxlength: 200 },
    coordinates: {
      latitude: { type: Number, min: -90, max: 90 },
      longitude: { type: Number, min: -180, max: 180 }
    },
    geoFenced: { type: Boolean, default: false }
  },
  
  // Work details
  workType: {
    type: String,
    enum: ['support', 'care', 'administrative', 'training', 'travel', 'other'],
    required: true
  },
  
  // Status tracking
  status: {
    type: String,
    enum: ['draft', 'submitted', 'approved', 'rejected', 'pending_review'],
    default: 'draft'
  },
  
  // Approval workflow
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedAt: Date,
  rejectionReason: { type: String, maxlength: 500 },
  
  // Billing and payroll
  hourlyRate: { type: Number, min: 0 },
  totalPay: { type: Number, min: 0 },
  billable: { type: Boolean, default: true }, 
  
  // Metadata
  notes: { type: String, maxlength: 1000 },
  tags: {
    type: [{ type: String, maxlength: 50 }],
    default: []
  },
  
  // Audit trail
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
// timesheetSchema.index({ organizationId: 1, workerId: 1, clockIn: -1 });
// timesheetSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
// timesheetSchema.index({ organizationId: 1, clientId: 1, clockIn: -1 });
// timesheetSchema.index({ organizationId: 1, workType: 1, clockIn: -1 });


//  New INDEXING  for the removed the client Id and the Organization ID
timesheetSchema.index({  workerId: 1, clockIn: -1 });
timesheetSchema.index({ workerId: 1, createdAt: -1 });
timesheetSchema.index({ workerId: 1, status: 1 });
timesheetSchema.index({  status: 1, createdAt: -1 });
timesheetSchema.index({  clientName: 1, clockIn: -1 });
timesheetSchema.index({ workType: 1, clockIn: -1 });
// Virtual for duration calculation (in minutes)
timesheetSchema.virtual('duration').get(function() {
  if (this.clockOut && this.clockIn) {
    return Math.round((this.clockOut - this.clockIn) / (1000 * 60));
  }
  return 0;
});

// Virtual populate for related Progress Notes
timesheetSchema.virtual('progressNotes', {
  ref: 'ProgressNote',
  localField: '_id',
  foreignField: 'timesheetId',
  justOne: false,
  options: { sort: { createdAt: -1 } }
});

// Pre-save middleware to calculate total hours and pay
timesheetSchema.pre('save', function(next) {
  if (this.clockOut && this.clockIn) {
    const durationHours = (this.clockOut - this.clockIn) / (1000 * 60 * 60); // hours
    const breakTimeHours = (this.breaks && this.breaks.length) 
      ? this.breaks.reduce((total, br) => total + (br.duration / 60), 0) 
      : 0;
    
    this.totalHours = Math.max(0, durationHours - breakTimeHours);
    
    if (this.hourlyRate != null) {
      this.totalPay = Math.round(this.totalHours * this.hourlyRate * 100) / 100; // round to 2 decimals
    }
  }
  next();
});

module.exports = mongoose.model('Timesheet', timesheetSchema);
// client ndis number
//  service type and other infos
//  Need to add later pricebook