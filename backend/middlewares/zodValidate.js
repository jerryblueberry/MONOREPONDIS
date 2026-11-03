const AppError = require('../utils/appError');
const { logger } = require('../config/logger');

/**
 * Generic Zod validator middleware
 * Validates request data against a Zod schema
 * 
 * @param {ZodSchema} schema - The Zod schema to validate against
 * @param {string} property - The request property to validate (default: 'body')
 * @returns {Function} Express middleware function
 */
const zodValidate = (schema, property = 'body') => {
  return (req, res, next) => {
    try {
      // Parse and validate the data
      const validated = schema.parse(req[property]);
      
      // Replace the request property with validated data
      req[property] = validated;
      
      next();
    } catch (error) {
      // Handle Zod validation errors
      if (error.name === 'ZodError' && error.errors && Array.isArray(error.errors)) {
        const errorMessages = error.errors.map(err => {
          const path = Array.isArray(err.path) ? err.path.join('.') : '';
          const message = err.message || 'Validation error';
          return path ? `${path}: ${message}` : message;
        }).join(', ');
        
        return next(new AppError(errorMessages, 400));
      }
      
      // Handle other errors
      return next(error);
    }
  };
};

/**
 * Validates client profile step data using Zod schemas
 * 
 * @param {number} step - The step number to validate
 * @returns {Function} Express middleware function
 */
const validateClientProfileStep = (step) => {
  return async (req, res, next) => {
    try {
      const { parseByStep } = require('../validators/clientProfileSchemas');
      
      // Validate the step data
      const validated = parseByStep(step, req.body);
      
      // Replace request body with validated data
      req.body = validated;
      
      next();
    } catch (error) {
      // Handle Zod validation errors
      if (error.name === 'ZodError') {
        let errors = error.errors;
        
        // If error.errors is not available, try to parse from error.message
        if (!errors || !Array.isArray(errors)) {
          try {
            // Try to parse error.message as JSON (sometimes errors are serialized)
            if (error.message && typeof error.message === 'string') {
              const parsed = JSON.parse(error.message);
              if (Array.isArray(parsed)) {
                errors = parsed;
              }
            }
          } catch (parseError) {
            // If parsing fails, try to get errors from other properties
            if (error.issues && Array.isArray(error.issues)) {
              errors = error.issues;
            }
          }
        }
        
        // If we still don't have errors, log and return generic error
        if (!errors || !Array.isArray(errors)) {
          logger.error('ZodError without errors array', {
            error: error.message,
            errorName: error.name,
            hasErrors: Boolean(error.errors),
            errorType: typeof error.errors,
            hasIssues: Boolean(error.issues),
            step,
            path: req.path,
            method: req.method,
            fullError: JSON.stringify(error, Object.getOwnPropertyNames(error))
          });
          
          return res.status(400).json({
            status: 'error',
            message: 'Validation failed',
            errors: error.message || 'Unknown validation error',
            details: []
          });
        }
        
        // Process errors normally
        const errorMessages = errors.map(err => {
          const path = Array.isArray(err.path) ? err.path.join('.') : '';
          const message = err.message || 'Validation error';
          return path ? `${path}: ${message}` : message;
        }).join(', ');
        
        return res.status(400).json({
          status: 'error',
          message: 'Validation failed',
          errors: errorMessages,
          details: errors.map(err => ({
            field: Array.isArray(err.path) ? err.path.join('.') : '',
            message: err.message || 'Validation error',
            code: err.code || 'invalid_type',
            expected: err.expected,
            received: err.received
          }))
        });
      }
      
      // Handle other errors
      logger.error('Unexpected validation error', {
        error: error.message,
        errorName: error.name,
        step,
        path: req.path,
        method: req.method,
        stack: error.stack
      });
      
      return next(error);
    }
  };
};

module.exports = {
  zodValidate,
  validateClientProfileStep
};

