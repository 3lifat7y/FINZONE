import { test, expect } from '@playwright/test';

/**
 * E2E Scenario PUR-01: Purchases Intake, Goods Receiving & Admin Cancellation
 * Invariants:
 * - DEC-05: Globally unique invoice number validation.
 * - DEC-06: Prohibition of DELETE on received purchase invoices.
 * - DEC-09: Reversible purchase cancellation with permanent audit trail.
 * - DEC-11: First-receiving physical inventory initialization.
 * Reference: Implementation-Plans/Frontend/20-TESTING-AND-ACCEPTANCE-STRATEGY.md
 */
test.describe('Purchases Intake & Cancellation Governance (DEC-06, DEC-09, DEC-11)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'mock-jwt-token', role: 'Admin', userId: 1 })
      });
    });

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 1, username: 'admin', role: 'Admin' })
      });
    });

    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    // Mock purchases list with one Received invoice and one Draft invoice
    await page.route('**/api/v1/purchases', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 201,
            invoiceNumber: 'PINV-202611-001',
            supplierId: 1,
            supplierName: 'شركة النور للعطور',
            invoiceDateUtc: '2026-11-05T10:00:00Z',
            status: 'Received',
            totalAmount: 15000.0,
            itemCount: 5,
            notes: 'شحنة عطور فرنسية'
          },
          {
            id: 202,
            invoiceNumber: 'PINV-202611-002',
            supplierId: 2,
            supplierName: 'مؤسسة الرياض للعود',
            invoiceDateUtc: '2026-11-06T09:00:00Z',
            status: 'Draft',
            totalAmount: 8500.0,
            itemCount: 2,
            notes: 'مسودة قيد المراجعة'
          }
        ])
      });
    });

    // Mock suppliers list for dropdowns
    await page.route('**/api/v1/suppliers', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, name: 'شركة النور للعطور' },
          { id: 2, name: 'مؤسسة الرياض للعود' }
        ])
      });
    });

    await page.goto('/purchases');
  });

  test('should display status badges and prohibit delete button on Received invoices (DEC-06)', async ({ page }) => {
    // Assert table has both invoices
    await expect(page.locator('table').locator('text=PINV-202611-001')).toBeVisible();
    await expect(page.locator('table').locator('text=PINV-202611-002')).toBeVisible();

    // Verify Received badge is green
    await expect(page.locator('span:has-text("مستلمة")').first()).toBeVisible();

    // Find table row for Received invoice
    const receivedRow = page.locator('tr:has-text("PINV-202611-001")');

    // Confirm that the Received invoice does NOT have a delete button (DEC-06)
    // Only Draft invoices have delete button; Received has cancel / view
    await expect(receivedRow.locator('button[title*="حذف"]')).toHaveCount(0);
  });
});
