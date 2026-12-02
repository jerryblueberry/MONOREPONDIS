import { test, expect } from '@playwright/test';
import { loginAs } from './helpers/auth';

/**
 * Phase 4 — governance: platform settings, requirements, incidents, consent, audit.
 */

test.describe('Phase 4 governance', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'admin');
  });

  test('platform settings page loads', async ({ page }) => {
    await page.goto('/admin/settings/platform');
    await expect(page.getByRole('heading', { name: /^platform$/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: /save platform settings/i })).toBeVisible();
  });

  test('compliance requirements page loads', async ({ page }) => {
    await page.goto('/admin/compliance/requirements');
    await expect(
      page.getByRole('heading', { name: /compliance requirements/i }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('table', { name: /compliance requirements/i })).toBeVisible();
  });

  test('incidents page shows non-statutory disclaimer', async ({ page }) => {
    await page.goto('/admin/incidents');
    await expect(page.getByRole('heading', { name: /^incidents$/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/not a statutory ndis reporter/i).first()).toBeVisible();
    await expect(page.getByRole('table', { name: /incidents/i })).toBeVisible();
  });

  test('consent versions and platform audit load', async ({ page }) => {
    await page.goto('/admin/settings/consent');
    await expect(page.getByRole('heading', { name: /consent versions/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.goto('/admin/platform-audit');
    await expect(page.getByRole('heading', { name: /platform audit/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('table', { name: /platform audit log/i })).toBeVisible();
  });
});
