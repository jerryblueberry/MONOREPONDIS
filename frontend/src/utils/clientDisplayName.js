/**
 * Consistent display name for client profiles across admin list/detail.
 * Organisation accounts use organizationName; individuals use the linked user name.
 */
export const getClientDisplayName = (client) => {
  if (!client) return 'Client';

  if (client.accountType === 'organization') {
    const org = String(client.organizationName || '').trim();
    return org || 'Organisation';
  }

  const user = client.user || {};
  const person = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  if (person) return person;

  const email = String(user.email || '').trim();
  if (email) return email;

  const orgFallback = String(client.organizationName || '').trim();
  return orgFallback || 'Individual client';
};
