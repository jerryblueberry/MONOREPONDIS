/**
 * Onboarding audit middleware (optimized for production)
 * 
 * SaaS best practice: Only log errors and warnings, not every successful request.
 * HTTP logger already captures all requests, so this middleware focuses on
 * onboarding-specific errors and security events.
 */
module.exports = (req, res, next) => {
  const start = Date.now();
  const userId = req.user?._id;
  const role = req.user?.role;

  // REMOVED: Verbose "route access" logging (httpLogger already handles this)
  // Only log in debug mode if needed
  if (process.env.LOG_LEVEL === 'debug') {
    req.log?.debug('Onboarding route access', {
      userId,
      role,
      method: req.method,
      path: req.originalUrl
    });
  }

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    
    // Only log errors and warnings (not successful requests)
    // Successful requests are already logged by httpLogger
    if (res.statusCode >= 500) {
      req.log?.error('Onboarding route error', {
        userId,
        role,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        duration: `${durationMs}ms`
      });
    } else if (res.statusCode >= 400) {
      req.log?.warn('Onboarding route warning', {
        userId,
        role,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        duration: `${durationMs}ms`
      });
    }
    // REMOVED: Success logging (httpLogger already handles this)
  });

  next();
};


