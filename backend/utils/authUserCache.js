/**
 * Short-lived in-memory cache for auth User lookups.
 * Cuts repeated User.findById RTTs when the client fires many protected requests in parallel.
 */
const AUTH_USER_TTL_MS = 30_000;
const cache = new Map();

const keyOf = (userId) => String(userId);

exports.getAuthUser = (userId) => {
  const key = keyOf(userId);
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.user;
};

exports.setAuthUser = (user) => {
  if (!user?._id) return;
  cache.set(keyOf(user._id), {
    user,
    expiresAt: Date.now() + AUTH_USER_TTL_MS,
  });
};

exports.invalidateAuthUser = (userId) => {
  if (!userId) return;
  cache.delete(keyOf(userId));
};

exports.clearAuthUserCache = () => {
  cache.clear();
};
