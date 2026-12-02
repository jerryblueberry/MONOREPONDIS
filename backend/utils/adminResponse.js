/**
 * Consistent admin API envelope for Phase 1–5 ops surfaces.
 * Always: { status: 'success', data, message?, meta? }
 */

function sendAdminSuccess(res, data, { statusCode = 200, message, meta } = {}) {
  const body = { status: 'success', data };
  if (message) body.message = message;
  if (meta) body.meta = meta;
  return res.status(statusCode).json(body);
}

module.exports = {
  sendAdminSuccess,
};
