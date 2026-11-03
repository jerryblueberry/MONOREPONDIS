const { v4: uuidv4 } = require('uuid');
const { logger } = require('../config/logger');
const { getAnonymizedIPForLogging } = require('../utils/ipAnonymizer');

module.exports = (req, res, next) => {
  const correlationId = req.headers['x-request-id'] || uuidv4();
  res.locals.correlationId = correlationId;

  const deviceId = req.headers['x-device-id'];
  const anonymizedIp = getAnonymizedIPForLogging(req.ip);
  const userAgent = req.get('user-agent');

  // Attach a child logger enriched with request context
  // Max listeners are automatically set via overridden child() method in logger config
  req.log = logger.child({
    correlationId,
    ip: anonymizedIp,
    userAgent,
    deviceId,
    path: req.originalUrl,
    method: req.method
  });

  // Echo correlation id for client-side tracing
  res.setHeader('x-request-id', correlationId);

  next();
};


