import { expect, type Page } from '@playwright/test';
import { account, type E2ERole } from '../fixtures/accounts';

async function fillLoginForm(page: Page, email: string, password: string) {
  const form = page.getByRole('form', { name: /login form/i });
  await expect(form).toBeVisible({ timeout: 15_000 });

  const emailInput = form.locator('input[type="email"], input[name="email"]').first();
  const passwordInput = form.locator('input[type="password"], input[name="password"]').first();

  await emailInput.fill(email);
  await passwordInput.fill(password);
  await form.getByRole('button', { name: /^sign in$/i }).click();
}

/** Sign in as a fixture role and land on that role’s home route. */
export async function loginAs(page: Page, role: E2ERole) {
  const acct = account(role);
  await page.goto(acct.loginPath);
  await fillLoginForm(page, acct.email, acct.password);

  if (role === 'admin') {
    await page.waitForURL(/admin-dashboard|admin\//, { timeout: 30_000 });
  } else if (role === 'client') {
    await page.waitForURL(/client-dashboard|client\/profile|client\/onboarding|client\//, {
      timeout: 30_000,
    });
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
  await page.waitForURL(/client-dashboard|client\/profile|client\/onboarding|client\//, {
    timeout: 30_000,
  });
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
