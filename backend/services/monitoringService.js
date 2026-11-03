/**
 * ═══════════════════════════════════════════════════════════════
 * REAL-TIME MONITORING SERVICE
 * ═══════════════════════════════════════════════════════════════
 * 
 * Production-ready monitoring with:
 * - Error tracking via Winston (Sentry optional - can be added later)
 * - Performance metrics collection
 * - System health monitoring
 * - Cloud platform compatibility
 * - Zero performance overhead (async operations)
 * 
 * SENTRY SUPPORT (OPTIONAL):
 * - Works perfectly with Winston-only setup (current configuration)
 * - Sentry can be added later without code changes
 * - To enable Sentry:
 *   1. Install: npm install @sentry/node
 *   2. Set: SENTRY_DSN=your-dsn in .env
 *   3. Sentry will automatically initialize
 * - If Sentry DSN is not provided or package is not installed,
 *   all errors are logged via Winston (no errors or warnings)
 */

const { logger, performanceLogger } = require('../config/logger');

/**
 * Error Tracking Service
 * Uses Winston for logging. Optional Sentry integration if configured.
 * Falls back gracefully to Winston-only if Sentry is not available.
 */
class ErrorTrackingService {
  constructor() {
    this.sentry = null;
    this.initialized = false;
    this.init();
  }

  /**
   * Initialize Sentry (if DSN is provided and package is installed)
   * Falls back to Winston-only logging if Sentry is not available
   */
  init() {
    // Only initialize if Sentry DSN is provided
    if (process.env.SENTRY_DSN) {
      try {
        // Check if @sentry/node is installed before requiring
        let Sentry;
        try {
          Sentry = require('@sentry/node');
        } catch (requireError) {
          // Package not installed - use Winston only
          logger.info('Sentry package not installed, using Winston-only logging', {
            note: 'To enable Sentry, install: npm install @sentry/node',
          });
          this.initialized = false;
          return;
        }
        
        Sentry.init({
          dsn: process.env.SENTRY_DSN,
          environment: process.env.NODE_ENV || 'development',
          tracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1'), // 10% of transactions
          profilesSampleRate: parseFloat(process.env.SENTRY_PROFILES_SAMPLE_RATE || '0.1'),
          
          // Performance monitoring
          integrations: [
            new Sentry.Integrations.Http({ tracing: true }),
            new Sentry.Integrations.Express({ app: null }), // Will be set in index.js
          ],
          
          // Release tracking
          release: process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA || undefined,
          
          // Filter sensitive data
          beforeSend(event, hint) {
            // Remove sensitive information
            if (event.request) {
              // Remove passwords and tokens from request data
              if (event.request.data) {
                if (event.request.data.password) delete event.request.data.password;
                if (event.request.data.token) delete event.request.data.token;
                if (event.request.data.refreshToken) delete event.request.data.refreshToken;
              }
              
              // Remove authorization headers
              if (event.request.headers) {
                if (event.request.headers.Authorization) {
                  event.request.headers.Authorization = '[REDACTED]';
                }
              }
            }
            
            return event;
          },
        });
        
        this.sentry = Sentry;
        this.initialized = true;
        logger.info('Sentry error tracking initialized', {
          environment: process.env.NODE_ENV,
          dsn: process.env.SENTRY_DSN.substring(0, 20) + '...',
        });
      } catch (error) {
        // Sentry initialization failed - continue with Winston-only logging
        logger.warn('Failed to initialize Sentry, using Winston-only logging', {
          error: error.message,
          note: 'All errors will be logged via Winston',
        });
        this.initialized = false;
      }
    } else {
      // No Sentry DSN - use Winston-only logging (this is fine)
      logger.debug('Sentry DSN not provided, using Winston-only logging');
      this.initialized = false;
    }
  }

  /**
   * Capture exception
   */
  captureException(error, context = {}) {
    // Always log to our logger
    logger.error('Exception captured', {
      error: error.message,
      stack: error.stack,
      ...context,
    });

    // Send to Sentry if initialized
    if (this.initialized && this.sentry) {
      this.sentry.withScope((scope) => {
        // Add context
        Object.keys(context).forEach((key) => {
          scope.setContext(key, context[key]);
        });
        
        // Set user context if available
        if (context.userId) {
          scope.setUser({ id: context.userId });
        }
        
        // Set correlation ID for tracing
        if (context.correlationId) {
          scope.setTag('correlationId', context.correlationId);
        }
        
        this.sentry.captureException(error);
      });
    }
  }

  /**
   * Capture message
   */
  captureMessage(message, level = 'info', context = {}) {
    // Ensure level is a valid logger method
    const validLevels = ['error', 'warn', 'info', 'http', 'debug'];
    const logLevel = validLevels.includes(level) ? level : 'info';
    
    // Use the logger method safely
    if (typeof logger[logLevel] === 'function') {
      logger[logLevel](message, context);
    } else {
      logger.info(message, context);
    }

    if (this.initialized && this.sentry) {
      this.sentry.withScope((scope) => {
        Object.keys(context).forEach((key) => {
          scope.setContext(key, context[key]);
        });
        
        if (context.userId) {
          scope.setUser({ id: context.userId });
        }
        
        if (context.correlationId) {
          scope.setTag('correlationId', context.correlationId);
        }
        
        this.sentry.captureMessage(message, level);
      });
    }
  }

  /**
   * Set user context
   */
  setUser(user) {
    if (this.initialized && this.sentry) {
      this.sentry.setUser(user);
    }
  }

  /**
   * Add breadcrumb
   */
  addBreadcrumb(breadcrumb) {
    if (this.initialized && this.sentry) {
      this.sentry.addBreadcrumb(breadcrumb);
    }
  }

  /**
   * Start transaction for performance monitoring
   */
  startTransaction(name, op) {
    if (this.initialized && this.sentry) {
      return this.sentry.startTransaction({ name, op });
    }
    return null;
  }
}

/**
 * Performance Monitoring Service
 */
class PerformanceMonitoringService {
  constructor() {
    this.metrics = {
      requests: {
        total: 0,
        errors: 0,
        slow: 0, // > 1s
        verySlow: 0, // > 3s
      },
      database: {
        queries: 0,
        slowQueries: 0,
        errors: 0,
      },
      auth: {
        logins: 0,
        failures: 0,
        tokenRefreshes: 0,
      },
    };
    
    // Reset metrics every hour
    if (typeof setInterval !== 'undefined') {
      setInterval(() => {
        this.logMetrics();
        this.resetMetrics();
      }, 60 * 60 * 1000); // 1 hour
    }
  }

  /**
   * Track HTTP request
   */
  trackRequest(duration, statusCode) {
    this.metrics.requests.total++;
    
    if (statusCode >= 400) {
      this.metrics.requests.errors++;
    }
    
    if (duration > 1000) {
      this.metrics.requests.slow++;
    }
    
    if (duration > 3000) {
      this.metrics.requests.verySlow++;
    }
  }

  /**
   * Track database query
   */
  trackDatabaseQuery(duration, error = null) {
    this.metrics.database.queries++;
    
    if (error) {
      this.metrics.database.errors++;
    }
    
    if (duration > 1000) {
      this.metrics.database.slowQueries++;
    }
  }

  /**
   * Track auth event
   */
  trackAuthEvent(event, success = true) {
    if (event === 'login') {
      if (success) {
        this.metrics.auth.logins++;
      } else {
        this.metrics.auth.failures++;
      }
    } else if (event === 'tokenRefresh') {
      this.metrics.auth.tokenRefreshes++;
    }
  }

  /**
   * Get current metrics
   */
  getMetrics() {
    return {
      ...this.metrics,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Log metrics summary
   */
  logMetrics() {
    logger.info('Performance metrics summary', this.getMetrics());
  }

  /**
   * Reset metrics
   */
  resetMetrics() {
    this.metrics = {
      requests: {
        total: 0,
        errors: 0,
        slow: 0,
        verySlow: 0,
      },
      database: {
        queries: 0,
        slowQueries: 0,
        errors: 0,
      },
      auth: {
        logins: 0,
        failures: 0,
        tokenRefreshes: 0,
      },
    };
  }
}

/**
 * System Health Monitoring
 */
class SystemHealthService {
  /**
   * Get system health metrics
   */
  getHealthMetrics() {
    const memUsage = process.memoryUsage();
    const uptime = process.uptime();
    
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: {
        seconds: Math.floor(uptime),
        formatted: this.formatUptime(uptime),
      },
      memory: {
        heapUsed: this.formatBytes(memUsage.heapUsed),
        heapTotal: this.formatBytes(memUsage.heapTotal),
        external: this.formatBytes(memUsage.external),
        rss: this.formatBytes(memUsage.rss),
        heapUsedMB: Math.round(memUsage.heapUsed / 1024 / 1024),
        heapTotalMB: Math.round(memUsage.heapTotal / 1024 / 1024),
        usagePercent: Math.round((memUsage.heapUsed / memUsage.heapTotal) * 100),
      },
      node: {
        version: process.version,
        platform: process.platform,
        arch: process.arch,
      },
      environment: {
        nodeEnv: process.env.NODE_ENV,
        port: process.env.PORT,
      },
    };
  }

  /**
   * Format bytes to human-readable string
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * Format uptime to human-readable string
   */
  formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    
    if (days > 0) {
      return `${days}d ${hours}h ${minutes}m ${secs}s`;
    } else if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    } else {
      return `${secs}s`;
    }
  }

  /**
   * Check if system is healthy
   */
  isHealthy() {
    const memUsage = process.memoryUsage();
    const heapUsagePercent = (memUsage.heapUsed / memUsage.heapTotal) * 100;
    
    // Consider unhealthy if heap usage > 90%
    return heapUsagePercent < 90;
  }
}

// Create singleton instances
const errorTracking = new ErrorTrackingService();
const performanceMonitoring = new PerformanceMonitoringService();
const systemHealth = new SystemHealthService();

module.exports = {
  errorTracking,
  performanceMonitoring,
  systemHealth,
  // Convenience methods
  captureException: (error, context) => errorTracking.captureException(error, context),
  captureMessage: (message, level, context) => errorTracking.captureMessage(message, level, context),
  trackRequest: (duration, statusCode) => performanceMonitoring.trackRequest(duration, statusCode),
  trackDatabaseQuery: (duration, error) => performanceMonitoring.trackDatabaseQuery(duration, error),
  trackAuthEvent: (event, success) => performanceMonitoring.trackAuthEvent(event, success),
  getHealthMetrics: () => systemHealth.getHealthMetrics(),
  isHealthy: () => systemHealth.isHealthy(),
};
