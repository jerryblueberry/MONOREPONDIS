/**
 * Short-lived cache for GET /admin/workers list pages.
 * Repeat navigations / 304 paths should not re-run Atlas aggregations.
 */
const TTL_MS = 30_000;
const cache = new Map();

exports.getAdminWorkersCache = (key) => {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.payload;
};

exports.setAdminWorkersCache = (key, payload) => {
  if (!key || !payload) return;
  cache.set(key, { payload, expiresAt: Date.now() + TTL_MS });
};

exports.invalidateAdminWorkersCache = () => {
  cache.clear();
};
