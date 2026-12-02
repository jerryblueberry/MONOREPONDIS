/**
 * Short TTL cache for heavy admin ops aggregations (queues, insights overview).
 */
const DEFAULT_TTL_MS = 45_000;
const cache = new Map();

function getAdminOpsCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.payload;
}

function setAdminOpsCache(key, payload, ttlMs = DEFAULT_TTL_MS) {
  if (!key || payload == null) return;
  cache.set(key, { payload, expiresAt: Date.now() + ttlMs });
}

function invalidateAdminOpsCache(prefix) {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (String(key).startsWith(prefix)) cache.delete(key);
  }
}

module.exports = {
  getAdminOpsCache,
  setAdminOpsCache,
  invalidateAdminOpsCache,
  ADMIN_OPS_CACHE_TTL_MS: DEFAULT_TTL_MS,
};
