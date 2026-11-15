const mongoose = require('mongoose');
const validator = require('validator');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { isValidPhoneNumber } = require('libphonenumber-js');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: [true, 'Please provide your email'],
    unique: true, // unique constraint automatically creates an index
    lowercase: true,
    // Removed explicit index: true - unique constraint already creates index
    validate: [validator.isEmail, 'Please provide a valid email']
  },
  authProvider: {
    type: String,
    enum: ['local', 'google'],
    default: 'local',
    select: false
  },
  password: {
    type: String,
    required: [function() { return this.authProvider === 'local'; }, 'Please provide a password'],
    minlength: 8,
    select: false,
    validate: {
      validator: function(password) {
        // Strong password validation: at least one uppercase, one lowercase, one number, one special char
        return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(password);
      },
      message: 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'
    }
  },
  firstName: { 
    type: String, 
    required: true, 
    trim: true,
    maxlength: [50, 'First name cannot be longer than 50 characters']
  },
  lastName: { 
    type: String, 
    required: true, 
    trim: true,
    maxlength: [50, 'Last name cannot be longer than 50 characters']
  },
  phone: { 
    type: String, 
    trim: true,
    validate: {
      validator: function(v) {
        if (!v) return true;
        if (isValidPhoneNumber(v)) return true;
        return /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/.test(v);
      },                      
      message: props => `${props.value} is not a valid phone number!`
    }
  },
  profilePicture: String,
  role: {
    type: String,
    enum: ['worker', 'employer', 'admin', 'client'],
    default: 'worker'
  },
  /**
   * Fine-grained admin capabilities (e.g. timesheet:forceApprove).
   * Checked by careRecordAccess.canForceApproveTimesheet alongside env fallback.
   */
  permissions: {
    type: [String],
    default: [],
  },
  isVerified: { 
    type: Boolean, 
    default: false
  },
  googleId: { 
    type: String, 
    sparse: true // Allows null values and maintains index efficiency
  },
  otp: {
    type: Number,
    select: false
  },
  otpExpires: {
    type: Date,
    select: false
  },
  otpAttempts: {
    type: Number,
    default: 0,
    select: false
  },
  passwordChangedAt: {
    type: Date,
    select: false
  },
  passwordResetToken: {
    type: String,
    select: false
  },
  passwordResetExpires: {
    type: Date,
    select: false
  },
  emailVerificationToken: {
    type: String,
    select: false
  },
  emailVerificationExpires: {
    type: Date,
    select: false
  },
  refreshTokens: [{
    tokenId: { // identifier to find a specific token entry without storing plaintext
      type: String,
      required: true,
    },
    tokenHash: { // bcrypt hash of the refresh token secret
      type: String,
      required: true
    },
    familyId: { // all rotations for a session share the same familyId
      type: String,
      required: true
    },
    createdAt: { type: Date, default: Date.now },
    lastUsedAt: { type: Date },
    rotatedFrom: { type: String },
    rotatedTo: { type: String },
    revokedAt: { type: Date },
    expires: {
      type: Date,
      required: true
    },
    deviceInfo: {
      ip: String,
      userAgent: String,
      deviceId: {
        type: String,
        required: true
      }
    },
    _id: false
  }],
  active: {
    type: Boolean,
    default: true,
    select: false
  },
  onboardingStep: {
    type: String,
    enum: ['profile', 'availability', 'certifications', 'work-history', 'complete'],
    default: 'profile'
  },
  lastActiveAt: {
    type: Date,
    default: Date.now
  },
  accountLocked: {
    type: Boolean,
    default: false
  },
  lockUntil: {
    type: Date,
    select: false
  },
  termsAndConditionsAccepted: {
    type: Boolean,
    default: false,
    select: false
  }
}, { 
  timestamps: true,
  toJSON: { 
    virtuals: true,
    transform: function(doc, ret) {
      delete ret.__v;
      delete ret.refreshTokens;
      delete ret.password;
      delete ret.otpAttempts;
      delete ret.lockUntil;
      delete ret.accountLocked;
      return ret;
    }
  },
  toObject: { 
    virtuals: true,
    transform: function(doc, ret) {
      delete ret.__v;
      delete ret.refreshTokens;
      delete ret.password;
      delete ret.otpAttempts;
      delete ret.lockUntil;
      delete ret.accountLocked;
      return ret;
    }
  }
});

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Compound index for better query performance
userSchema.index({ role: 1, isVerified: 1, active: 1 });
userSchema.index({ role: 1 });
userSchema.index({ lastActiveAt: -1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ 'refreshTokens.tokenId': 1 });
userSchema.index({ 'refreshTokens.familyId': 1 });
userSchema.index({ authProvider: 1 });

// Middleware to hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    this.password = await bcrypt.hash(this.password, 12);
    if (!this.isNew) this.passwordChangedAt = Date.now() - 1000;
    next();
  } catch (err) {
    next(err);
  }
});

// Method to check if password was changed after token was issued
userSchema.methods.changedPasswordAfter = function(JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

// Method to create email verification token
userSchema.methods.createEmailVerificationToken = function() {
  const verificationToken = crypto.randomBytes(32).toString('hex');
  this.emailVerificationToken = crypto
    .createHash('sha256')
    .update(verificationToken)
    .digest('hex');
  this.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  return verificationToken;
};

// Method to verify password
userSchema.methods.correctPassword = async function(candidatePassword, userPassword) {
  // Guard against undefined/null values to avoid bcrypt throwing errors
  if (!candidatePassword || !userPassword) return false;
  return await bcrypt.compare(candidatePassword, userPassword);
};

// Method to generate OTP for password reset
userSchema.methods.createPasswordResetOTP = function() {
  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000);
  this.otp = otp;
  this.otpExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
  // Reset attempts counter when generating new OTP
  this.otpAttempts = 0;
  return otp;
};

// Method to verify OTP with attempt tracking
userSchema.methods.verifyPasswordResetOTP = function(candidateOTP) {
  this.otpAttempts += 1;
  
  // Lock account after 5 failed attempts
  if (this.otpAttempts >= 5) {    
    this.accountLocked = true;
    this.lockUntil = Date.now() + 30 * 60 * 1000; // Lock for 30 minutes
    return false;
  }
  
  return this.otp === parseInt(candidateOTP, 10) && this.otpExpires > Date.now();
};

// Method to check if account is locked
userSchema.methods.isLocked = function() {
  return this.accountLocked && this.lockUntil > Date.now();
};

// Method to clean up expired refresh tokens
userSchema.methods.cleanupRefreshTokens = function() {
  if (this.refreshTokens && this.refreshTokens.length > 0) {
    this.refreshTokens = this.refreshTokens.filter(token => token.expires > Date.now());
  }
};

// Sanitize legacy/invalid refresh token entries before validation to avoid schema errors
userSchema.pre('validate', function(next) {
  if (Array.isArray(this.refreshTokens)) {
    this.refreshTokens = this.refreshTokens.filter((t) => {
      return t && t.tokenId && t.tokenHash && t.familyId && t.expires;
    });
  }
  next();
});

// Query middleware to filter out inactive users
userSchema.pre(/^find/, function(next) {
  this.find({ active: { $ne: false } });
  next();
});

module.exports = mongoose.model('User', userSchema);