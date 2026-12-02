const { RosterEvent } = require('../../models/Rostering');
const PlatformAuditLog = require('../../models/Platform/platform-audit-log-model');
const { stripRestrictedKeys } = require('./rosterPrivacySerializers');

const recordRosterEvent = async ({
  actorId,
  actorRole,
  entityType,
  entityId,
  action,
  beforeStatus,
  afterStatus,
  reasonCode,
  reasonText,
  requestId,
  meta,
  dualWritePlatform = true,
}) => {
  const safeMeta = stripRestrictedKeys(meta || {});
  const event = await RosterEvent.create({
    actorId,
    actorRole,
    entityType,
    entityId,
    action,
    beforeStatus: beforeStatus || null,
    afterStatus: afterStatus || null,
    reasonCode: reasonCode || null,
    reasonText: reasonText || null,
    requestId: requestId || null,
    meta: safeMeta,
  });

  if (dualWritePlatform && actorId) {
    try {
      await PlatformAuditLog.create({
        domain: 'matching',
        action: `roster.${action}`,
        entityType,
        entityId,
        actorId,
        description: `${action} ${entityType}`,
        meta: {
          beforeStatus,
          afterStatus,
          reasonCode,
          requestId,
        },
      });
    } catch {
      // Platform audit is best-effort; RosterEvent remains source of truth
    }
  }

  return event;
};

module.exports = {
  recordRosterEvent,
};
