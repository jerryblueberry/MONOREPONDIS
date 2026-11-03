/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT INVOICE MODEL
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Client invoice schema for billing and payment tracking
 * Supports multiple invoice statuses and payment tracking for client invoices
 * 
 * Note: This is specifically for client invoices. Worker invoices may have
 * a separate model (worker-invoice-model.js) in the future.
 * 
 * @module models/client-invoice-model
 */

const mongoose = require('mongoose');

const CLIENT_INVOICE_STATUSES = [
  'draft',
  'sent',
  'viewed',
  'paid',
  'overdue',
  'cancelled',
  'refunded',
];

const CLIENT_PAYMENT_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
  'refunded',
];

const clientInvoiceSchema = new mongoose.Schema(
  {
    // Client reference
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      // Index defined in compound indexes below
    },
    
    // Invoice identification
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      // Index defined separately below (unique constraint creates index automatically)
      trim: true,
    },
    
    // Invoice dates
    invoiceDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    paidDate: {
      type: Date,
    },
    
    // Status tracking
    status: {
      type: String,
      enum: CLIENT_INVOICE_STATUSES,
      default: 'draft',
      required: true,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: CLIENT_PAYMENT_STATUSES,
      default: 'pending',
      index: true,
    },
    
    // Financial information
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    tax: {
      type: Number,
      default: 0,
      min: 0,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    balance: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'AUD',
      uppercase: true,
    },
    
    // Invoice items
    items: [
      {
        description: {
          type: String,
          required: true,
          trim: true,
        },
        quantity: {
          type: Number,
          required: true,
          min: 0,
        },
        unitPrice: {
          type: Number,
          required: true,
          min: 0,
        },
        total: {
          type: Number,
          required: true,
          min: 0,
        },
        serviceDate: {
          type: Date,
        },
        notes: {
          type: String,
          trim: true,
        },
      },
    ],
    
    // Billing information (snapshot at time of invoice creation)
    billingInfo: {
      invoiceEmail: {
        type: String,
        trim: true,
      },
      billingAddress: {
        street: { type: String, trim: true },
        suburb: { type: String, trim: true },
        state: { type: String, trim: true },
        postcode: { type: String, trim: true },
      },
    },
    
    // Payment information
    paymentMethod: {
      type: String,
      enum: ['invoice', 'credit_card', 'direct_debit', 'manual', 'other'],
    },
    paymentReference: {
      type: String,
      trim: true,
    },
    paymentNotes: {
      type: String,
      trim: true,
    },
    
    // Related resources
    relatedJob: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
    },
    relatedTimesheets: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TimeSheet',
      },
    ],
    
    // Document storage
    pdfUrl: {
      type: String,
      trim: true,
    },
    pdfPublicId: {
      type: String,
      trim: true,
    },
    
    // Notes and metadata
    notes: {
      type: String,
      trim: true,
    },
    internalNotes: {
      type: String,
      trim: true,
    },
    
    // Tracking
    sentAt: {
      type: Date,
    },
    viewedAt: {
      type: Date,
    },
    reminderSentAt: {
      type: Date,
    },
    
    // Audit trail
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes for performance
// Note: clientId is indexed via compound indexes below
// Note: invoiceNumber is automatically indexed by unique constraint, no need for duplicate
clientInvoiceSchema.index({ clientId: 1, invoiceDate: -1 });
clientInvoiceSchema.index({ clientId: 1, status: 1 });
clientInvoiceSchema.index({ clientId: 1, paymentStatus: 1 });
// Removed duplicate invoiceNumber index - unique constraint already creates it
clientInvoiceSchema.index({ dueDate: 1, status: 1 }); // For overdue queries

// Virtual for days overdue
clientInvoiceSchema.virtual('daysOverdue').get(function () {
  if (this.status !== 'overdue' && this.status !== 'sent') return 0;
  if (!this.dueDate) return 0;
  const now = new Date();
  const due = new Date(this.dueDate);
  const diff = Math.floor((now - due) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
});

// Virtual for isOverdue
clientInvoiceSchema.virtual('isOverdue').get(function () {
  if (this.status === 'paid' || this.status === 'cancelled') return false;
  if (!this.dueDate) return false;
  return new Date() > new Date(this.dueDate);
});

// Pre-save hook to update balance
clientInvoiceSchema.pre('save', function (next) {
  // Calculate balance
  this.balance = this.total - this.amountPaid;
  
  // Auto-update status based on payment
  if (this.amountPaid >= this.total && this.total > 0) {
    this.status = 'paid';
    this.paymentStatus = 'completed';
    if (!this.paidDate) {
      this.paidDate = new Date();
    }
  } else if (this.amountPaid > 0 && this.amountPaid < this.total) {
    this.paymentStatus = 'processing';
  }
  
  // Auto-update overdue status
  if (this.isOverdue && this.status !== 'paid' && this.status !== 'cancelled') {
    this.status = 'overdue';
  }
  
  next();
});

// Static method to generate invoice number
clientInvoiceSchema.statics.generateInvoiceNumber = async function () {
  const year = new Date().getFullYear();
  const prefix = `CLI-INV-${year}-`; // CLI prefix for Client Invoice
  
  // Find the last invoice for this year
  const lastInvoice = await this.findOne({
    invoiceNumber: new RegExp(`^${prefix}`),
  })
    .sort({ invoiceNumber: -1 })
    .select('invoiceNumber')
    .lean();
  
  let sequence = 1;
  if (lastInvoice) {
    const lastSeq = parseInt(lastInvoice.invoiceNumber.split('-').pop(), 10);
    if (!isNaN(lastSeq)) {
      sequence = lastSeq + 1;
    }
  }
  
  return `${prefix}${sequence.toString().padStart(6, '0')}`;
};

module.exports = mongoose.model('ClientInvoice', clientInvoiceSchema);
module.exports.CLIENT_INVOICE_STATUSES = CLIENT_INVOICE_STATUSES;
module.exports.CLIENT_PAYMENT_STATUSES = CLIENT_PAYMENT_STATUSES;

