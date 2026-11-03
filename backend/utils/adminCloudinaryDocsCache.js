/**
 * Cache for GET /admin/cloudinary/documents.
 * Scan is expensive; keep a warm payload between admin navigations / refreshes.
 * Cron cleanup and orphan delete invalidate this.
 */
const TTL_MS = 3 * 60 * 1000;
const cache = new Map();

exports.getAdminCloudinaryDocsCache = (key = 'all') => {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.payload;
};

exports.setAdminCloudinaryDocsCache = (key, payload) => {
  if (!key || !payload) return;
  cache.set(key, { payload, expiresAt: Date.now() + TTL_MS });
};

exports.invalidateAdminCloudinaryDocsCache = () => {
  cache.clear();
};

exports.ADMIN_CLOUDINARY_DOCS_CACHE_TTL_MS = TTL_MS;
