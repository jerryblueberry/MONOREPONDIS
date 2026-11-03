/**
 * Short-lived in-memory cache for GET /onboarding/overview.
 * Atlas RTT makes fresh aggregations ~0.5–1s; repeat navigations should be free.
 */
const OVERVIEW_TTL_MS = 45_000;
const cache = new Map();

const keyOf = (userId) => String(userId);

exports.getOverviewCache = (userId) => {
  const key = keyOf(userId);
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.payload;
};

exports.setOverviewCache = (userId, payload) => {
  if (!userId || !payload) return;
  cache.set(keyOf(userId), {
    payload,
    expiresAt: Date.now() + OVERVIEW_TTL_MS,
  });
};

exports.invalidateOverviewCache = (userId) => {
  if (!userId) return;
  cache.delete(keyOf(userId));
};

exports.clearOverviewCache = () => {
  cache.clear();
};
