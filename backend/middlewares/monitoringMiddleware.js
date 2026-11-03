/**
 * ═══════════════════════════════════════════════════════════════
 * MONITORING MIDDLEWARE
 * ═══════════════════════════════════════════════════════════════
 * 
 * Middleware for real-time performance monitoring and error tracking
 * - Request performance tracking
 * - Error capture
 * - Database query monitoring
 * - Zero performance overhead (async operations)
 */

const { performanceMonitoring, errorTracking } = require('../services/monitoringService');
const { logger } = require('../config/logger');

/**
 * Request monitoring middleware
 * Tracks request duration and status codes
 */
const requestMonitoring = (req, res, next) => {
  const startTime = Date.now();
  const requestId = req.headers['x-request-id'] || req.id;
  
  // Track response finish
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    
    // Track in performance monitoring (async, non-blocking)
    setImmediate(() => {
      performanceMonitoring.trackRequest(duration, res.statusCode);
    });
    
    // Log slow requests
    if (duration > 1000) {
      logger.warn('Slow request detected', {
        correlationId: requestId,
        method: req.method,
        url: req.originalUrl,
        duration: `${duration}ms`,
        statusCode: res.statusCode,
      });
    }
  });
  
  // Track errors
  res.on('error', (error) => {
    setImmediate(() => {
      errorTracking.captureException(error, {
        correlationId: requestId,
        method: req.method,
        url: req.originalUrl,
        userId: req.user?._id,
      });
    });
  });
  
  next();
};

/**
 * Database query monitoring
 * Wraps Mongoose queries to track performance
 */
const databaseMonitoring = {
  /**
   * Wrap Mongoose query to track performance
   */
  wrapQuery: (query, operation) => {
    const startTime = Date.now();
    const originalExec = query.exec;
    
    query.exec = function(callback) {
      const wrappedCallback = (error, result) => {
        const duration = Date.now() - startTime;
        
        // Track query performance (async, non-blocking)
        setImmediate(() => {
          performanceMonitoring.trackDatabaseQuery(duration, error);
          
          // Log slow queries
          if (duration > 1000) {
            logger.warn('Slow database query detected', {
              operation: operation || 'unknown',
              duration: `${duration}ms`,
              error: error?.message,
            });
          }
        });
        
        if (callback) {
          callback(error, result);
        }
      };
      
      if (callback) {
        return originalExec.call(this, wrappedCallback);
      } else {
        // Promise-based
        return originalExec.call(this).then(
          (result) => {
            wrappedCallback(null, result);
            return result;
          },
          (error) => {
            wrappedCallback(error, null);
            throw error;
          }
        );
      }
    };
    
    return query;
  },
};

/**
 * Error tracking middleware
 * Captures errors and sends to error tracking service
 */
const errorTrackingMiddleware = (err, req, res, next) => {
  const requestId = req.headers['x-request-id'] || req.id;
  const statusCode = err.statusCode || 500;
  const expectedClientError = err.isOperational && statusCode < 500;
  if (expectedClientError) {
    next(err);
    return;
  }

  // Capture error (async, non-blocking)
  setImmediate(() => {
    errorTracking.captureException(err, {
      correlationId: requestId,
      method: req.method,
      url: req.originalUrl,
      userId: req.user?._id,
      statusCode: err.statusCode,
      isOperational: err.isOperational,
      stack: err.stack,
    });
  });
  
  // Continue with normal error handling
  next(err);
};

/**
 * Health check endpoint data
 */
const getHealthCheckData = () => {
  const { systemHealth, performanceMonitoring } = require('../services/monitoringService');
  
  return {
    status: systemHealth.isHealthy() ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    system: systemHealth.getHealthMetrics(),
    performance: performanceMonitoring.getMetrics(),
  };
};

module.exports = {
  requestMonitoring,
  databaseMonitoring,
  errorTrackingMiddleware,
  getHealthCheckData,
};
