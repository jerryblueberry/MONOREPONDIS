/**
 * Custom Error Class for operational errors
 * @extends Error
 */
class AppError extends Error {
    /**
     * Create custom operational error
     * @param {string} message - Error message
     * @param {number} statusCode - HTTP status code
     * @param {string} [status] - Error status (auto-derived from statusCode if not provided)
     * @param {boolean} [isOperational] - Whether the error is operational (default: true)
     * @param {string} [code] - Custom error code for client handling
     */
    constructor(
      message,
      statusCode,
      status,
      isOperational = true,
      code = undefined
    ) {
      super(message);
  
      // Set the prototype explicitly (for instanceof checks)
      Object.setPrototypeOf(this, new.target.prototype);
  
      // HTTP status code (e.g., 400, 404, 500)
      this.statusCode = statusCode;
  
      // Status based on status code (fail for 4xx, error for 5xx)
      this.status = status || `${statusCode}`.startsWith('4') ? 'fail' : 'error';
  
      // Whether this error is operational (expected) or programming error
      this.isOperational = isOperational;
  
      // Custom error code for client-side handling (optional)
      this.code = code;
  
      // Capture stack trace (excluding constructor call)
      Error.captureStackTrace(this, this.constructor);
  
      // Additional error metadata (can be extended)
      this.timestamp = new Date().toISOString();
    }
  
    /**
     * Create a bad request error (400)
     * @param {string} message - Error message
     * @param {string} [code] - Custom error code
     * @returns {AppError}
     */
    static badRequest(message, code) {
      return new AppError(message, 400, 'fail', true, code);
    }
  
    /**
     * Create an unauthorized error (401)
     * @param {string} [message='Unauthorized'] - Error message
     * @param {string} [code] - Custom error code
     * @returns {AppError}
     */
    static unauthorized(message = 'Unauthorized', code) {
      return new AppError(message, 401, 'fail', true, code);
    }
  
    /**
     * Create a forbidden error (403)
     * @param {string} [message='Forbidden'] - Error message
     * @param {string} [code] - Custom error code
     * @returns {AppError}
     */
    static forbidden(message = 'Forbidden', code) {
      return new AppError(message, 403, 'fail', true, code);
    }
  
    /**
     * Create a not found error (404)
     * @param {string} [message='Resource not found'] - Error message
     * @param {string} [code] - Custom error code
     * @returns {AppError}
     */
    static notFound(message = 'Resource not found', code) {
      return new AppError(message, 404, 'fail', true, code);
    }
  
    /**
     * Create a conflict error (409)
     * @param {string} message - Error message
     * @param {string} [code] - Custom error code
     * @returns {AppError}
     */
    static conflict(message, code) {
      return new AppError(message, 409, 'fail', true, code);
    }
  
    /**
     * Create an internal server error (500)
     * @param {string} [message='Internal server error'] - Error message
     * @param {string} [code] - Custom error code
     * @returns {AppError}
     */
    static internal(message = 'Internal server error', code) {
      return new AppError(message, 500, 'error', true, code);
    }
  
    /**
     * Create a validation error (422)
     * @param {string|object} errors - Validation error message(s)
     * @param {string} [code='VALIDATION_ERROR'] - Custom error code
     * @returns {AppError}
     */
    static validation(errors, code = 'VALIDATION_ERROR') {
      const message =
        typeof errors === 'string' ? errors : 'Validation failed';
      const error = new AppError(message, 422, 'fail', true, code);
      
      if (typeof errors !== 'string') {
        error.errors = errors;
      }
      
      return error;
    }
  
    /**
     * Convert error to JSON response format
     * @returns {object} - Error response object
     */
    toJSON() {
      return {
        status: this.status,
        statusCode: this.statusCode,
        message: this.message,
        code: this.code,
        timestamp: this.timestamp,
        ...(this.errors && { errors: this.errors }),
        ...(process.env.NODE_ENV === 'development' && {
          stack: this.stack,
          isOperational: this.isOperational
        })
      };
    }
  }
  
  module.exports = AppError;