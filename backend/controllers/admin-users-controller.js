const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const validator = require('validator');
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const User = require('../models/user-model');
const WorkerProfile = require('../models/worker-profile-model');
const ClientProfile = require('../models/client-profile-model');
const Timesheet = require('../models/TimeSheet/time-sheet-model');
const WorkerReference = require('../models/worker-reference-model');
const AppError = require('../utils/appError');
const { authLogger } = require('../config/logger');
const { getPaginationOptions, prepareSearchTerm } = require('../utils/queryHelpers');
const { sendRegistrationMail } = require('../utils/mailer');
const { verificationLink } = require('../utils/verificationLink');

const ROLES = ['worker', 'client', 'employer', 'admin'];
const AUTH_PROVIDERS = ['local', 'google'];
const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name: { lastName: 1, firstName: 1 },
  email: { email: 1 },
  lastActive: { lastActiveAt: -1, createdAt: -1 }
};

const ROLE_LABELS = {
  worker: 'Worker',
  client: 'Client',
  employer: 'Employer',
  admin: 'Admin'
};

const PROVIDER_LABELS = {
  local: 'Email',
  google: 'Google'
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const readBoolean = (value, field, next) => {
  if (value === undefined || value === '') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  next(new AppError(`${field} must be true or false`, 400));
  return null;
};

const KNOWN_PERMISSIONS = Object.freeze([
  'timesheet:forceApprove',
  'document:verify',
  'worker:approve',
  'queues:manage',
  'compliance:read',
  'matching:read',
  'platform:settings',
  'incidents:manage',
  'audit:read',
  'insights:read',
]);

const toUserRow = (doc) => ({
  id: doc._id,
  firstName: doc.firstName,
  lastName: doc.lastName,
  fullName: `${doc.firstName || ''} ${doc.lastName || ''}`.trim(),
  email: doc.email,
  phone: doc.phone || null,
  role: doc.role,
  permissions: Array.isArray(doc.permissions) ? doc.permissions : [],
  isVerified: Boolean(doc.isVerified),
  active: doc.active !== false,
  accountLocked: Boolean(doc.accountLocked),
  authProvider: doc.authProvider || 'local',
  onboardingStep: doc.onboardingStep || null,
  lastActiveAt: doc.lastActiveAt || null,
  createdAt: doc.createdAt,
  profilePicture: doc.profilePicture || null
});

const withCounts = (values, labels, grouped) => {
  const counts = new Map(grouped.map((row) => [row._id, row.count]));
  return values.map((value) => ({
    value,
    label: labels[value],
    count: counts.get(value) || 0
  }));
};

// Admin directory. Aggregation skips the User find hook that hides deactivated accounts.
exports.listUsers = asyncHandler(async (req, res, next) => {
  const { page, limit, skip } = getPaginationOptions(req.query);
  const filter = {};

  if (req.query.role) {
    if (!ROLES.includes(req.query.role)) {
      return next(new AppError(`role must be one of: ${ROLES.join(', ')}`, 400));
    }
    filter.role = req.query.role;
  }

  const isVerified = readBoolean(req.query.isVerified, 'isVerified', next);
  if (isVerified === null) return;
  if (isVerified !== undefined) filter.isVerified = isVerified;

  const active = readBoolean(req.query.active, 'active', next);
  if (active === null) return;
  if (active === true) filter.active = { $ne: false };
  if (active === false) filter.active = false;

  const accountLocked = readBoolean(req.query.accountLocked, 'accountLocked', next);
  if (accountLocked === null) return;
  if (accountLocked !== undefined) filter.accountLocked = accountLocked;

  if (req.query.authProvider) {
    if (!AUTH_PROVIDERS.includes(req.query.authProvider)) {
      return next(new AppError(`authProvider must be one of: ${AUTH_PROVIDERS.join(', ')}`, 400));
    }
    filter.authProvider = req.query.authProvider;
  }

  const sortKey = req.query.sort || 'newest';
  if (!SORTS[sortKey]) {
    return next(new AppError(`sort must be one of: ${Object.keys(SORTS).join(', ')}`, 400));
  }

  const search = prepareSearchTerm(req.query.search);
  if (search) {
    const pattern = escapeRegex(search);
    const regex = new RegExp(pattern, 'i');
    const clauses = [
      { email: regex },
      { firstName: regex },
      { lastName: regex },
      { phone: regex }
    ];
    const [first, ...rest] = search.split(' ');
    if (rest.length) {
      clauses.push({
        firstName: new RegExp(`^${escapeRegex(first)}`, 'i'),
        lastName: new RegExp(escapeRegex(rest.join(' ')), 'i')
      });
    }
    filter.$or = clauses;
  }

  const roleMatch = { ...filter };
  delete roleMatch.role;
  const providerMatch = { ...filter };
  delete providerMatch.authProvider;

  const [pageResult, roleGroups, providerGroups] = await Promise.all([
    User.aggregate([
      { $match: filter },
      {
        $facet: {
          items: [
            { $sort: SORTS[sortKey] },
            { $skip: skip },
            { $limit: limit },
            {
              $project: {
                firstName: 1,
                lastName: 1,
                email: 1,
                phone: 1,
                role: 1,
                isVerified: 1,
                active: 1,
                accountLocked: 1,
                authProvider: 1,
                onboardingStep: 1,
                lastActiveAt: 1,
                createdAt: 1,
                profilePicture: 1
              }
            }
          ],
          total: [{ $count: 'count' }]
        }
      }
    ]),
    User.aggregate([
      { $match: roleMatch },
      { $group: { _id: '$role', count: { $sum: 1 } } }
    ]),
    User.aggregate([
      { $match: providerMatch },
      { $group: { _id: '$authProvider', count: { $sum: 1 } } }
    ])
  ]);

  const total = pageResult[0]?.total[0]?.count || 0;
  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  res.status(200).json({
    status: 'success',
    data: (pageResult[0]?.items || []).map(toUserRow),
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
      sort: sortKey,
      search
    },
    filters: {
      roles: withCounts(ROLES, ROLE_LABELS, roleGroups),
      authProviders: withCounts(AUTH_PROVIDERS, PROVIDER_LABELS, providerGroups),
      verified: [
        { value: 'true', label: 'Verified' },
        { value: 'false', label: 'Unverified' }
      ],
      active: [
        { value: 'true', label: 'Active' },
        { value: 'false', label: 'Deactivated' }
      ],
      accountLocked: [
        { value: 'false', label: 'Unlocked' },
        { value: 'true', label: 'Locked' }
      ]
    }
  });
});

const userId = (value, next) => {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    next(new AppError('User id is not valid', 400));
    return null;
  }
  return new mongoose.Types.ObjectId(value);
};

const loadAccount = async (id) => {
  const [doc] = await User.aggregate([
    { $match: { _id: id } },
    {
      $project: {
        firstName: 1,
        lastName: 1,
        email: 1,
        phone: 1,
        role: 1,
        permissions: 1,
        isVerified: 1,
        active: 1,
        accountLocked: 1,
        authProvider: 1,
        onboardingStep: 1,
        lastActiveAt: 1,
        createdAt: 1,
        updatedAt: 1,
        profilePicture: 1,
        termsAndConditionsAccepted: 1,
        openSessions: {
          $size: {
            $filter: {
              input: { $ifNull: ['$refreshTokens', []] },
              as: 'token',
              cond: {
                $and: [
                  { $eq: [{ $ifNull: ['$$token.revokedAt', null] }, null] },
                  { $gt: ['$$token.expires', new Date()] }
                ]
              }
            }
          }
        }
      }
    }
  ]);
  return doc;
};

const RECENT_LIMIT = 5;

const toWorkerSummary = (worker) => {
  if (!worker) return null;
  return {
    id: String(worker._id),
    hourlyRate: worker.expectedHourlyRate ?? null,
    residencyStatus: worker.residencyStatus || null,
    suburb: worker.availability?.suburb || null,
    travelKm: worker.availability?.kmWillingToTravel ?? null,
    skills: (worker.skillTags || []).filter(Boolean).slice(0, 8),
    languages: (worker.languages || [])
      .map((item) => ({ language: item.language, proficiency: item.proficiency }))
      .filter((item) => item.language)
      .slice(0, 6),
    verification: worker.verificationStatus?.overall || null,
    completeness: worker.profileCompleteness?.percentage ?? null
  };
};

const toClientSummary = (client) => {
  if (!client) return null;
  return {
    status: client.status || null,
    accountType: client.accountType || null,
    organizationName: client.organizationName || null,
    ndisNumber: client.ndisNumber || null,
    suburb: client.address?.suburb || null,
    state: client.address?.state || null
  };
};

const relatedRecords = async (id) => {
  const safe = (promise) => promise.catch(() => null);
  const [worker, client, timesheetCount, timesheets, referenceCount, references] = await Promise.all([
    safe(WorkerProfile.findOne({ user: id }).select(
      'expectedHourlyRate residencyStatus skillTags languages verificationStatus.overall profileCompleteness.percentage availability.suburb availability.kmWillingToTravel'
    ).lean()),
    safe(ClientProfile.findOne({ user: id }).select(
      'status accountType organizationName ndisNumber address.suburb address.state'
    ).lean()),
    safe(Timesheet.countDocuments({ workerId: id })),
    safe(Timesheet.find({ workerId: id })
      .select('clockIn clientName workType status totalHours')
      .sort({ clockIn: -1 })
      .limit(RECENT_LIMIT)
      .lean()),
    safe(WorkerReference.countDocuments({ worker: id })),
    safe(WorkerReference.find({ worker: id })
      .select('referenceInfo.name referenceInfo.company referenceInfo.relationship status')
      .sort({ createdAt: -1 })
      .limit(RECENT_LIMIT)
      .lean())
  ]);

  return {
    workerProfile: toWorkerSummary(worker),
    clientProfile: toClientSummary(client),
    timesheets: {
      total: timesheetCount || 0,
      recent: (timesheets || []).map((row) => ({
        id: String(row._id),
        clockIn: row.clockIn,
        clientName: row.clientName || null,
        workType: row.workType || null,
        status: row.status || null,
        totalHours: row.totalHours ?? null
      }))
    },
    references: {
      total: referenceCount || 0,
      recent: (references || []).map((row) => ({
        id: String(row._id),
        name: row.referenceInfo?.name || null,
        company: row.referenceInfo?.company || null,
        relationship: row.referenceInfo?.relationship || null,
        status: row.status || null
      }))
    }
  };
};

const toUserDetail = (doc, related) => ({
  ...toUserRow(doc),
  updatedAt: doc.updatedAt,
  termsAccepted: Boolean(doc.termsAndConditionsAccepted),
  openSessions: doc.openSessions || 0,
  related
});

exports.getUser = asyncHandler(async (req, res, next) => {
  const id = userId(req.params.id, next);
  if (!id) return;
  const doc = await loadAccount(id);
  if (!doc) return next(new AppError('User not found', 404));
  res.status(200).json({
    status: 'success',
    data: toUserDetail(doc, await relatedRecords(id))
  });
});

/**
 * Compliance activity for one account (onboarding + profile + admin account changes).
 * Additive read — does not alter account or onboarding data.
 */
exports.getUserActivity = asyncHandler(async (req, res, next) => {
  const id = userId(req.params.id, next);
  if (!id) return;
  const exists = await User.exists({ _id: id });
  if (!exists) return next(new AppError('User not found', 404));

  const workerAuditService = require('../services/workerAuditService');
  const data = await workerAuditService.getActivityForUser(id, {
    page: req.query.page,
    limit: req.query.limit,
  });

  res.status(200).json({
    status: 'success',
    data,
  });
});

const ACCOUNT_FIELDS = ['active', 'accountLocked', 'isVerified', 'permissions'];

exports.updateUserAccount = asyncHandler(async (req, res, next) => {
  const id = userId(req.params.id, next);
  if (!id) return;

  const unknown = Object.keys(req.body || {}).filter((key) => !ACCOUNT_FIELDS.includes(key));
  if (unknown.length) {
    return next(new AppError(`Only ${ACCOUNT_FIELDS.join(', ')} can be changed here`, 400));
  }

  const updates = {};
  for (const field of ['active', 'accountLocked', 'isVerified']) {
    if (req.body[field] === undefined) continue;
    if (typeof req.body[field] !== 'boolean') {
      return next(new AppError(`${field} must be true or false`, 400));
    }
    updates[field] = req.body[field];
  }

  if (req.body.permissions !== undefined) {
    if (!Array.isArray(req.body.permissions)) {
      return next(new AppError('permissions must be an array of strings', 400));
    }
    const nextPerms = [...new Set(req.body.permissions.map(String))];
    const invalid = nextPerms.filter((p) => !KNOWN_PERMISSIONS.includes(p));
    if (invalid.length) {
      return next(new AppError(`Unknown permissions: ${invalid.join(', ')}`, 400));
    }
    updates.permissions = nextPerms;
  }

  if (!Object.keys(updates).length) {
    return next(new AppError(`Send one of: ${ACCOUNT_FIELDS.join(', ')}`, 400));
  }

  const isSelf = String(req.user._id) === String(id);
  if (isSelf && (updates.active === false || updates.accountLocked === true)) {
    return next(new AppError('You cannot deactivate or lock your own account', 400));
  }
  if (updates.accountLocked === false) updates.lockUntil = null;

  const beforeDoc = await User.findById(id).select('active accountLocked isVerified permissions').lean();
  const result = await User.updateOne({ _id: id }, { $set: updates });
  if (!result.matchedCount) return next(new AppError('User not found', 404));

  const previous = {};
  for (const field of Object.keys(updates)) {
    previous[field] = beforeDoc ? beforeDoc[field] : undefined;
  }
  const workerAuditService = require('../services/workerAuditService');
  workerAuditService.logAccountChange({
    subjectUserId: id,
    actorId: req.user._id,
    updates,
    previous,
  }).catch(() => {});

  const doc = await loadAccount(id);
  res.status(200).json({
    status: 'success',
    data: toUserDetail(doc, await relatedRecords(id))
  });
});

const CREATE_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'password', 'role', 'isVerified'];
const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

exports.createUser = asyncHandler(async (req, res, next) => {
  const unknown = Object.keys(req.body || {}).filter((key) => !CREATE_FIELDS.includes(key));
  if (unknown.length) {
    return next(new AppError(`Only ${CREATE_FIELDS.join(', ')} can be set here`, 400));
  }

  const firstName = String(req.body.firstName || '').trim();
  const lastName = String(req.body.lastName || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const phoneInput = String(req.body.phone || '').trim();
  let phone = '';
  if (phoneInput) {
    const parsed = parsePhoneNumberFromString(phoneInput);
    if (!parsed || !parsed.isValid()) {
      return next(new AppError('Phone number is not valid for the selected country', 400));
    }
    phone = parsed.number;
  }
  const password = req.body.password;
  const role = req.body.role;
  const adminId = String(req.user?._id || '');

  if (!firstName || !lastName) {
    return next(new AppError('First name and last name are required', 400));
  }
  if (firstName.length > 50 || lastName.length > 50) {
    return next(new AppError('Names cannot be longer than 50 characters', 400));
  }
  if (!validator.isEmail(email)) {
    return next(new AppError('Please provide a valid email', 400));
  }
  if (!ROLES.includes(role)) {
    return next(new AppError(`role must be one of: ${ROLES.join(', ')}`, 400));
  }
  if (typeof password !== 'string' || !PASSWORD_RULE.test(password)) {
    return next(new AppError('Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and one of @$!%*?&', 400));
  }
  let isVerified = true;
  if (req.body.isVerified !== undefined) {
    if (typeof req.body.isVerified !== 'boolean') {
      return next(new AppError('isVerified must be true or false', 400));
    }
    isVerified = req.body.isVerified;
  }

  try {
    const created = await User.create({
      email,
      password,
      firstName,
      lastName,
      ...(phone ? { phone } : {}),
      role,
      authProvider: 'local',
      isVerified,
      active: true
    });

    let verificationEmail = { status: 'skipped', sent: false };
    if (!isVerified) {
      try {
        const verificationToken = created.createEmailVerificationToken();
        await created.save({ validateBeforeSave: false });
        const url = verificationLink(verificationToken, created.role);
        const mailResult = await sendRegistrationMail({
          email: created.email,
          subject: 'Verify your AecusCare email',
          message: url
        });
        if (mailResult && mailResult.success === false) {
          verificationEmail = {
            status: 'failed',
            sent: false,
            error: mailResult.error || 'Email delivery failed'
          };
          authLogger.error('Admin create user: verification email failed', {
            adminId,
            userId: String(created._id),
            email: created.email,
            error: mailResult.error,
            errorCode: mailResult.errorCode
          });
        } else {
          verificationEmail = { status: 'sent', sent: true };
          authLogger.info('Admin create user: verification email sent', {
            adminId,
            userId: String(created._id),
            email: created.email,
            role: created.role,
            messageId: mailResult?.messageId
          });
        }
      } catch (mailError) {
        verificationEmail = {
          status: 'failed',
          sent: false,
          error: mailError.message || 'Email delivery failed'
        };
        authLogger.error('Admin create user: verification email exception', {
          adminId,
          userId: String(created._id),
          email: created.email,
          error: mailError.message
        });
      }
    } else {
      authLogger.info('Admin create user: marked verified, email skipped', {
        adminId,
        userId: String(created._id),
        email: created.email,
        role: created.role
      });
    }

    authLogger.info('Admin created user', {
      adminId,
      userId: String(created._id),
      email: created.email,
      role: created.role,
      isVerified,
      verificationEmailStatus: verificationEmail.status
    });

    res.status(201).json({
      status: 'success',
      data: toUserRow(created),
      meta: { verificationEmail }
    });
  } catch (error) {
    if (error?.code === 11000) {
      authLogger.warn('Admin create user rejected', { adminId, email, reason: 'duplicate' });
      return next(new AppError('Email already in use', 409));
    }
    authLogger.error('Admin create user failed', { adminId, email, error: error.message });
    if (error?.name === 'ValidationError') {
      const message = Object.values(error.errors || {})[0]?.message || 'Account could not be created';
      return next(new AppError(message, 400));
    }
    return next(error);
  }
});
