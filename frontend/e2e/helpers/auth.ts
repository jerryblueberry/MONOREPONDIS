import { expect, type Page } from '@playwright/test';
import { account, type E2ERole } from '../fixtures/accounts';

async function fillLoginForm(page: Page, email: string, password: string) {
  const form = page.getByRole('form', { name: /login form/i });
  await expect(form).toBeVisible({ timeout: 15_000 });

  const emailInput = form.locator('input[type="email"], input[name="email"]').first();
  const passwordInput = form.locator('input[type="password"], input[name="password"]').first();

  await emailInput.fill(email);
  await passwordInput.fill(password);
  // Wait for auth API so cold-start / first login is less flaky than URL-only waits
  const [loginResponse] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/auth/login') && r.request().method() === 'POST',
      { timeout: 45_000 },
    ),
    form.getByRole('button', { name: /^sign in$/i }).click(),
  ]);
  if (!loginResponse.ok()) {
    throw new Error(`Login HTTP ${loginResponse.status()} for ${email}`);
  }
}

/** Sign in as a fixture role and land on that role’s home route. */
export async function loginAs(page: Page, role: E2ERole) {
  const acct = account(role);
  await page.goto(acct.loginPath);
  await fillLoginForm(page, acct.email, acct.password);

  if (role === 'admin') {
    await page.waitForURL(/admin-dashboard|admin\//, { timeout: 45_000 });
  } else if (role === 'client') {
    // Do not treat /client/login or /client/register as success
    await page.waitForURL(
      (url) => {
        const p = url.pathname;
        if (p.includes('/login') || p.includes('/register')) return false;
        return (
          p.includes('client-dashboard') ||
          p.includes('/client/profile') ||
          p.includes('/client/onboarding') ||
          p.includes('/client/')
        );
      },
      { timeout: 30_000 },
    );
  } else {
    await page.waitForURL(/overview|dashboard|my-profile|onboarding|available-jobs/, {
      timeout: 30_000,
    });
  }
}

export async function loginClient(page: Page, email?: string, password?: string) {
  const acct = account('client');
  await page.goto(acct.loginPath);
  await fillLoginForm(page, email || acct.email, password || acct.password);
  await page.waitForURL(
    (url) => {
      const p = url.pathname;
      if (p.includes('/login') || p.includes('/register')) return false;
      return (
        p.includes('client-dashboard') ||
        p.includes('/client/profile') ||
        p.includes('/client/onboarding') ||
        p.includes('/client/')
      );
    },
    { timeout: 30_000 },
  );
}

export async function loginPortal(
  page: Page,
  email?: string,
  password?: string,
  portal: 'worker' | 'admin' = 'worker',
) {
  const acct = account(portal);
  await page.goto(acct.loginPath);
  await fillLoginForm(page, email || acct.email, password || acct.password);
  if (portal === 'admin') {
    await page.waitForURL(/admin-dashboard|admin\//, { timeout: 30_000 });
  } else {
    await page.waitForURL(/overview|dashboard|my-profile|onboarding|available-jobs/, {
      timeout: 30_000,
    });
  }
}

export async function assertNot404(page: Page) {
  const body = await page.locator('body').innerText();
  const looksLike404 =
    /page not found|404 not found|we can.?t find that page/i.test(body) &&
    !/dashboard|overview|timesheet|care plan|billing/i.test(body);
  if (looksLike404) {
    throw new Error(`Landed on a not-found page: ${page.url()}`);
  }
}
