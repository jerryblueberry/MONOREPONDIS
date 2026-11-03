/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT BILLING CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready controller for managing billing preferences:
 * - Get/Update billing preferences
 * - List invoices (future: separate invoice service)
 * 
 * Features:
 * - PATCH support for partial updates
 * - Change tracking for audit trail
 * 
 * @module controllers/client-controllers/clientBilling
 */

const ClientProfile = require('../../models/client-profile-model');
const ClientInvoice = require('../../models/client-invoice-model');
const { logger } = require('../../config/logger');
const { billingPreferencesUpdateSchema } = require('../../validators/clientProfileSchemas/enterpriseFieldsSchema');

/**
 * GET /api/client/billing/preferences
 * Get billing preferences only
 */
exports.getPreferences = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('billingPreferences')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    res.status(200).json({
      success: true,
      data: {
        billingPreferences: profile.billingPreferences || null,
      },
    });
  } catch (error) {
    logger.error('Error fetching billing preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/billing/preferences
 * Update billing preferences (partial update)
 * 
 * Field-level edit permissions:
 * - All billing preference fields can be edited regardless of status
 * - Billing preferences are considered non-critical and can be updated anytime
 * 
 * Accepts flat structure: { fundingType, paymentMethod, invoiceEmail, ... }
 * or nested structure: { billingPreferences: { fundingType, ... } }
 */
exports.updatePreferences = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updates = req.body;
    
    // Normalize input: handle both flat and nested structures
    let normalizedUpdates = updates;
    if (updates.billingPreferences && typeof updates.billingPreferences === 'object') {
      // If nested structure provided, extract it
      normalizedUpdates = updates.billingPreferences;
    }
    
    // Validate updates - create a flat schema for validation
    const { z } = require('zod');
    const { FUNDING_TYPES, PAYMENT_METHODS } = require('../../validators/clientProfileSchemas/constants');
    
    // Create a more flexible schema that handles empty strings and partial updates
    const flatBillingSchema = z
      .object({
        fundingType: z
          .enum(FUNDING_TYPES)
          .optional()
          .nullable()
          .transform((val) => (val === '' ? null : val)),
        paymentMethod: z
          .enum(PAYMENT_METHODS)
          .optional()
          .nullable()
          .transform((val) => (val === '' ? null : val)),
        invoiceEmail: z
          .union([
            z.string().email('Invalid email format'),
            z.string().length(0),
            z.null(),
            z.undefined(),
          ])
          .optional()
          .transform((val) => {
            if (!val || val === '') return null;
            const trimmed = val.trim();
            return trimmed ? trimmed : null;
          }),
        billingAddress: z
          .object({
            street: z.string().trim().optional().nullable(),
            suburb: z.string().trim().optional().nullable(),
            state: z.string().trim().optional().nullable(),
            postcode: z
              .union([
                z.string().regex(/^\d{4,5}$/, 'Postcode must be 4 or 5 digits'),
                z.string().length(0),
                z.null(),
                z.undefined(),
              ])
              .optional()
              .transform((val) => {
                if (!val || val === '') return undefined;
                const trimmed = val.trim();
                return trimmed && /^\d{4,5}$/.test(trimmed) ? trimmed : undefined;
              }),
          })
          .partial()
          .optional()
          .nullable()
          .transform((val) => {
            if (!val || typeof val !== 'object') return undefined;
            // Remove undefined/null/empty values from address object
            const cleaned = {};
            if (val.street && val.street.trim()) cleaned.street = val.street.trim();
            if (val.suburb && val.suburb.trim()) cleaned.suburb = val.suburb.trim();
            if (val.state && val.state.trim()) cleaned.state = val.state.trim();
            if (val.postcode && val.postcode.trim() && /^\d{4,5}$/.test(val.postcode.trim())) {
              cleaned.postcode = val.postcode.trim();
            }
            return Object.keys(cleaned).length > 0 ? cleaned : undefined;
          }),
        notes: z
          .union([z.string(), z.string().length(0), z.null(), z.undefined()])
          .optional()
          .transform((val) => {
            if (!val || val === '') return null;
            const trimmed = val.trim();
            return trimmed ? trimmed : null;
          }),
      })
      .refine(
        (data) => {
          // At least one field must be provided (check before transformation)
          return Object.keys(data).length > 0;
        },
        { message: 'At least one billing preference field must be provided' }
      )
      .transform((data) => {
        // Keep all fields including null values (they indicate clearing a field)
        const cleaned = {};
        Object.keys(data).forEach((key) => {
          // Include the field if it's not undefined (null is valid for clearing)
          if (data[key] !== undefined) {
            cleaned[key] = data[key];
          }
        });
        return cleaned;
      });
    
    let validated;
    try {
      validated = flatBillingSchema.parse(normalizedUpdates);
    } catch (validationError) {
      logger.error('Billing preferences validation failed', {
        userId,
        error: validationError.errors,
        input: normalizedUpdates,
      });
      throw validationError;
    }
    
    logger.info('Billing preferences update request', {
      userId,
      validatedFields: Object.keys(validated),
      validated,
    });
    
    // Get profile
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found. Please complete your profile setup first.',
        code: 'PROFILE_NOT_FOUND',
      });
    }
    
    // Billing preferences can always be edited (non-critical fields)
    // No status restriction for billing preferences
    
    // Merge billing preferences (handle nested updates)
    const currentPrefs = profile.billingPreferences || {};
    const updatedPrefs = {
      ...currentPrefs,
    };
    
    // Update top-level fields (only if provided in validated data)
    if (validated.fundingType !== undefined) {
      updatedPrefs.fundingType = validated.fundingType || null;
    }
    if (validated.paymentMethod !== undefined) {
      updatedPrefs.paymentMethod = validated.paymentMethod || null;
    }
    if (validated.invoiceEmail !== undefined) {
      updatedPrefs.invoiceEmail = validated.invoiceEmail || null;
    }
    if (validated.notes !== undefined) {
      updatedPrefs.notes = validated.notes || null;
    }
    
    // Deep merge nested objects for billingAddress
    if (validated.billingAddress !== undefined) {
      if (validated.billingAddress === null || Object.keys(validated.billingAddress).length === 0) {
        // If billingAddress is explicitly set to null/empty, clear it
        updatedPrefs.billingAddress = null;
      } else {
        // Merge with existing address
        updatedPrefs.billingAddress = {
          ...(currentPrefs.billingAddress || {}),
          ...validated.billingAddress,
        };
        // Remove undefined/null values from merged address
        Object.keys(updatedPrefs.billingAddress).forEach((key) => {
          if (updatedPrefs.billingAddress[key] === undefined || updatedPrefs.billingAddress[key] === null) {
            delete updatedPrefs.billingAddress[key];
          }
        });
        // If address is now empty, set to null
        if (Object.keys(updatedPrefs.billingAddress).length === 0) {
          updatedPrefs.billingAddress = null;
        }
      }
    }
    
    // Track changes with field-level granularity
    const changes = [];
    const changedFields = [];
    
    // Check all fields that were in the validated data
    Object.keys(validated).forEach(key => {
      const oldValue = currentPrefs[key];
      const newValue = updatedPrefs[key];
      
      // Compare values (handle nested objects and nulls specially)
      let hasChanged = false;
      if (key === 'billingAddress') {
        // Deep compare billing address (handle null/undefined)
        const oldStr = oldValue ? JSON.stringify(oldValue) : 'null';
        const newStr = newValue ? JSON.stringify(newValue) : 'null';
        hasChanged = oldStr !== newStr;
      } else if (key === 'invoiceEmail') {
        // Compare email strings (case-insensitive, trimmed, handle null/empty)
        const oldEmail = oldValue ? oldValue.trim().toLowerCase() : '';
        const newEmail = newValue ? newValue.trim().toLowerCase() : '';
        hasChanged = oldEmail !== newEmail;
      } else {
        // For other fields, compare directly (handles null/undefined)
        const oldStr = oldValue !== undefined && oldValue !== null ? String(oldValue) : 'null';
        const newStr = newValue !== undefined && newValue !== null ? String(newValue) : 'null';
        hasChanged = oldStr !== newStr;
      }
      
      if (hasChanged) {
        changedFields.push(key);
        changes.push({
          field: `billingPreferences.${key}`,
          oldValue: oldValue !== undefined ? oldValue : null,
          newValue: newValue !== undefined ? newValue : null,
          changedBy: userId,
          changedAt: new Date(),
          changeType: 'update',
        });
      }
    });
    
    // Only proceed if there are actual changes
    if (changes.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          billingPreferences: profile.billingPreferences,
        },
        changes: 0,
        message: 'No changes detected. Your billing preferences are already up to date.',
      });
    }
    
    // Apply updates
    profile.billingPreferences = updatedPrefs;
    
    // Add to changeHistory
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push(...changes);
    
    // Keep only last 100 changes
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    // Save with error handling
    try {
      await profile.save();
      logger.info('Billing preferences updated successfully', {
        userId,
        profileId: profile._id,
        fieldsUpdated: changedFields,
        changesCount: changes.length,
        updatedPrefs: updatedPrefs,
      });
    } catch (saveError) {
      logger.error('Error saving billing preferences', {
        userId,
        profileId: profile._id,
        error: saveError.message,
        stack: saveError.stack,
      });
      throw saveError;
    }
    
    res.status(200).json({
      success: true,
      data: {
        billingPreferences: profile.billingPreferences,
      },
      changes: changes.length,
      fieldsUpdated: changedFields,
      message: 'Billing preferences updated successfully',
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      // Format Zod errors for better user experience
      const formattedErrors = error.errors.map(err => ({
        field: err.path.join('.'),
        message: err.message,
        code: err.code,
      }));
      
      // Create user-friendly error message
      const errorMessages = formattedErrors.map(err => {
        const fieldName = err.field.split('.').pop();
        const friendlyName = fieldName
          .replace(/([A-Z])/g, ' $1')
          .replace(/^./, str => str.toUpperCase())
          .trim();
        return `${friendlyName}: ${err.message}`;
      });
      
      return res.status(400).json({
        success: false,
        message: errorMessages.length === 1 
          ? errorMessages[0] 
          : 'Validation failed: ' + errorMessages.join('; '),
        errors: formattedErrors,
      });
    }
    
    logger.error('Error updating billing preferences', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * GET /api/client/billing/invoices
 * List invoices with filtering, sorting, and pagination
 * 
 * Query parameters:
 * - status: Filter by invoice status (draft, sent, paid, overdue, etc.)
 * - paymentStatus: Filter by payment status
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 10, max: 50)
 * - sortBy: Sort field (default: invoiceDate)
 * - sortOrder: asc or desc (default: desc)
 * - startDate: Filter invoices from this date
 * - endDate: Filter invoices until this date
 * - search: Search in invoice number or description
 */
exports.listInvoices = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const {
      status,
      paymentStatus,
      page = 1,
      limit = 10,
      sortBy = 'invoiceDate',
      sortOrder = 'desc',
      startDate,
      endDate,
      search,
    } = req.query;
    
    // Build query
    const query = { clientId: userId };
    
    // Status filter
    if (status) {
      query.status = status;
    }
    
    // Payment status filter
    if (paymentStatus) {
      query.paymentStatus = paymentStatus;
    }
    
    // Date range filter
    if (startDate || endDate) {
      query.invoiceDate = {};
      if (startDate) {
        query.invoiceDate.$gte = new Date(startDate);
      }
      if (endDate) {
        query.invoiceDate.$lte = new Date(endDate);
      }
    }
    
    // Search filter
    if (search) {
      query.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { 'items.description': { $regex: search, $options: 'i' } },
        { notes: { $regex: search, $options: 'i' } },
      ];
    }
    
    // Pagination
    const pageNum = parseInt(page, 10);
    const limitNum = Math.min(parseInt(limit, 10), 50);
    const skip = (pageNum - 1) * limitNum;
    
    // Sort
    const sort = {};
    sort[sortBy] = sortOrder === 'asc' ? 1 : -1;
    
    // Execute query
    const [invoices, total] = await Promise.all([
      ClientInvoice.find(query)
        .sort(sort)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      ClientInvoice.countDocuments(query),
    ]);
    
    // Calculate pagination metadata
    const totalPages = Math.ceil(total / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;
    
    logger.info('Invoices listed', {
      userId,
      count: invoices.length,
      total,
      page: pageNum,
    });
    
    res.status(200).json({
      success: true,
      data: {
        invoices,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages,
          hasNextPage,
          hasPrevPage,
        },
      },
    });
  } catch (error) {
    logger.error('Error listing invoices', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * GET /api/client/billing/invoices/:id
 * Get single invoice by ID
 */
exports.getInvoice = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    
    const invoice = await ClientInvoice.findOne({
      _id: id,
      clientId: userId,
    }).lean();
    
    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
        code: 'INVOICE_NOT_FOUND',
      });
    }
    
    logger.info('Invoice retrieved', {
      userId,
      invoiceId: id,
      invoiceNumber: invoice.invoiceNumber,
    });
    
    res.status(200).json({
      success: true,
      data: {
        invoice,
      },
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid invoice ID',
      });
    }
    
    logger.error('Error getting invoice', {
      error: error.message,
      userId: req.user._id,
      invoiceId: req.params.id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * GET /api/client/billing/invoices/:id/download
 * Mark invoice as viewed and return PDF URL
 */
exports.downloadInvoice = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    
    const invoice = await ClientInvoice.findOne({
      _id: id,
      clientId: userId,
    });
    
    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
        code: 'INVOICE_NOT_FOUND',
      });
    }
    
    // Mark as viewed if not already
    if (!invoice.viewedAt) {
      invoice.viewedAt = new Date();
      if (invoice.status === 'sent') {
        invoice.status = 'viewed';
      }
      await invoice.save();
    }
    
    logger.info('Invoice download requested', {
      userId,
      invoiceId: id,
      invoiceNumber: invoice.invoiceNumber,
    });
    
    res.status(200).json({
      success: true,
      data: {
        pdfUrl: invoice.pdfUrl,
        invoiceNumber: invoice.invoiceNumber,
      },
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid invoice ID',
      });
    }
    
    logger.error('Error downloading invoice', {
      error: error.message,
      userId: req.user._id,
      invoiceId: req.params.id,
      stack: error.stack,
    });
    next(error);
  }
};

