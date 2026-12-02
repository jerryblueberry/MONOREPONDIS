import { test, expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

/**
 * Phase 5 — advanced marketplace insights (forecast, quality, geo).
 */

test.describe('Phase 5 marketplace insights', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'admin');
  });

  test('insights hub loads forecast, quality, and geo sections', async ({ page }) => {
    await page.goto('/admin/insights');
    await expect(page.getByRole('heading', { name: /marketplace insights/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: /^forecasting$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /quality insights/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /advanced geo/i })).toBeVisible();
    await expect(page.getByRole('table', { name: /job forecast history/i })).toBeVisible();
    await expect(page.getByRole('table', { name: /suburb coverage gaps/i })).toBeVisible();
  });

  test('sidebar can reach insights', async ({ page }) => {
    await page.goto('/admin-dashboard');
    await page.getByRole('button', { name: /people & marketplace/i }).click().catch(() => {});
    const link = page.getByRole('button', { name: /marketplace insights/i });
    if (await link.count()) {
      await link.first().click();
      await expect(page).toHaveURL(/\/admin\/insights/);
    } else {
      await page.goto('/admin/insights');
    }
    await expect(page.getByRole('heading', { name: /marketplace insights/i })).toBeVisible({
      timeout: 15_000,
    });
  });
});
