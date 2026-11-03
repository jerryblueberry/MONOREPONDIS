// utils/apiResponse.js

/**
 * Standard API Response class for successful responses
 */
class ApiResponse {
    constructor(statusCode, message, data = null, meta = null) {
      this.success = statusCode < 400;
      this.statusCode = statusCode;
      this.message = message;
      
      if (data !== null) {
        this.data = data;
      }
      
      if (meta !== null) {
        this.meta = meta;
      }
      
      this.timestamp = new Date().toISOString();
    }
  }
  
  /**
   * Standard API Error class for error responses
   */
  class ApiError extends Error {
    constructor(statusCode, message, errors = null, isOperational = true) {
      super(message);
      
      this.name = this.constructor.name;
      this.statusCode = statusCode;
      this.success = false;
      this.isOperational = isOperational;
      
      if (errors !== null) {
        this.errors = errors;
      }
      
      this.timestamp = new Date().toISOString();
      
      // Capture stack trace
      Error.captureStackTrace(this, this.constructor);
    }
  }
  
  /**
   * Create standardized success response
   * @param {Object} res - Express response object
   * @param {number} statusCode - HTTP status code
   * @param {string} message - Response message
   * @param {*} data - Response data
   * @param {Object} meta - Additional metadata
   */
  const sendSuccessResponse = (res, statusCode = 200, message = 'Success', data = null, meta = null) => {
    const response = new ApiResponse(statusCode, message, data, meta);
    return res.status(statusCode).json(response);
  };
  
  /**
   * Create standardized error response
   * @param {Object} res - Express response object
   * @param {number} statusCode - HTTP status code
   * @param {string} message - Error message
   * @param {*} errors - Error details
   */
  const sendErrorResponse = (res, statusCode = 500, message = 'Internal Server Error', errors = null) => {
    const response = {
      success: false,
      statusCode,
      message,
      timestamp: new Date().toISOString()
    };
    
    if (errors !== null) {
      response.errors = errors;
    }
    
    return res.status(statusCode).json(response);
  };
  
  /**
   * Create paginated response with metadata
   * @param {Object} res - Express response object
   * @param {Array} data - Response data
   * @param {Object} pagination - Pagination info
   * @param {string} message - Response message
   * @param {Object} additionalMeta - Additional metadata
   */
  const sendPaginatedResponse = (res, data, pagination, message = 'Data retrieved successfully', additionalMeta = {}) => {
    const meta = {
      pagination,
      ...additionalMeta
    };
    
    return sendSuccessResponse(res, 200, message, data, meta);
  };
  
  /**
   * Handle async errors in route handlers
   * @param {Function} fn - Async function to wrap
   * @returns {Function} Express middleware function
   */
  const catchAsync = (fn) => {
    return (req, res, next) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };
  };
  
  /**
   * Create validation error response from express-validator errors
   * @param {Object} res - Express response object
   * @param {Array} errors - Validation errors from express-validator
   */
  const sendValidationErrorResponse = (res, errors) => {
    const formattedErrors = errors.map(error => ({
      field: error.path || error.param,
      message: error.msg,
      value: error.value,
      location: error.location
    }));
    
    return sendErrorResponse(res, 400, 'Validation failed', formattedErrors);
  };
  
  /**
   * Create not found error response
   * @param {Object} res - Express response object
   * @param {string} resource - Resource name that was not found
   */
  const sendNotFoundResponse = (res, resource = 'Resource') => {
    return sendErrorResponse(res, 404, `${resource} not found`);
  };
  
  /**
   * Create unauthorized error response
   * @param {Object} res - Express response object
   * @param {string} message - Custom unauthorized message
   */
  const sendUnauthorizedResponse = (res, message = 'Unauthorized access') => {
    return sendErrorResponse(res, 401, message);
  };
  
  /**
   * Create forbidden error response
   * @param {Object} res - Express response object
   * @param {string} message - Custom forbidden message
   */
  const sendForbiddenResponse = (res, message = 'Access forbidden') => {
    return sendErrorResponse(res, 403, message);
  };
  
  /**
   * Create conflict error response
   * @param {Object} res - Express response object
   * @param {string} message - Custom conflict message
   */
  const sendConflictResponse = (res, message = 'Resource conflict') => {
    return sendErrorResponse(res, 409, message);
  };
  
  /**
   * Create bad request error response
   * @param {Object} res - Express response object
   * @param {string} message - Custom bad request message
   * @param {*} errors - Error details
   */
  const sendBadRequestResponse = (res, message = 'Bad request', errors = null) => {
    return sendErrorResponse(res, 400, message, errors);
  };
  
  /**
   * Handle MongoDB duplicate key errors
   * @param {Object} error - MongoDB error object
   * @returns {Object} Formatted error response
   */
  const handleDuplicateKeyError = (error) => {
    const field = Object.keys(error.keyValue)[0];
    const value = error.keyValue[field];
    
    return {
      statusCode: 409,
      message: `${field.charAt(0).toUpperCase() + field.slice(1)} '${value}' already exists`,
      field
    };
  };
  
  /**
   * Handle MongoDB validation errors
   * @param {Object} error - MongoDB validation error object
   * @returns {Object} Formatted error response
   */
  const handleValidationError = (error) => {
    const errors = Object.values(error.errors).map(err => ({
      field: err.path,
      message: err.message,
      value: err.value,
      kind: err.kind
    }));
    
    return {
      statusCode: 400,
      message: 'Validation failed',
      errors
    };
  };
  
  /**
   * Handle MongoDB cast errors
   * @param {Object} error - MongoDB cast error object
   * @returns {Object} Formatted error response
   */
  const handleCastError = (error) => {
    return {
      statusCode: 400,
      message: `Invalid ${error.path}: ${error.value}`,
      field: error.path
    };
  };
  
  /**
   * Global error handler middleware
   * @param {Object} error - Error object
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next function
   */
  const globalErrorHandler = (error, req, res, next) => {
    let { statusCode = 500, message, errors } = error;
    
    // Handle specific MongoDB errors
    if (error.code === 11000) {
      const handled = handleDuplicateKeyError(error);
      statusCode = handled.statusCode;
      message = handled.message;
      errors = [{ field: handled.field, message: handled.message }];
    } else if (error.name === 'ValidationError') {
      const handled = handleValidationError(error);
      statusCode = handled.statusCode;
      message = handled.message;
      errors = handled.errors;
    } else if (error.name === 'CastError') {
      const handled = handleCastError(error);
      statusCode = handled.statusCode;
      message = handled.message;
      errors = [{ field: handled.field, message: handled.message }];
    }
    
    // Log error in development
    if (process.env.NODE_ENV === 'development') {
      console.error('Error:', error);
    }
    
    // Send error response
    const response = {
      success: false,
      statusCode,
      message,
      timestamp: new Date().toISOString()
    };
    
    if (errors) {
      response.errors = errors;
    }
    
    // Don't send stack trace in production
    if (process.env.NODE_ENV === 'development' && error.stack) {
      response.stack = error.stack;
    }
    
    res.status(statusCode).json(response);
  };
  
  module.exports = {
    ApiResponse,
    ApiError,
    sendSuccessResponse,
    sendErrorResponse,
    sendPaginatedResponse,
    sendValidationErrorResponse,
    sendNotFoundResponse,
    sendUnauthorizedResponse,
    sendForbiddenResponse,
    sendConflictResponse,
    sendBadRequestResponse,
    catchAsync,
    globalErrorHandler,
    handleDuplicateKeyError,
    handleValidationError,
    handleCastError
  };