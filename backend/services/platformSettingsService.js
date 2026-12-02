const PlatformSettings = require('../models/Platform/platform-settings-model');
const { logPlatformEvent } = require('./platformAuditService');

const DEFAULTS = {
  key: 'default',
  version: '1',
};

let cache = { at: 0, settings: null };
const CACHE_MS = 30_000;

async function getSettings() {
  if (cache.settings && Date.now() - cache.at < CACHE_MS) return cache.settings;
  let settings = await PlatformSettings.findOne({ key: 'default' }).lean();
  if (!settings) {
    const created = await PlatformSettings.create(DEFAULTS);
    settings = created.toObject();
  }
  cache = { at: Date.now(), settings };
  return settings;
}

async function updateSettings(actorId, patch = {}, req = null) {
  const current = await getSettings();
  const nextVersion = String(Number(current.version || 1) + 1);
  const allowedRoots = ['retention', 'legalHold', 'matching', 'incidents'];
  const $set = { version: nextVersion, updatedBy: actorId };

  for (const root of allowedRoots) {
    if (patch[root] && typeof patch[root] === 'object') {
      for (const [k, v] of Object.entries(patch[root])) {
        if (v !== undefined) $set[`${root}.${k}`] = v;
      }
    }
  }

  const updated = await PlatformSettings.findOneAndUpdate(
    { key: 'default' },
    { $set },
    { new: true, upsert: true },
  );

  cache = { at: 0, settings: null };

  try {
    const { invalidateAdminOpsCache } = require('../utils/adminOpsCache');
    invalidateAdminOpsCache('queues');
    invalidateAdminOpsCache('insights');
  } catch {
    /* optional */
  }

  await logPlatformEvent({
    domain: 'settings',
    action: 'updated',
    entityType: 'PlatformSettings',
    entityId: updated._id,
    actorId,
    description: `Platform settings updated to version ${nextVersion}`,
    meta: { fromVersion: current.version, toVersion: nextVersion, patch },
    req,
  });

  return updated;
}

module.exports = {
  getSettings,
  updateSettings,
};
