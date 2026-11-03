export const portalFromHash = (hash = '') => {
  const value = String(hash || '').replace(/^#/, '').toLowerCase();
  if (value === 'client' || value === 'worker') return value;
  return null;
};

export const readPortal = (hash) => {
  const fromHash = portalFromHash(
    hash ?? (typeof window !== 'undefined' ? window.location.hash : '')
  );
  return fromHash || 'worker';
};

export const loginPathForPortal = (portal = readPortal()) => (
  portal === 'client' ? '/client/login#client' : '/login#worker'
);

export const instructionsPathForPortal = (portal = readPortal()) => (
  portal === 'client'
    ? '/verify-email-instructions#client'
    : '/verify-email-instructions#worker'
);

export const destinationAfterVerification = (user, portal = readPortal()) => {
  const role = user?.role;
  if (role === 'client') return '/client-dashboard';
  if (role === 'admin') return '/admin-dashboard';
  if (role === 'worker' || role === 'employer') {
    const step = user.onboardingStep;
    if (step && step !== 'complete' && step !== 'completed') return '/onboarding';
    return '/overview';
  }
  return loginPathForPortal(portal);
};
