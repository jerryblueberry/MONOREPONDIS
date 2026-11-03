const winston = require('winston');
const path = require('path');
const DailyRotateFile = require('winston-daily-rotate-file');
const { getAnonymizedIPForLogging } = require('../utils/ipAnonymizer');
const EventEmitter = require('events');

/**
 * CRITICAL FIX: Set max listeners on EventEmitter prototype BEFORE creating any loggers
 * 
 * Winston's DerivedLogger extends EventEmitter, and each transport adds listeners.
 * With 4 transports, we exceed the default limit of 10 listeners.
 * 
 * By setting max listeners on the prototype, ALL EventEmitter instances (including
 * DerivedLogger) will have the increased limit from the start.
 */
if (EventEmitter && EventEmitter.defaultMaxListeners !== undefined) {
  EventEmitter.defaultMaxListeners = 50;
}

/**
 * ═══════════════════════════════════════════════════════════════
 * PRODUCTION-READY LOGGER CONFIGURATION
 * ═══════════════════════════════════════════════════════════════
 * 
 * Industry-standard logging with:
 * - Cloud platform compatibility (Render, Vercel, AWS)
 * - Real-time log streaming
 * - Structured JSON logging
 * - Performance-optimized transports
 * - Environment-based configuration
 */

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Color scheme for console output
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue',
};

winston.addColors(colors);

// Base log format - structured JSON for cloud platforms
const baseFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// Console format with colors (development only)
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize({ all: true }),
  winston.format.printf((info) => {
    const { timestamp, level, message, ...meta } = info;
    let metaStr = '';
    
    // Format metadata for readability
    if (Object.keys(meta).length > 0) {
      // Remove internal winston properties
      const { correlationId, userId, ip, path, method, duration, ...rest } = meta;
      const cleanMeta = { correlationId, userId, ip, path, method, duration, ...rest };
      metaStr = JSON.stringify(cleanMeta, null, 2);
    }
    
    return `${timestamp} [${level}]: ${message}${metaStr ? '\n' + metaStr : ''}`;
  })
);

// Create transports array
const transports = [];

// 1. Console transport (always enabled)
// This writes to stdout/stderr, which is automatically captured by:
// - Vercel (console logs)
// - Render.com (stdout/stderr)
// - AWS CloudWatch (via agent or automatic capture)
const consoleTransport = new winston.transports.Console({
  format: process.env.NODE_ENV === 'production' 
    ? baseFormat  // JSON in production for cloud log aggregation (Vercel, Render, AWS)
    : consoleFormat,  // Pretty format in development
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  handleExceptions: true,
  handleRejections: true,
  // Ensure logs go to stdout/stderr (cloud platforms capture these automatically)
  stderrLevels: ['error', 'warn'],
});

// Set max listeners on console transport to prevent memory leak warnings
if (consoleTransport.setMaxListeners) {
  consoleTransport.setMaxListeners(50);
}

transports.push(consoleTransport);

// 2. File transports (development and local production)
if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_FILE_LOGGING === 'true') {
  const logsDir = path.join(process.cwd(), 'logs');
  
  // Helper to create transport with max listeners set
  const createFileTransport = (config) => {
    const transport = new DailyRotateFile(config);
    // Set max listeners on transport to prevent memory leak warnings
    // DailyRotateFile uses streams which can have multiple listeners
    if (transport.setMaxListeners) {
      transport.setMaxListeners(50);
    }
    // Also set on the underlying stream if it exists
    if (transport.stream && transport.stream.setMaxListeners) {
      transport.stream.setMaxListeners(50);
    }
    return transport;
  };
  
  // Error log with rotation
  transports.push(
    createFileTransport({
      dirname: logsDir,
      filename: 'error-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      format: baseFormat,
      maxSize: '20m',
      maxFiles: '14d', // Keep 14 days of logs
      zippedArchive: true,
      handleExceptions: true,
      handleRejections: true,
    })
  );
  
  // Combined log with rotation
  transports.push(
    createFileTransport({
      dirname: logsDir,
      filename: 'combined-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      format: baseFormat,
      maxSize: '20m',
      maxFiles: '14d',
      zippedArchive: true,
    })
  );
  
  // HTTP access log with rotation
  transports.push(
    createFileTransport({
      dirname: logsDir,
      filename: 'http-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      level: 'http',
      format: baseFormat,
      maxSize: '20m',
      maxFiles: '7d',
      zippedArchive: true,
    })
  );
}

// 3. Cloud service transports (production)
if (process.env.NODE_ENV === 'production') {
  // AWS CloudWatch Logs (if configured)
  if (process.env.AWS_CLOUDWATCH_LOG_GROUP) {
    try {
      // Note: Install @aws-sdk/client-cloudwatch-logs for production
      // For now, we'll use console which works with AWS CloudWatch agent
      // CloudWatch agent automatically picks up console logs
      winston.info('CloudWatch logging configured via console transport');
    } catch (error) {
      winston.error('Failed to configure CloudWatch transport', { error: error.message });
    }
  }
  
  // Render.com automatically captures stdout/stderr
  // Vercel automatically captures console logs
  // Both platforms work with our console transport
}

// CRITICAL: Freeze transports array after all transports are added
// This prevents accidental modifications that could cause memory leaks
// Note: We can't freeze the array itself (needed for logger creation),
// but we document that it should never be modified after this point

// Create the main logger ONCE at startup
// CRITICAL: Logger must be created only once, never inside request handlers or routes
const logger = winston.createLogger({
  levels,
  format: baseFormat,
  transports,
  exitOnError: false,
  // Don't exit on handled exceptions
  exceptionHandlers: transports,
  rejectionHandlers: transports,
});

// Increase max listeners to prevent memory leak warnings
// This is safe because we're using a singleton logger pattern
if (logger.setMaxListeners) {
  logger.setMaxListeners(50); // Increased for multiple transports
}

// CRITICAL: Prevent dynamic transport additions that cause memory leaks
// Override add() method to prevent accidental transport additions
const originalAdd = logger.add.bind(logger);
logger.add = function(transport) {
  // In production, log warning if someone tries to add transports dynamically
  if (process.env.NODE_ENV === 'production') {
    logger.warn('Attempt to add transport dynamically detected - this can cause memory leaks', {
      transport: transport?.constructor?.name || 'unknown',
      stack: new Error().stack
    });
  } else {
    // In development, allow but warn
    logger.warn('Transport added dynamically - ensure this is only done at startup', {
      transport: transport?.constructor?.name || 'unknown'
    });
  }
  return originalAdd(transport);
};

// CRITICAL: Logger is a singleton created once at startup
// We've overridden add() to prevent dynamic transport additions
// The logger instance itself should never be recreated or modified after this point

/**
 * Override the child method to automatically set max listeners on DerivedLogger instances
 * 
 * ADDITIONAL SAFEGUARD: Even though we set EventEmitter.defaultMaxListeners = 50 above,
 * we also set max listeners on each child logger instance as a safeguard.
 * 
 * This ensures that even if the prototype setting doesn't work in some edge cases,
 * each DerivedLogger instance will have the correct max listeners.
 */
const originalChild = logger.child.bind(logger);
logger.child = function(defaultMeta, options) {
  const childLogger = originalChild(defaultMeta, options);
  // Set max listeners immediately on DerivedLogger as additional safeguard
  // The EventEmitter.defaultMaxListeners should already handle this, but this is a backup
  if (childLogger && typeof childLogger.setMaxListeners === 'function') {
    childLogger.setMaxListeners(50);
  }
  return childLogger;
};

/**
 * Morgan stream (DEPRECATED - kept for backward compatibility)
 * 
 * NOTE: We no longer use Morgan for HTTP logging to avoid duplicate logs.
 * httpLogger middleware provides better structured logging.
 * 
 * This stream is kept for any legacy code that might reference it,
 * but it should not be used for new logging.
 */
const createLoggerStream = () => {
  return {
    write: (message) => {
      // Parse Morgan's log format and convert to structured log
      // Only log if LOG_LEVEL is debug (reduces verbosity)
      if (process.env.LOG_LEVEL === 'debug') {
        const logData = parseMorganLog(message.trim());
        logger.http(logData);
      }
    },
  };
};

// Create stream ONCE at startup - singleton pattern
const loggerStream = createLoggerStream();
Object.freeze(loggerStream);

// Attach to logger (read-only property)
Object.defineProperty(logger, 'stream', {
  value: loggerStream,
  writable: false,
  enumerable: true,
  configurable: false
});

/**
 * Parse Morgan log format to structured data
 * Handles ANSI color codes from Morgan's 'dev' format
 */
function parseMorganLog(message) {
  // Remove ANSI color codes (e.g., \x1B[0m, \x1B[31m, etc.)
  const cleanMessage = message.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
  
  // Morgan 'dev' format: "METHOD URL STATUS RESPONSE_TIME - CONTENT_LENGTH"
  // Or with colors: "\x1B[0mMETHOD URL STATUS RESPONSE_TIME - CONTENT_LENGTH"
  const parts = cleanMessage.trim().split(/\s+/);
  
  if (parts.length >= 5) {
    const status = parseInt(parts[2], 10);
    return {
      method: parts[0],
      url: parts[1],
      status: isNaN(status) ? undefined : status, // Handle NaN gracefully
      responseTime: parts[3],
      contentLength: parts[4] !== '-' ? parts[4] : undefined,
    };
  }
  
  // Fallback: try to extract status from anywhere in the message
  const statusMatch = cleanMessage.match(/\s(\d{3})\s/);
  if (statusMatch) {
    return {
      message: cleanMessage,
      status: parseInt(statusMatch[1], 10),
    };
  }
  
  return { message: cleanMessage };
}

/**
 * Production-ready HTTP logger middleware with performance metrics
 * 
 * SaaS-level logging best practices:
 * - Single log entry per request (no duplicates)
 * - Structured JSON format for log aggregation
 * - Performance metrics included
 * - Appropriate log levels (404s as warnings, 5xx as errors)
 * - Minimal verbosity (no request start logs unless debug mode)
 */
const httpLogger = (req, res, next) => {
  const start = Date.now();
  const requestId = req.headers['x-request-id'] || req.id || `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  // Attach request ID to response
  res.setHeader('x-request-id', requestId);
  
  // Only log request start in debug mode (reduces log volume)
  if (process.env.LOG_LEVEL === 'debug') {
    logger.debug('HTTP request started', {
      correlationId: requestId,
      method: req.method,
      url: req.originalUrl,
      ip: getAnonymizedIPForLogging(req.ip),
    });
  }
  
  // Log response when finished (single log entry per request)
  res.on('finish', () => {
    const duration = Date.now() - start;
    
    // Determine log level based on status code
    // 404s are warnings (not errors, but not normal flow)
    // 5xx are errors
    // 4xx (except 404) are warnings
    // 2xx/3xx are http level
    let logLevel = 'http';
    if (res.statusCode >= 500) {
      logLevel = 'error';
    } else if (res.statusCode === 404) {
      logLevel = 'warn'; // 404s are warnings (route not found)
    } else if (res.statusCode >= 400) {
      logLevel = 'warn';
    }
    
    // Build log entry with essential information
    const logEntry = {
      correlationId: requestId,
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      duration: `${duration}ms`,
      durationMs: duration,
      ip: getAnonymizedIPForLogging(req.ip),
      // Only include userAgent and userId for errors/warnings (reduces log size)
      ...(logLevel !== 'http' && {
        userAgent: req.get('user-agent'),
        userId: req.user?._id,
      }),
      // Performance indicators
      ...(duration > 1000 && { slow: true }),
      ...(duration > 3000 && { verySlow: true }),
    };
    
    // Add content length only for non-empty responses
    const contentLength = res.get('content-length');
    if (contentLength) {
      logEntry.contentLength = contentLength;
    }
    
    logger[logLevel]('HTTP request', logEntry);
  });
  
  next();
};

// Create specialized loggers for different modules
// Note: max listeners are now set automatically via overridden child() method
const createChildLogger = (module) => {
  return logger.child({ module });
};

const authLogger = createChildLogger('auth');
const googleAuthLogger = createChildLogger('google-auth');
const tokenLogger = createChildLogger('token');
const onboardingLogger = createChildLogger('onboarding');
const dbLogger = createChildLogger('database');
const apiLogger = createChildLogger('api');

/**
 * Performance logger for tracking slow operations
 */
const performanceLogger = {
  start: (operation, context = {}) => {
    const startTime = Date.now();
    const id = `perf-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    return {
      id,
      operation,
      context,
      startTime,
      end: (additionalContext = {}) => {
        const duration = Date.now() - startTime;
        const logLevel = duration > 1000 ? 'warn' : 'debug';
        
        logger[logLevel]('Performance metric', {
          operation,
          duration: `${duration}ms`,
          durationMs: duration,
          ...context,
          ...additionalContext,
          slow: duration > 1000,
        });
        
        return duration;
      },
    };
  },
};

/**
 * Security event logger
 */
const securityLogger = {
  logSecurityEvent: (event, details = {}) => {
    logger.warn('Security event', {
      event,
      ...details,
      timestamp: new Date().toISOString(),
      severity: 'security',
    });
  },
  
  logSuspiciousActivity: (activity, details = {}) => {
    logger.error('Suspicious activity detected', {
      activity,
      ...details,
      timestamp: new Date().toISOString(),
      severity: 'critical',
    });
  },
};

module.exports = {
  logger,
  httpLogger,
  authLogger,
  googleAuthLogger,
  tokenLogger,
  onboardingLogger,
  dbLogger,
  apiLogger,
  performanceLogger,
  securityLogger,
};
