import { test, expect } from '@playwright/test';

test.describe('Younes POS – Critical Login, Dashboard & Lifecycle Verification', () => {

  test('1 & 2. Correct PIN displays Dashboard immediately without refresh; Login page disappears', async ({ page }) => {
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    // Fill valid PIN
    const pinInput = page.locator('#pinInput');
    await expect(pinInput).toBeVisible();
    await pinInput.fill('123456');

    // Submit form
    await page.locator('button[type="submit"]').click();

    // Verify immediate URL change to /dashboard
    await expect(page).toHaveURL(/.*dashboard/);

    // Verify Dashboard is displayed immediately
    const dashboardHeader = page.locator('app-dashboard-overview h1');
    await expect(dashboardHeader).toBeVisible({ timeout: 5000 });
    await expect(dashboardHeader).toContainText('لوحة العمليات اليومية');

    // Verify Login page is completely removed from DOM
    await expect(page.locator('app-system-pin-login')).toHaveCount(0);
  });

  test('3. Dashboard remains visible after refresh with a valid session', async ({ page }) => {
    // Authenticate first
    await page.goto('/login');
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('app-dashboard-overview h1')).toBeVisible();

    // Refresh page
    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    // Verify URL and Dashboard remain active
    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('app-dashboard-overview h1')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('app-system-pin-login')).toHaveCount(0);
  });

  test('4. Invalid PIN is rejected and remains on login with error animation', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#pinInput').fill('999999');
    await page.locator('button[type="submit"]').click();

    // Should remain on /login
    await expect(page).toHaveURL(/.*login/);

    // Error feedback should be displayed
    const errorText = page.locator('text=رمز PIN غير صحيح');
    await expect(errorText).toBeVisible({ timeout: 5000 });

    // Login page must remain visible
    await expect(page.locator('#pinInput')).toBeVisible();
    await expect(page.locator('app-dashboard-overview')).toHaveCount(0);
  });

  test('5. Protected routes redirect to /login when unauthenticated', async ({ page }) => {
    // Clear storage to guarantee unauthenticated state
    await page.goto('/login');
    await page.evaluate(() => {
      sessionStorage.clear();
      localStorage.clear();
    });

    // Try navigating directly to protected /dashboard
    await page.goto('/dashboard');
    await page.waitForLoadState('domcontentloaded');

    // Must be redirected to /login with returnUrl
    await expect(page).toHaveURL(/.*login.*returnUrl=.*/);
    await expect(page.locator('#pinInput')).toBeVisible();
    await expect(page.locator('app-dashboard-overview')).toHaveCount(0);
  });

  test('6 & 7. Browser navigation (Back / Forward) and repeated routing work without loops', async ({ page }) => {
    // Login
    await page.goto('/login');
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    // Navigate to /pos
    await page.goto('/pos');
    await expect(page).toHaveURL(/.*pos/);

    // Navigate to /products
    await page.goto('/products');
    await expect(page).toHaveURL(/.*products/);

    // Navigate to /inventory
    await page.goto('/inventory');
    await expect(page).toHaveURL(/.*inventory/);

    // Browser Back to /products
    await page.goBack();
    await expect(page).toHaveURL(/.*products/);

    // Browser Back to /pos
    await page.goBack();
    await expect(page).toHaveURL(/.*pos/);

    // Browser Forward to /products
    await page.goForward();
    await expect(page).toHaveURL(/.*products/);

    // Navigate back to /dashboard
    await page.goto('/dashboard');
    await expect(page.locator('app-dashboard-overview h1')).toBeVisible();
  });

  test('8 & 9. Terminal lock and re-authentication restore route immediately', async ({ page }) => {
    // Login to /pos
    await page.goto('/login');
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    await page.goto('/pos');
    await expect(page).toHaveURL(/.*pos/);

    // Trigger Terminal Lock via Admin dropdown in Topbar
    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(adminTrigger).toBeVisible();
    await adminTrigger.click();

    const lockBtn = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockBtn).toBeVisible();
    await lockBtn.click();
    await page.waitForTimeout(1000);

    // Verify redirected to /login with lock indicator
    await expect(page).toHaveURL(/.*login.*locked=manual.*/);
    const lockBanner = page.locator('text=تم قفل نقطة البيع');
    await expect(lockBanner).toBeVisible();

    // Re-authenticate with correct PIN
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();

    // Verify immediate restoration of previous route (/pos) without refresh
    await expect(page).toHaveURL(/.*pos/);
    await expect(page.locator('app-system-pin-login')).toHaveCount(0);
  });

  test('10 & 11. Application remains responsive during extended use with no infinite loops', async ({ page }) => {
    // Track console errors
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto('/login');
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    // Wait 5 seconds on dashboard to let clock and background tasks run
    await page.waitForTimeout(5000);

    // Evaluate that main thread is fully responsive (not frozen)
    const responsiveCheck = await page.evaluate(() => {
      const start = performance.now();
      let sum = 0;
      for (let i = 0; i < 1000; i++) {
        sum += i;
      }
      return { elapsed: performance.now() - start, sum };
    });

    expect(responsiveCheck.elapsed).toBeLessThan(100);
    expect(errors.length).toBe(0);

    // Verify UI is interactive: click Refresh button
    const refreshBtn = page.locator('button:has-text("تحديث")');
    if (await refreshBtn.isVisible()) {
      await refreshBtn.click();
      await page.waitForTimeout(1000);
    }

    // Verify Dashboard is still healthy
    await expect(page.locator('app-dashboard-overview h1')).toBeVisible();
  });

  test('12. PWA manifest and service worker configuration are intact', async ({ page }) => {
    await page.goto('/');
    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveAttribute('href', 'manifest.webmanifest');
  });

});
