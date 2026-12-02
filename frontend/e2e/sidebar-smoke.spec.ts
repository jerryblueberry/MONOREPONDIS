import { test, expect } from '@playwright/test';
import { account } from './fixtures/accounts';
import { assertNot404, loginAs } from './helpers/auth';

/**
 * Role sidebar smoke — walks key hrefs from role-subnav-e2e-matrix.md.
 * Accounts: frontend/e2e/fixtures/accounts.ts (see docs/agent-notes/e2e-test-accounts.md).
 */

const clientLinks = [
  '/client-dashboard',
  '/client/profile',
  '/client/profile/care-plan',
  '/client/workforce/requests',
  '/client/workforce/messages',
  '/client/workforce/sessions',
  '/client/documents',
  '/client/billing/preferences',
  '/client/billing/invoices',
  '/client/analytics/engagement',
  '/client/settings/general',
];

const workerLinks = [
  '/overview',
  '/my-profile',
  '/available-jobs',
  '/worker/timesheets',
  '/worker/messages',
  '/notifications',
];

const adminLinks = [
  '/admin-dashboard',
  '/admin/queues',
  '/admin/compliance/workers',
  '/admin/compliance/documents',
  '/admin/users',
  '/time-sheets',
  '/admin/care-record-compliance',
  '/admin/care-record-policy',
  '/admin/care-record-logs',
];

async function smokeLinks(page: import('@playwright/test').Page, paths: string[]) {
  for (const path of paths) {
    await page.goto(path);
    await expect(page).not.toHaveURL(/PageNotFound/i);
    await assertNot404(page);
    await expect(page.locator('h1, [class*="display"], main').first()).toBeVisible({
      timeout: 15_000,
    });
  }
}

test.describe('Client sidebar smoke', () => {
  test(`routes load for ${account('client').email}`, async ({ page }) => {
    await loginAs(page, 'client');
    await smokeLinks(page, clientLinks);
  });
});

test.describe('Worker sidebar smoke', () => {
  test(`routes load for ${account('worker').email}`, async ({ page }) => {
    await loginAs(page, 'worker');
    await smokeLinks(page, workerLinks);
  });
});

test.describe('Admin sidebar smoke', () => {
  test(`routes load for ${account('admin').email}`, async ({ page }) => {
    await loginAs(page, 'admin');
    await smokeLinks(page, adminLinks);
  });
});
