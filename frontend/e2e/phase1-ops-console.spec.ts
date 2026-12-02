import { test, expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

/**
 * Phase 1 NDIS Ops Console — Worker Compliance Centre + Operational Queues.
 * Requires backend + frontend running; uses e2e/fixtures/accounts.ts.
 */

test.describe('Phase 1 ops console', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'admin');
  });

  test('operational queues load with queue cards and corrections table', async ({ page }) => {
    await page.goto('/admin/queues');
    await expect(page.getByRole('heading', { name: /operational queues/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: /document verification/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: /open correction requests/i })).toBeVisible();
    await expect(page.getByRole('table', { name: /correction requests/i })).toBeVisible();
  });

  test('worker compliance centre shows summary and links to document queue', async ({ page }) => {
    await page.goto('/admin/compliance/workers');
    await expect(page.getByRole('heading', { name: /worker compliance centre/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/total workers/i).first()).toBeVisible();
    await expect(page.getByText(/pending documents/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /open document queue/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^pending/i })).toBeVisible();
  });

  test('document verification queue filters by status', async ({ page }) => {
    await page.goto('/admin/compliance/documents?status=Pending');
    await expect(page.getByRole('heading', { name: /document verification/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('table', { name: /document verification queue/i })).toBeVisible();

    await page.getByRole('button', { name: /^expired$/i }).click();
    await expect(page).toHaveURL(/status=Expired/);
    await expect(page.getByRole('table', { name: /document verification queue/i })).toBeVisible();
  });

  test('compliance documents page opens from queues deep link', async ({ page }) => {
    await page.goto('/admin/queues');
    await expect(page.getByRole('heading', { name: /operational queues/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: /document verification/i }).first().click();
    await expect(page).toHaveURL(/\/admin\/compliance\/documents/);
    await expect(page.getByRole('heading', { name: /document verification/i })).toBeVisible({
      timeout: 15_000,
    });
  });
});
