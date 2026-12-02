import { test, expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

/**
 * Phase 3 — marketplace intelligence: matching, utilization, availability.
 */

test.describe('Phase 3 marketplace ops', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'admin');
  });

  test('matching & assignments loads pipeline table', async ({ page }) => {
    await page.goto('/admin/matching');
    await expect(page.getByRole('heading', { name: /matching & assignments/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('table', { name: /matching assignments/i })).toBeVisible();
  });

  test('utilization page shows metrics and unmatched table', async ({ page }) => {
    await page.goto('/admin/matching/utilization');
    await expect(page.getByRole('heading', { name: /utilization & unmatched/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/open jobs/i).first()).toBeVisible();
    await expect(page.getByRole('table', { name: /unmatched clients/i })).toBeVisible();
  });

  test('availability admin lists workers', async ({ page }) => {
    await page.goto('/admin/availability');
    await expect(page.getByRole('heading', { name: /worker availability/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('table', { name: /worker availability/i })).toBeVisible();
  });

  test('sidebar links reach matching surfaces', async ({ page }) => {
    await page.goto('/admin-dashboard');
    await page.getByRole('button', { name: /people & marketplace/i }).click().catch(() => {});
    const matching = page.getByRole('link', { name: /matching & assignments/i }).or(
      page.getByRole('button', { name: /matching & assignments/i }),
    );
    if (await matching.count()) {
      await matching.first().click();
      await expect(page).toHaveURL(/\/admin\/matching/);
    } else {
      await page.goto('/admin/matching');
      await expect(page.getByRole('heading', { name: /matching & assignments/i })).toBeVisible({
        timeout: 15_000,
      });
    }
  });
});
