require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const morgan = require('morgan');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const cookieParser = require('cookie-parser');
const { logger, httpLogger } = require('./config/logger');
const requestContext = require('./middlewares/requestContext');
const { requestMonitoring, errorTrackingMiddleware, getHealthCheckData } = require('./middlewares/monitoringMiddleware');
const { errorTracking, systemHealth } = require('./services/monitoringService');


const authRoutes = require('./routes/auth-routes');
const onBoardingRoutes = require('./routes/worker-profile-routes');
const WorkerCertificate = require('./routes/worker-certification-route');
const AdminRoute = require('./routes/admin-routes');
const DocumentTrackingRoute = require('./routes/document-tracking-routes');
const WorkerReferenceRoutes = require('./routes/worker-reference-routes');
const UpcomingHolidaysRoutes = require('./routes/upcoming-holidays-routes');
const AppError = require('./utils/appError');
const connectDB = require('./config/db');
const WorkerOtherCertificationsRoutes = require('./routes/worker-other-certifications');
const DemoRoutes  = require('./demo-ocr/routes/demo-routes')
const MindeeRoutes = require('./demo-mindee/routes/mindee-routes');
const DocumentOcrRoutes = require('./routes/document-ocr-routes');
const Timesheet = require('./routes/timesheet-routes')
const ProgressNote = require('./routes/progress-note-routes')
const NotificationRoutes = require('./routes/notification-routes');
const CronRoutes = require('./routes/cron-routes');
const app = express();
const ClientProfileRoutes = require('./routes/client-profile-routes');
const ClientWorkerMatchingRoutes = require('./routes/Client-Worker-Matching/client-worker-matching');
console.log("Hello World");
// 1) GLOBAL MIDDLEWARES
// Trust proxy for proper IP detection and security headers (required for Render deployment)
app.set('trust proxy', true);
console.log("Helmet");// Security HTTP headers
app.use(helmet());
console.log("FOr the client notificiation");


// HTTP request logging
// NOTE: We use httpLogger instead of Morgan to avoid duplicate logs
// httpLogger provides better structured logging with performance metrics
app.use(httpLogger);

// Correlation and per-request logger
app.use(requestContext);

// Real-time monitoring middleware (performance tracking)
app.use(requestMonitoring);

// Enable CORS
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:8000",
  "https://newsupport-saas.netlify.app",
  "https://backend-for-the-saas-short-git-fbdf2e-jerryblueberrys-projects.vercel.app"
];

// Env-driven origins: the canonical app URL plus optional comma-separated extras
// (used by the Cloudflare tunnel demo, where the public URL changes every run).
const envOrigins = [
  process.env.FRONTEND_URL,
  ...(process.env.ALLOWED_ORIGINS || '').split(','),
]
  .map((value) => (value || '').trim().replace(/\/+$/, ''))
  .filter(Boolean);
envOrigins.forEach((origin) => {
  if (!allowedOrigins.includes(origin)) allowedOrigins.push(origin);
});

// Allow Netlify preview deployments (pattern matching)
const isNetlifyOrigin = (origin) => {
  if (!origin) return false;
  return origin.includes('.netlify.app') || origin.includes('netlify.app');
};

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (mobile apps, Postman, etc.)
      if (!origin) {
        logger.debug('CORS: Allowing request with no origin');
        return callback(null, true);
      }
      
      // Check exact match first
      if (allowedOrigins.indexOf(origin) !== -1) {
        logger.debug(`CORS: Allowing exact match origin: ${origin}`);
        return callback(null, true);
      }
      
      // Check Netlify pattern match
      if (isNetlifyOrigin(origin)) {
        logger.info(`CORS: Allowing Netlify origin: ${origin}`);
        return callback(null, true);
      }
      
      // Blocked origin
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      logger.warn(`CORS blocked request from origin: ${origin}`);
      return callback(new Error(msg), false);
    },
    credentials: true, // CRITICAL: Required for cookies to work cross-domain
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'X-Device-Id'],
    exposedHeaders: ['Set-Cookie'],
    maxAge: 86400 // 24 hours
  })
);

// Handle preflight requests
app.options('*', cors());

// Body parser
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Cookie parser
app.use(cookieParser());
app.use((req, res, next) => {
  // Ensure cookies are properly parsed
  if (req.cookies) {
    res.locals.cookies = req.cookies;
  }
  next();
});

// Data sanitization
app.use(mongoSanitize());
app.use(hpp({ whitelist: ['role'] }));

// 2) ROUTES
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/onboarding', onBoardingRoutes);
app.use('/api/v1/certification/worker', WorkerCertificate);
app.use('/api/v1/admin',AdminRoute);
app.use('/api/v1/documents-tracking',DocumentTrackingRoute);
app.use('/api/v1/references', WorkerReferenceRoutes);
app.use('/api/v1/upcoming-holidays', UpcomingHolidaysRoutes);
app.use('/api/v1/other-certifications', WorkerOtherCertificationsRoutes);
app.use('/api/v1/demo-ocr',DemoRoutes);
app.use('/api/v1/demo-mindee',MindeeRoutes);
app.use('/api/v1/documents', DocumentOcrRoutes);
app.use('/api/v1/timesheet',Timesheet)
app.use('/api/v1/progress-note',ProgressNote);
app.use('/api/v1/care-record', require('./routes/care-record-compliance-routes'));
app.use('/api/v1/notifications', NotificationRoutes);
app.use('/api/v1/cron', CronRoutes);
app.use('/api/v1/client', ClientProfileRoutes);
app.use('/api/v1/client/messages', require('./routes/client-messages-routes'));
app.use('/api/v1/client/matching', ClientWorkerMatchingRoutes);
const JobRoutes = require('./routes/job-routes');
app.use('/api/v1/jobs', JobRoutes);

const {
  workerRouter: rosteringWorkerRouter,
  clientRouter: rosteringClientRouter,
} = require('./routes/rostering-routes');
app.use('/api/v1/worker/roster', rosteringWorkerRouter);
app.use('/api/v1/client/roster', rosteringClientRouter);

// Temporary public route for search text regeneration (no auth required for migration)
const AdminRegenerateSearchRoute = require('./routes/Client-Worker-Matching/admin-regenerate-search');
app.use('/api/v1/migration', AdminRegenerateSearchRoute);
// Handle favicon requests
app.get('/favicon.ico', (req, res) => {
  res.status(204).end(); // No content response
});

// Handle Chrome devtools requests
app.get('/.well-known/appspecific/com.chrome.devtools.json', (req, res) => {
  res.status(204).end(); // No content response
});

console.log("Running");

// Health check endpoint with system metrics
app.get('/api/v1/status', (req, res) => {
  logger.info('Status check');
  res.status(200).json({
    status: 'success',
    message: 'Server is running',
    timestamp: new Date().toISOString(),
  });
});

// Enhanced health check with system metrics
app.get('/api/v1/health', (req, res) => {
  try {
    const healthData = getHealthCheckData();
    const statusCode = systemHealth.isHealthy() ? 200 : 503;
    res.status(statusCode).json(healthData);
  } catch (error) {
    logger.error('Health check failed', { error: error.message });
    res.status(503).json({
      status: 'error',
      message: 'Health check failed',
      timestamp: new Date().toISOString(),
    });
  }
});

// 3) ERROR HANDLING
// 404 routes - logged as warnings (not normal flow)
app.all('*', (req, res, next) => {
  // Only log 404s for non-OPTIONS requests (OPTIONS are preflight, not errors)
  if (req.method !== 'OPTIONS') {
    logger.warn('Route not found', { 
      path: req.originalUrl,
      method: req.method,
      ip: req.ip,
      // Don't log userAgent for 404s (reduces log size)
    });
  }
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
});

// Global error handler with error tracking
app.use(errorTrackingMiddleware);

// Global error handler
app.use((err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  logger.error('Application error', {
    error: err.message,
    stack: err.stack,
    statusCode: err.statusCode,
    path: req.originalUrl,
    correlationId: req.headers['x-request-id'] || req.id,
  });

  if (process.env.NODE_ENV === 'development') {
    res.status(err.statusCode).json({
      success: false,
      status: err.status,
      error: err,
      message: err.message,
      ...(err.code ? { code: err.code } : {}),
      stack: err.stack
    });
  } else {
    // Production error response
    if (err.isOperational) {
      res.status(err.statusCode).json({
        success: false,
        status: err.status,
        message: err.message,
        ...(err.code ? { code: err.code } : {}),
      });
    } else {
      // Programming or unknown errors
      logger.error('Unexpected error', { error: err });
      res.status(500).json({
        success: false,
        status: 'error',
        message: 'Something went wrong'
      });
    }
  }
});


// 4) START SERVER
const port = process.env.PORT || 8000;
connectDB();

const server = app.listen(port, () => {
  logger.info(`App running on port ${port}...`);
});

// Handle unhandled rejections with error tracking
process.on('unhandledRejection', err => {
  logger.error('UNHANDLED REJECTION! 💥 Shutting down...', {
    error: err.message,
    stack: err.stack
  });
  
  // Capture in error tracking service
  errorTracking.captureException(err, {
    type: 'unhandledRejection',
    fatal: true,
  });
  
  server.close(() => process.exit(1));
});

// Handle uncaught exceptions with error tracking
process.on('uncaughtException', err => {
  logger.error('UNCAUGHT EXCEPTION! 💥 Shutting down...', {
    error: err.message,
    stack: err.stack
  });
  
  // Capture in error tracking service
  errorTracking.captureException(err, {
    type: 'uncaughtException',
    fatal: true,
  });
  
  server.close(() => process.exit(1));
});

console.log("CHANGED");
console.log("CHANGED2");