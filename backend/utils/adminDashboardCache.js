/**
 * Short-lived cache for admin dashboard KPI + details payloads.
 * Counts/aggregations are expensive; period toggles and remounts reuse warm data.
 * Concurrent cold misses share one in-flight loader (singleflight).
 */
const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 32;
const cache = new Map();
const inflight = new Map();

const get = (key) => {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.payload;
};

const set = (key, payload) => {
  if (!key || !payload) return;
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, { payload, expiresAt: Date.now() + TTL_MS });
};

const clear = () => {
  cache.clear();
  inflight.clear();
};

/**
 * Return cached payload, or run loader once while others await the same promise.
 */
const getOrLoad = async (key, loader) => {
  const cached = get(key);
  if (cached) {
    return { payload: cached, fromCache: true };
  }

  if (inflight.has(key)) {
    return { payload: await inflight.get(key), fromCache: false };
  }

  const promise = Promise.resolve()
    .then(loader)
    .then((payload) => {
      set(key, payload);
      return payload;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return { payload: await promise, fromCache: false };
};

module.exports = {
  getAdminDashboardCache: get,
  setAdminDashboardCache: set,
  getOrLoadAdminDashboardCache: getOrLoad,
  invalidateAdminDashboardCache: clear,
  ADMIN_DASHBOARD_CACHE_TTL_MS: TTL_MS,
};
