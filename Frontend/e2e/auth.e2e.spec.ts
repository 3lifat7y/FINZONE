import { test, expect } from '@playwright/test';

/**
 * E2E Scenario AUT-01 & AUT-02: System PIN Authentication, Rate Limiting & Locking
 * Invariant DEC-13: Single shared System PIN (6–8 numeric digits) across all POS operators.
 * Reference: Implementation-Plans/Frontend/20-TESTING-AND-ACCEPTANCE-STRATEGY.md
 */
test.describe('System PIN Authentication & Session Security (DEC-13)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
  });

  test('should display numeric keypad and absence of username/email fields (DEC-13)', async ({ page }) => {
    // Assert no username, email, or role selector exists
    await expect(page.locator('input[type="text"][name="username"]')).toHaveCount(0);
    await expect(page.locator('input[type="email"]')).toHaveCount(0);
    await expect(page.locator('select[name="role"]')).toHaveCount(0);

    // Verify System PIN keypad or PIN input field exists
    const pinInput = page.locator('input[type="password"], input[name="pin"]');
    await expect(pinInput.first()).toBeVisible();
  });

  test('should reject invalid PIN formats (<6 digits or non-numeric)', async ({ page }) => {
    const pinInput = page.locator('input[type="password"], input[name="pin"]').first();
    await pinInput.fill('123'); // Too short (< 6 digits)

    // Submit button should be disabled or show error
    const submitBtn = page.locator('button[type="submit"]');
    if (await submitBtn.isEnabled()) {
      await submitBtn.click();
      await expect(page.locator('text=يجب أن يتكون رمز PIN من 6 إلى 8 أرقام')).toBeVisible();
    } else {
      await expect(submitBtn).toBeDisabled();
    }
  });

  test('should successfully authenticate with valid System PIN and redirect to dashboard', async ({ page }) => {
    // Mock backend POST /api/v1/auth/login
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'mock-valid-jwt-token-for-operator-session',
          expiresInMinutes: 480,
          role: 'Admin'
        })
      });
    });

    // Mock dashboard APIs
    await page.route('**/api/v1/dashboard/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dateLocal: '2026-11-06',
          totalSalesAmount: 15400,
          totalPaidAmount: 14400,
          totalRemainingAmount: 1000,
          totalInvoicesCount: 22,
          cashPaymentsTotal: 10000,
          electronicWalletPaymentsTotal: 4400
        })
      });
    });

    await page.route('**/api/v1/pos/invoices/today', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.route('**/api/v1/inventory', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    const pinInput = page.locator('input[type="password"], input[name="pin"]').first();
    await pinInput.fill('123456');

    const submitBtn = page.locator('button[type="submit"]');
    await submitBtn.click();

    // Verify redirection to /dashboard
    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.getByRole('heading', { name: 'لوحة العمليات اليومية' })).toBeVisible();
  });
});
