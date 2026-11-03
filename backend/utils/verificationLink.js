const portalHashForRole = (role) => (role === 'client' ? 'client' : 'worker');

const verificationLink = (token, role) => (
  `${process.env.FRONTEND_URL}/verify-email/${token}#${portalHashForRole(role)}`
);

module.exports = { verificationLink, portalHashForRole };
