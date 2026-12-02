const asyncHandler = require('express-async-handler');
const { sendAdminSuccess } = require('../utils/adminResponse');
const marketplaceInsights = require('../services/marketplaceInsightsService');
const {
  getAdminOpsCache,
  setAdminOpsCache,
  ADMIN_OPS_CACHE_TTL_MS,
} = require('../utils/adminOpsCache');

exports.getForecast = asyncHandler(async (req, res) => {
  const data = await marketplaceInsights.getForecast({
    weeks: req.query.weeks,
    horizon: req.query.horizon,
  });
  return sendAdminSuccess(res, data);
});

exports.getQuality = asyncHandler(async (req, res) => {
  const data = await marketplaceInsights.getQualityInsights();
  return sendAdminSuccess(res, data);
});

exports.getGeo = asyncHandler(async (req, res) => {
  const data = await marketplaceInsights.getGeoInsights({
    limit: req.query.limit,
    lng: req.query.lng,
    lat: req.query.lat,
    radiusKm: req.query.radiusKm,
  });
  return sendAdminSuccess(res, data);
});

exports.getOverview = asyncHandler(async (req, res) => {
  const cacheKey = [
    'insights:overview',
    req.query.weeks || 12,
    req.query.horizon || 4,
    req.query.limit || 20,
    req.query.lng || '',
    req.query.lat || '',
    req.query.radiusKm || '',
  ].join(':');

  const cached = getAdminOpsCache(cacheKey);
  if (cached) {
    return sendAdminSuccess(res, { ...cached, cache: { hit: true, ttlMs: ADMIN_OPS_CACHE_TTL_MS } });
  }

  const [forecast, quality, geo] = await Promise.all([
    marketplaceInsights.getForecast({
      weeks: req.query.weeks || 12,
      horizon: req.query.horizon || 4,
    }),
    marketplaceInsights.getQualityInsights(),
    marketplaceInsights.getGeoInsights({
      limit: req.query.limit || 20,
      lng: req.query.lng,
      lat: req.query.lat,
      radiusKm: req.query.radiusKm,
    }),
  ]);
  const payload = {
    forecast,
    quality,
    geo,
    evaluatedAt: new Date(),
  };
  setAdminOpsCache(cacheKey, payload);
  return sendAdminSuccess(res, {
    ...payload,
    cache: { hit: false, ttlMs: ADMIN_OPS_CACHE_TTL_MS },
  });
});
