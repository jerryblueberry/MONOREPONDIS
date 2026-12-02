const PlatformAuditLog = require('../models/Platform/platform-audit-log-model');
const { logger } = require('../config/logger');

async function logPlatformEvent({
  domain,
  action,
  entityType,
  entityId,
  actorId,
  description = '',
  meta = null,
  req = null,
}) {
  try {
    let ipAddress;
    let userAgent;
    if (req) {
      const forwarded = req.headers?.['x-forwarded-for'];
      const ipFromForwarded = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
      ipAddress = ipFromForwarded || req.ip || req.socket?.remoteAddress;
      userAgent = req.headers?.['user-agent']
        ? String(req.headers['user-agent']).slice(0, 512)
        : undefined;
    }
    const doc = await PlatformAuditLog.create({
      domain,
      action,
      entityType,
      entityId,
      actorId,
      description,
      meta,
      ...(ipAddress ? { ipAddress: String(ipAddress).slice(0, 64) } : {}),
      ...(userAgent ? { userAgent } : {}),
    });
    return doc;
  } catch (err) {
    logger.error('Platform audit write failed', { domain, action, error: err.message });
    return null;
  }
}

async function listPlatformAudit({ domain, page = 1, limit = 50 } = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const skip = (pageNum - 1) * limitNum;
  const query = {};
  if (domain) query.domain = domain;

  const [total, items] = await Promise.all([
    PlatformAuditLog.countDocuments(query),
    PlatformAuditLog.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('actorId', 'firstName lastName email')
      .lean(),
  ]);

  return {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: total > 0 ? Math.ceil(total / limitNum) : 0,
    },
  };
}

module.exports = {
  logPlatformEvent,
  listPlatformAudit,
};
