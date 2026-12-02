/**
 * Cron Job Configuration
 * This file contains configuration for external cron job services
 * Following industry best practices for cron job management
 */

const cronConfig = {
  // Environment variables that should be set
  requiredEnvVars: [
    'CRON_SECRET',
    'NODE_ENV',
    'MONGODB_URI'
  ],

  // Cron job endpoints configuration
  endpoints: {
    // Main certificate status update endpoint
    updateCertificates: {
      url: '/api/v1/cron/update-certificates',
      method: 'POST',
      schedule: '0 2 * * *', // Daily at 2 AM UTC
      description: 'Updates certificate statuses from Pending to Expiring Soon/Expired',
      timeout: 300000, // 5 minutes timeout
      retryAttempts: 3,
      retryDelay: 60000 // 1 minute between retries
    },

    // Notification cleanup endpoint
    cleanupNotifications: {
      url: '/api/v1/cron/cleanup-notifications',
      method: 'POST',
      schedule: '0 3 * * 0', // Weekly on Sunday at 3 AM UTC
      description: 'Cleans up expired notifications older than 60 days',
      timeout: 120000, // 2 minutes timeout
      retryAttempts: 2,
      retryDelay: 30000 // 30 seconds between retries
    },

    // Cloudinary orphan cleanup endpoint
    cleanupCloudinary: {
      url: '/api/v1/cron/cleanup-cloudinary',
      method: 'POST',
      schedule: '0 4 * * 0', // Weekly on Sunday at 4 AM UTC
      description: 'Deletes orphan Cloudinary assets not referenced in DB',
      timeout: 600000, // 10 minutes timeout
      retryAttempts: 2,
      retryDelay: 60000 // 1 minute between retries
    },

    // Health check endpoint
    healthCheck: {
      url: '/api/v1/cron/health',
      method: 'GET',
      schedule: '*/15 * * * *', // Every 15 minutes
      description: 'Health check for cron job system',
      timeout: 30000, // 30 seconds timeout
      retryAttempts: 1,
      retryDelay: 10000 // 10 seconds between retries
    },

    careRecordReminders: {
      url: '/api/v1/cron/care-record-reminders',
      method: 'POST',
      schedule: '0 * * * *', // Hourly
      description: 'Missing progress-note reminders + incident SLA sweep',
      timeout: 120000,
      retryAttempts: 1,
      retryDelay: 30000,
    },

    notificationOutbox: {
      url: '/api/v1/cron/notification-outbox',
      method: 'POST',
      schedule: '*/10 * * * *',
      description: 'Process Mongo email outbox (document expiry) — no BullMQ',
      timeout: 120000,
      retryAttempts: 1,
      retryDelay: 30000,
    },

    rosterExpireOffers: {
      url: '/api/v1/cron/roster/expire-offers',
      method: 'POST',
      schedule: '*/15 * * * *',
      description: 'Expire pending shift offers past deadline',
      timeout: 120000,
      retryAttempts: 1,
      retryDelay: 30000,
    },
    rosterComplianceRecheck: {
      url: '/api/v1/cron/roster/compliance-recheck',
      method: 'POST',
      schedule: '0 * * * *',
      description: 'Flag CONFIRMED shifts if worker compliance lapsed',
      timeout: 180000,
      retryAttempts: 1,
      retryDelay: 30000,
    },
    rosterReminders: {
      url: '/api/v1/cron/roster/reminders',
      method: 'POST',
      schedule: '*/30 * * * *',
      description: 'Shift reminders 24h / 2h before start',
      timeout: 120000,
      retryAttempts: 1,
      retryDelay: 30000,
    },
    rosterGenerateRecurring: {
      url: '/api/v1/cron/roster/generate-recurring',
      method: 'POST',
      schedule: '0 1 * * *',
      description: 'Generate recurring roster occurrences (idempotent)',
      timeout: 300000,
      retryAttempts: 1,
      retryDelay: 60000,
    },
  },

  // Certificate / document expiry (product defaults — not statutory)
  documentExpiry: {
    timeZone: 'Australia/Sydney',
    thresholds: {
      advance: 90,
      followUp: 60,
      important: 30,
      urgent: 7,
      expired: 0,
    },
    outboxSchedule: '*/10 * * * *', // every 10 minutes
  },

  // Certificate status update configuration
  certificateUpdate: {
    // Days before expiry to mark as "Expiring Soon"
    expiringSoonThreshold: 30,
    
    // Days before expiry to send urgent notifications
    urgentNotificationThreshold: 7,
    
    // Batch size for processing profiles
    batchSize: 100,
    
    // Maximum execution time in milliseconds
    maxExecutionTime: 300000, // 5 minutes
    
    // Notification settings
    notifications: {
      enabled: true,
      sendForStatuses: ['Expiring Soon', 'Expired'],
      includeAdminNotification: false, // Set to true if you want admin notifications
      // Enhanced notification settings
      notificationTypes: {
        regular: {
          enabled: true,
          sendForStatuses: ['Expiring Soon', 'Expired']
        },
        other: {
          enabled: true,
          sendForStatuses: ['Expiring Soon', 'Expired']
        }
      }
    },
    
    // Enhanced processing settings
    processing: {
      // Enable parallel processing for better performance
      enableParallelProcessing: true,
      maxConcurrentProfiles: 10,
      
      // Retry settings for failed operations
      retrySettings: {
        maxRetries: 3,
        retryDelay: 1000, // 1 second
        exponentialBackoff: true
      },
      
      // Progress reporting
      progressReporting: {
        enabled: true,
        reportInterval: 50, // Report progress every 50 profiles
        logProgress: true
      }
    }
  },

  // Enhanced logging configuration
  logging: {
    level: 'info',
    includeRequestDetails: true,
    includeResponseDetails: false, // Set to true for debugging
    logExecutionTime: true,
    logErrorDetails: true,
    
    // Enhanced logging features
    consoleOutput: {
      enabled: true,
      useEmojis: true,
      showProgress: true,
      showDetailedStats: true
    },
    
    // Structured logging
    structuredLogging: {
      enabled: true,
      includeStackTrace: process.env.NODE_ENV === 'development',
      includeRequestId: true,
      includeUserContext: true
    },
    
    // Performance logging
    performanceLogging: {
      enabled: true,
      logSlowQueries: true,
      slowQueryThreshold: 1000, // 1 second
      logMemoryUsage: true,
      logExecutionMetrics: true
    }
  },

  // Security configuration
  security: {
    // Bearer token for authentication
    bearerToken: process.env.CRON_SECRET || 'your-secure-cron-secret',
    
    // IP whitelist (optional - leave empty to allow all IPs)
    allowedIPs: [],
    
    // Rate limiting
    rateLimit: {
      windowMs: 60000, // 1 minute
      maxRequests: 10 // Max 10 requests per minute per IP
    }
  },

  // Enhanced monitoring and alerting
  monitoring: {
    // Enable monitoring
    enabled: true,
    
    // Alert on failures
    alertOnFailure: true,
    
    // Alert on long execution times
    alertOnSlowExecution: true,
    slowExecutionThreshold: 120000, // 2 minutes
    
    // Enhanced alerting settings
    alerting: {
      // Webhook for alerts (optional)
      webhook: process.env.ALERT_WEBHOOK_URL || null,
      
      // Email alerts (optional)
      email: {
        enabled: process.env.ALERT_EMAIL_ENABLED === 'true',
        recipients: process.env.ALERT_EMAIL_RECIPIENTS ? process.env.ALERT_EMAIL_RECIPIENTS.split(',') : [],
        from: process.env.ALERT_EMAIL_FROM || 'noreply@aecuscare.com'
      },
      
      // Slack alerts (optional)
      slack: {
        enabled: process.env.SLACK_ALERTS_ENABLED === 'true',
        webhookUrl: process.env.SLACK_WEBHOOK_URL || null,
        channel: process.env.SLACK_ALERT_CHANNEL || '#alerts'
      },
      
      // Alert thresholds
      thresholds: {
        failureRate: 0.1, // Alert if failure rate > 10%
        executionTime: 300000, // Alert if execution time > 5 minutes
        errorCount: 10, // Alert if error count > 10
        notificationFailures: 5 // Alert if notification failures > 5
      }
    },
    
    // Performance monitoring
    performance: {
      enabled: true,
      trackMetrics: true,
      metricsRetention: 30, // days
      
      // Key performance indicators
      kpis: {
        averageExecutionTime: true,
        successRate: true,
        errorRate: true,
        notificationDeliveryRate: true,
        certificateUpdateRate: true
      }
    },
    
    // Health checks
    healthChecks: {
      enabled: true,
      checkInterval: 300000, // 5 minutes
      timeout: 30000, // 30 seconds
      
      // Health check endpoints
      endpoints: [
        '/api/v1/cron/health',
        '/api/v1/cron/certificate-stats'
      ]
    }
  }
};

/**
 * Get cron job configuration for external services
 * @param {string} service - The cron service name (e.g., 'cron-job.org')
 * @returns {Object} Configuration object
 */
function getCronJobConfig(service = 'cron-job.org') {
  const baseUrl = process.env.API_BASE_URL || 'https://your-app.onrender.com';
  
  return {
    service,
    baseUrl,
    jobs: [
      {
        name: 'Certificate Status Update',
        url: `${baseUrl}${cronConfig.endpoints.updateCertificates.url}`,
        method: cronConfig.endpoints.updateCertificates.method,
        schedule: cronConfig.endpoints.updateCertificates.schedule,
        headers: {
          'Authorization': `Bearer ${cronConfig.security.bearerToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'CronJob-Service/1.0'
        },
        timeout: cronConfig.endpoints.updateCertificates.timeout,
        retryAttempts: cronConfig.endpoints.updateCertificates.retryAttempts,
        retryDelay: cronConfig.endpoints.updateCertificates.retryDelay,
        description: cronConfig.endpoints.updateCertificates.description
      },
      {
        name: 'Cloudinary Orphan Cleanup',
        url: `${baseUrl}${cronConfig.endpoints.cleanupCloudinary.url}`,
        method: cronConfig.endpoints.cleanupCloudinary.method,
        schedule: cronConfig.endpoints.cleanupCloudinary.schedule,
        headers: {
          'Authorization': `Bearer ${cronConfig.security.bearerToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'CronJob-Service/1.0'
        },
        timeout: cronConfig.endpoints.cleanupCloudinary.timeout,
        retryAttempts: cronConfig.endpoints.cleanupCloudinary.retryAttempts,
        retryDelay: cronConfig.endpoints.cleanupCloudinary.retryDelay,
        description: cronConfig.endpoints.cleanupCloudinary.description
      },
      {
        name: 'Notification Cleanup',
        url: `${baseUrl}${cronConfig.endpoints.cleanupNotifications.url}`,
        method: cronConfig.endpoints.cleanupNotifications.method,
        schedule: cronConfig.endpoints.cleanupNotifications.schedule,
        headers: {
          'Authorization': `Bearer ${cronConfig.security.bearerToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'CronJob-Service/1.0'
        },
        timeout: cronConfig.endpoints.cleanupNotifications.timeout,
        retryAttempts: cronConfig.endpoints.cleanupNotifications.retryAttempts,
        retryDelay: cronConfig.endpoints.cleanupNotifications.retryDelay,
        description: cronConfig.endpoints.cleanupNotifications.description
      },
      {
        name: 'Health Check',
        url: `${baseUrl}${cronConfig.endpoints.healthCheck.url}`,
        method: cronConfig.endpoints.healthCheck.method,
        schedule: cronConfig.endpoints.healthCheck.schedule,
        headers: {
          'Authorization': `Bearer ${cronConfig.security.bearerToken}`,
          'User-Agent': 'CronJob-Service/1.0'
        },
        timeout: cronConfig.endpoints.healthCheck.timeout,
        retryAttempts: cronConfig.endpoints.healthCheck.retryAttempts,
        retryDelay: cronConfig.endpoints.healthCheck.retryDelay,
        description: cronConfig.endpoints.healthCheck.description
      },
      {
        name: 'Care Record Reminders',
        url: `${baseUrl}${cronConfig.endpoints.careRecordReminders.url}`,
        method: cronConfig.endpoints.careRecordReminders.method,
        schedule: cronConfig.endpoints.careRecordReminders.schedule,
        headers: {
          'Authorization': `Bearer ${cronConfig.security.bearerToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'CronJob-Service/1.0'
        },
        timeout: cronConfig.endpoints.careRecordReminders.timeout,
        retryAttempts: cronConfig.endpoints.careRecordReminders.retryAttempts,
        retryDelay: cronConfig.endpoints.careRecordReminders.retryDelay,
        description: cronConfig.endpoints.careRecordReminders.description
      }
    ]
  };
}

/**
 * Validate cron job configuration
 * @returns {Object} Validation result
 */
function validateConfig() {
  const errors = [];
  const warnings = [];

  // Check required environment variables
  cronConfig.requiredEnvVars.forEach(envVar => {
    if (!process.env[envVar]) {
      errors.push(`Missing required environment variable: ${envVar}`);
    }
  });

  // Check if CRON_SECRET is using default value
  if (process.env.CRON_SECRET === 'your-secure-cron-secret') {
    warnings.push('CRON_SECRET is using default value. Please set a secure secret in production.');
  }

  // Check if API_BASE_URL is set
  if (!process.env.API_BASE_URL) {
    warnings.push('API_BASE_URL is not set. Using default URL which may not work in production.');
  }

  // Enhanced validation for monitoring settings
  if (cronConfig.monitoring.alerting.email.enabled && cronConfig.monitoring.alerting.email.recipients.length === 0) {
    warnings.push('Email alerts are enabled but no recipients are configured.');
  }

  if (cronConfig.monitoring.alerting.slack.enabled && !cronConfig.monitoring.alerting.slack.webhookUrl) {
    warnings.push('Slack alerts are enabled but no webhook URL is configured.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Get enhanced cron job configuration with monitoring
 * @param {string} service - The cron service name
 * @returns {Object} Enhanced configuration object
 */
function getEnhancedCronJobConfig(service = 'cron-job.org') {
  const baseUrl = process.env.API_BASE_URL || 'https://your-app.onrender.com';
  const config = getCronJobConfig(service);
  
  // Add monitoring and alerting configuration
  config.monitoring = {
    enabled: cronConfig.monitoring.enabled,
    alerting: cronConfig.monitoring.alerting,
    performance: cronConfig.monitoring.performance,
    healthChecks: cronConfig.monitoring.healthChecks
  };
  
  // Add enhanced logging configuration
  config.logging = cronConfig.logging;
  
  // Add processing configuration
  config.processing = cronConfig.certificateUpdate.processing;
  
  return config;
}

/**
 * Get cron job status and health information
 * @returns {Object} Status information
 */
function getCronJobStatus() {
  const validation = validateConfig();
  
  return {
    status: validation.isValid ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    configuration: {
      isValid: validation.isValid,
      errors: validation.errors,
      warnings: validation.warnings
    },
    monitoring: {
      enabled: cronConfig.monitoring.enabled,
      alerting: {
        email: cronConfig.monitoring.alerting.email.enabled,
        slack: cronConfig.monitoring.alerting.slack.enabled,
        webhook: !!cronConfig.monitoring.alerting.webhook
      }
    },
    endpoints: Object.keys(cronConfig.endpoints).map(key => ({
      name: key,
      url: cronConfig.endpoints[key].url,
      schedule: cronConfig.endpoints[key].schedule,
      description: cronConfig.endpoints[key].description
    }))
  };
}

module.exports = {
  cronConfig,
  getCronJobConfig,
  getEnhancedCronJobConfig,
  validateConfig,
  getCronJobStatus
};
