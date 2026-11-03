/**
 * ═══════════════════════════════════════════════════════════════
 * AUTH TELEMETRY SERVICE
 * ═══════════════════════════════════════════════════════════════
 * 
 * Centralized telemetry for authentication events.
 * Provides comprehensive logging for post-mortem analysis, security audits,
 * and debugging production issues.
 * 
 * Features:
 * - Structured event logging with context
 * - Token lifecycle tracking
 * - Security event tracking (suspicious activity, token reuse)
 * - Performance metrics
 * - Error tracking with stack traces
 * - Correlation IDs for request tracing
 * 
 * @module services/authTelemetryService
 */

const { authLogger, logger } = require('../config/logger');
const { performanceMonitoring, errorTracking } = require('./monitoringService');
const User = require('../models/user-model');

/**
 * Telemetry event types for authentication
 */
const AUTH_EVENT_TYPES = {
  // Authentication events
  LOGIN_SUCCESS: 'auth.login.success',
  LOGIN_FAILURE: 'auth.login.failure',
  LOGOUT: 'auth.logout',
  SIGNUP: 'auth.signup',
  
  // Token events
  TOKEN_GENERATED: 'auth.token.generated',
  TOKEN_REFRESHED: 'auth.token.refreshed',
  TOKEN_REFRESH_FAILED: 'auth.token.refresh_failed',
  TOKEN_REVOKED: 'auth.token.revoked',
  TOKEN_EXPIRED: 'auth.token.expired',
  TOKEN_INVALID: 'auth.token.invalid',
  
  // Security events
  TOKEN_REUSE_DETECTED: 'auth.security.token_reuse',
  SUSPICIOUS_ACTIVITY: 'auth.security.suspicious',
  ACCOUNT_LOCKED: 'auth.security.account_locked',
  PASSWORD_CHANGED: 'auth.security.password_changed',
  
  // Cookie events
  COOKIE_SET: 'auth.cookie.set',
  COOKIE_CLEARED: 'auth.cookie.cleared',
  COOKIE_MISSING: 'auth.cookie.missing',
  COOKIE_INVALID: 'auth.cookie.invalid',
  
  // Error events
  ERROR: 'auth.error',
  RATE_LIMIT_EXCEEDED: 'auth.rate_limit.exceeded',
};

/**
 * Log authentication event with structured data
 * 
 * @param {string} eventType - Type of event (from AUTH_EVENT_TYPES)
 * @param {Object} context - Event context and metadata
 * @param {Object} req - Express request object (optional)
 * @returns {Object} Telemetry event data
 */
const logAuthEvent = (eventType, context = {}, req = null) => {
  const correlationId = req?.correlationId || req?.id || `auth-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const timestamp = new Date().toISOString();
  
  const telemetryData = {
    eventType,
    timestamp,
    correlationId,
    context: {
      ...context,
      // Request metadata
      ...(req && {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        origin: req.headers.origin,
        method: req.method,
        path: req.path,
        userId: req.user?._id || context.userId,
      }),
    },
  };

  // Log based on event type (single log entry - no duplication)
  // SaaS best practice: Log once to specialized logger, not to multiple loggers
  switch (eventType) {
    case AUTH_EVENT_TYPES.LOGIN_SUCCESS:
    case AUTH_EVENT_TYPES.TOKEN_REFRESHED:
    case AUTH_EVENT_TYPES.TOKEN_GENERATED:
      authLogger.info(`[${eventType}]`, telemetryData);
      break;
      
    case AUTH_EVENT_TYPES.LOGIN_FAILURE:
    case AUTH_EVENT_TYPES.TOKEN_REFRESH_FAILED:
    case AUTH_EVENT_TYPES.TOKEN_INVALID:
    case AUTH_EVENT_TYPES.COOKIE_MISSING:
      authLogger.warn(`[${eventType}]`, telemetryData);
      break;
      
    case AUTH_EVENT_TYPES.TOKEN_REUSE_DETECTED:
    case AUTH_EVENT_TYPES.SUSPICIOUS_ACTIVITY:
    case AUTH_EVENT_TYPES.ACCOUNT_LOCKED:
      authLogger.error(`[${eventType}]`, telemetryData);
      break;
      
    case AUTH_EVENT_TYPES.ERROR:
      authLogger.error(`[${eventType}]`, {
        ...telemetryData,
        error: context.error?.message,
        stack: context.error?.stack,
      });
      break;
      
    default:
      authLogger.info(`[${eventType}]`, telemetryData);
  }

  // REMOVED: Duplicate logging to main logger (reduces log amplification)
  // authLogger already inherits from main logger, so events are captured
  // Only log critical security events to main logger for alerting

  return telemetryData;
};

/**
 * Get severity level for event type
 */
const getSeverity = (eventType) => {
  if (eventType.includes('security') || eventType.includes('reuse') || eventType.includes('error')) {
    return 'error';
  }
  if (eventType.includes('failure') || eventType.includes('invalid') || eventType.includes('missing')) {
    return 'warning';
  }
  return 'info';
};

/**
 * Log login success
 */
const logLoginSuccess = (userId, deviceId, req) => {
  // Track in performance monitoring
  performanceMonitoring.trackAuthEvent('login', true);
  
  return logAuthEvent(AUTH_EVENT_TYPES.LOGIN_SUCCESS, {
    userId,
    deviceId,
    message: 'User logged in successfully',
  }, req);
};

/**
 * Log login failure
 */
const logLoginFailure = (email, reason, req) => {
  // Track in performance monitoring
  performanceMonitoring.trackAuthEvent('login', false);
  
  // Log to error tracking for security events
  if (reason === 'invalid_credentials' || reason === 'account_locked') {
    errorTracking.captureMessage('Login failure', 'warn', {
      email,
      reason,
      correlationId: req?.correlationId || req?.id,
    });
  }
  
  return logAuthEvent(AUTH_EVENT_TYPES.LOGIN_FAILURE, {
    email,
    reason,
    message: 'Login attempt failed',
  }, req);
};

/**
 * Log token generation
 */
const logTokenGenerated = (userId, tokenType, jti, req) => {
  return logAuthEvent(AUTH_EVENT_TYPES.TOKEN_GENERATED, {
    userId,
    tokenType, // 'access' or 'refresh'
    jti,
    message: `${tokenType} token generated`,
  }, req);
};

/**
 * Log token refresh
 */
const logTokenRefresh = (userId, tokenId, success, req, error = null) => {
  const eventType = success 
    ? AUTH_EVENT_TYPES.TOKEN_REFRESHED 
    : AUTH_EVENT_TYPES.TOKEN_REFRESH_FAILED;
  
  // Track in performance monitoring
  if (success) {
    performanceMonitoring.trackAuthEvent('tokenRefresh', true);
  }
  
  // Capture errors in error tracking
  if (!success && error) {
    errorTracking.captureException(error, {
      userId,
      correlationId: req?.correlationId || req?.id,
      context: 'token_refresh',
    });
  }
    
  return logAuthEvent(eventType, {
    userId,
    tokenId: tokenId?.substring(0, 10) + '...', // Partial token ID for security
    success,
    error: error?.message,
    message: success ? 'Token refreshed successfully' : 'Token refresh failed',
  }, req);
};

/**
 * Log token revocation
 */
const logTokenRevocation = (userId, tokenId, reason, familyId = null, req = null) => {
  return logAuthEvent(AUTH_EVENT_TYPES.TOKEN_REVOKED, {
    userId,
    tokenId: tokenId?.substring(0, 10) + '...',
    familyId,
    reason, // 'logout', 'reuse_detected', 'manual', 'password_change', etc.
    message: `Token revoked: ${reason}`,
  }, req);
};

/**
 * Log token reuse detection
 */
const logTokenReuse = (userId, tokenId, familyId, req) => {
  return logAuthEvent(AUTH_EVENT_TYPES.TOKEN_REUSE_DETECTED, {
    userId,
    tokenId: tokenId?.substring(0, 10) + '...',
    familyId,
    message: 'Token reuse detected - security threat',
    severity: 'critical',
  }, req);
};

/**
 * Log cookie events
 */
const logCookieEvent = (eventType, context, req) => {
  return logAuthEvent(eventType, {
    ...context,
    message: `Cookie event: ${eventType}`,
  }, req);
};

/**
 * Log logout
 */
const logLogout = (userId, allDevices, deviceCount, req) => {
  return logAuthEvent(AUTH_EVENT_TYPES.LOGOUT, {
    userId,
    allDevices,
    devicesRevoked: deviceCount,
    message: `User logged out${allDevices ? ' from all devices' : ''}`,
  }, req);
};

/**
 * Log suspicious activity
 */
const logSuspiciousActivity = (userId, activity, details, req) => {
  // Capture in error tracking as security event
  errorTracking.captureMessage('Suspicious activity detected', 'error', {
    userId,
    activity,
    details,
    correlationId: req?.correlationId || req?.id,
    severity: 'critical',
  });
  
  return logAuthEvent(AUTH_EVENT_TYPES.SUSPICIOUS_ACTIVITY, {
    userId,
    activity,
    details,
    message: `Suspicious activity detected: ${activity}`,
    severity: 'critical',
  }, req);
};

/**
 * Get telemetry summary for post-mortem analysis
 * 
 * @param {Object} filters - Query filters
 * @param {string} filters.userId - Filter by user ID
 * @param {string} filters.eventType - Filter by event type
 * @param {Date} filters.startDate - Start date
 * @param {Date} filters.endDate - End date
 * @returns {Promise<Object>} Telemetry summary
 */
const getTelemetrySummary = async (filters = {}) => {
  try {
    // This would typically query a telemetry database
    // For now, we'll use the logger's stored logs or implement a simple aggregation
    
    const summary = {
      totalEvents: 0,
      eventsByType: {},
      eventsBySeverity: {},
      recentEvents: [],
      errors: [],
      securityEvents: [],
    };

    // In a production system, you'd query a telemetry database here
    // For now, return structure for future implementation
    
    return summary;
  } catch (error) {
    logger.error('Failed to get telemetry summary', { error: error.message });
    throw error;
  }
};

module.exports = {
  AUTH_EVENT_TYPES,
  logAuthEvent,
  logLoginSuccess,
  logLoginFailure,
  logTokenGenerated,
  logTokenRefresh,
  logTokenRevocation,
  logTokenReuse,
  logCookieEvent,
  logLogout,
  logSuspiciousActivity,
  getTelemetrySummary,
};

