import { test, expect } from '@playwright/test';

/**
 * E2E Scenario CUS-01: Customers Registry & Independent Balances (DEC-08)
 * Invariant DEC-08: Customer balance is strictly decoupled from sales invoices and subsequent payments.
 * Balances change ONLY through explicit manual adjustments with permanent audit reasons.
 * Reference: Implementation-Plans/Frontend/20-TESTING-AND-ACCEPTANCE-STRATEGY.md
 */
test.describe('Customers Registry & Decoupled Balances (DEC-08)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    // Mock customers directory
    await page.route('**/api/v1/customers', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            name: 'محمود عبد الرازق',
            phoneNumber: '01012345678',
            outstandingBalance: 1250.0,
            notes: 'عميل دائم',
            createdAtUtc: '2026-11-01T10:00:00Z',
            lastUpdatedUtc: '2026-11-05T12:00:00Z'
          }
        ])
      });
    });

    // Mock customer details
    await page.route('**/api/v1/customers/1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 1,
          name: 'محمود عبد الرازق',
          phoneNumber: '01012345678',
          outstandingBalance: 1250.0,
          notes: 'عميل دائم',
          createdAtUtc: '2026-11-01T10:00:00Z',
          lastUpdatedUtc: '2026-11-05T12:00:00Z'
        })
      });
    });

    // Mock balance history
    await page.route('**/api/v1/customers/1/balance-history', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            customerId: 1,
            adjustmentAmount: 1250.0,
            balanceBefore: 0.0,
            balanceAfter: 1250.0,
            reason: 'رصيد افتتاحي سابق مسجل يدويًا',
            adjustedByUserId: '1',
            adjustedAtUtc: '2026-11-05T12:00:00Z'
          }
        ])
      });
    });

    await page.goto('/customers');
  });

  test('should display client directory with independent balance badges and overview metrics', async ({ page }) => {
    await expect(page.locator('text=سجل العملاء والحسابات')).toBeVisible();
    await expect(page.locator('text=محمود عبد الرازق')).toBeVisible();

    // Verify independent balance badge
    await expect(page.locator('text=1,250.00 ج.م').first()).toBeVisible();
  });

  test('should open Customer Details and display DEC-08 invariant alert banner', async ({ page }) => {
    await page.goto('/customers/1');

    // Verify DEC-08 invariant notice is displayed prominently
    await expect(page.locator('text=قاعدة النظام المعتمدة (DEC-08)')).toBeVisible();

    // Verify audit history table displays the immutable manual adjustment record
    await expect(page.locator('text=رصيد افتتاحي سابق مسجل يدويًا')).toBeVisible();
  });
});
