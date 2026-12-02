/**
 * Canonical local E2E accounts for sidebar smoke (and future role tests).
 * Override any value with E2E_* env vars or frontend/.env.e2e (gitignored).
 *
 * The shared fixture password is never committed: set E2E_PASSWORD
 * (see frontend/.env.e2e.example).
 */
export type E2ERole = 'admin' | 'client' | 'worker';

export type E2EAccount = {
  role: E2ERole;
  email: string;
  password: string;
  loginPath: string;
  homePath: string;
};

const SHARED_PASSWORD = process.env.E2E_PASSWORD || process.env.E2E_ADMIN_PASSWORD;

if (!SHARED_PASSWORD) {
  throw new Error(
    'E2E_PASSWORD is not set. Add it to frontend/.env.e2e (see .env.e2e.example) or export it.',
  );
}

export const E2E_ACCOUNTS: Record<E2ERole, E2EAccount> = {
  admin: {
    role: 'admin',
    email: process.env.E2E_ADMIN_EMAIL || 'sajan2121089@iimscollege.edu.np',
    password: process.env.E2E_ADMIN_PASSWORD || SHARED_PASSWORD,
    // Admin signs in via the worker portal; role redirects to admin home.
    loginPath: '/login',
    homePath: '/admin-dashboard',
  },
  client: {
    role: 'client',
    email: process.env.E2E_CLIENT_EMAIL || 'calunnougreze-9010@yopmail.com',
    password: process.env.E2E_CLIENT_PASSWORD || SHARED_PASSWORD,
    loginPath: '/client/login',
    homePath: '/client-dashboard',
  },
  worker: {
    role: 'worker',
    email: process.env.E2E_WORKER_EMAIL || 'frodorabaque-6588@yopmail.com',
    password: process.env.E2E_WORKER_PASSWORD || SHARED_PASSWORD,
    loginPath: '/login',
    homePath: '/overview',
  },
};

export function account(role: E2ERole): E2EAccount {
  return E2E_ACCOUNTS[role];
}
