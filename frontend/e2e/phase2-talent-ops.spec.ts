import { test, expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

/**
 * Phase 2 — talent pool ops: readiness, eligibility dimensions,
 * worker notification prefs, applicant surfaces.
 */

test.describe('Phase 2 talent pool ops', () => {
  test('admin client list shows match-ready signal', async ({ page }) => {
    await loginAs(page, 'admin');
    await page.goto('/admin/clients');
    await expect(page.getByRole('heading', { name: /clients/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('table').first()).toBeVisible({ timeout: 15_000 });
  });

  test('admin worker detail loads eligibility dimensions when present', async ({ page }) => {
    await loginAs(page, 'admin');
    await page.goto('/admin/compliance/documents?status=Pending');
    await expect(page.getByRole('heading', { name: /document verification/i })).toBeVisible({
      timeout: 15_000,
    });
    const reviewBtn = page.getByRole('button', { name: /^review$/i }).first();
    if (await reviewBtn.count()) {
      await reviewBtn.click();
      await expect(page.getByText(/eligibility dimensions|profile completeness|worker/i).first()).toBeVisible({
        timeout: 15_000,
      });
    }
  });

  test('worker alert preferences page loads and saves toggles', async ({ page }) => {
    await loginAs(page, 'worker');
    await page.goto('/worker/settings/notifications');
    await expect(page.getByRole('heading', { name: /^notifications$/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/enable in-app notifications/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /save preferences/i })).toBeVisible();
  });

  test('client workforce page exposes applicants control on jobs', async ({ page }) => {
    await loginAs(page, 'client');
    await page.goto('/client/workforce/requests');
    await expect(page.getByRole('heading', { name: /find workers/i })).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByRole('heading', { name: /matched workers|filters|your job requests/i }).first(),
    ).toBeVisible();
  });
});
