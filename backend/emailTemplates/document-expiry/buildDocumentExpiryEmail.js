/**
 * Simple HTML email for document expiry (no sensitive IDs / clearance numbers).
 */
function buildDocumentExpiryEmail({ title, body, portalPath = '/certifications', meta = {} }) {
  const frontend = process.env.FRONTEND_URL || process.env.CLIENT_URL || 'http://localhost:5173';
  const link = `${frontend.replace(/\/$/, '')}${portalPath.startsWith('/') ? portalPath : `/${portalPath}`}`;
  const expiryLine = meta.expiryDate
    ? `<p><strong>Expiry date:</strong> ${escapeHtml(String(meta.expiryDate))}</p>`
    : '';
  const remainingLine =
    meta.daysRemaining != null
      ? `<p><strong>Time remaining:</strong> ${escapeHtml(String(meta.daysRemaining))} days</p>`
      : '';

  return `<!DOCTYPE html>
<html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111;max-width:560px;margin:0 auto;padding:24px;">
  <p style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.04em;">AecusCare · Automated notification</p>
  <h1 style="font-size:20px;margin:8px 0 16px;">${escapeHtml(title || 'Document reminder')}</h1>
  <p>${escapeHtml(body || '')}</p>
  ${expiryLine}
  ${remainingLine}
  <p style="margin-top:24px;">
    <a href="${escapeHtml(link)}" style="display:inline-block;background:#0b5fff;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;">Open Certifications</a>
  </p>
  <p style="font-size:12px;color:#666;margin-top:32px;">Do not reply to this email. Sensitive document contents are never included in notifications.</p>
</body></html>`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = { buildDocumentExpiryEmail };
