// Application-wide configuration constants

module.exports = {
  REFERENCE_TOKEN_EXPIRY_DAYS: 14, // Number of days before a reference token expires
  SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@company.com',
  FRONTEND_URL: process.env.FRONTEND_URL || 'https://newsupport-saas.netlify.app/', // Vite default port
}; 