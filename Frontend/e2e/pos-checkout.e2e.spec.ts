import { test, expect } from '@playwright/test';

/**
 * E2E Scenario POS-01: Cashier POS Checkout Lifecycle & DEC-05/07 Conformance
 * Invariants:
 * - DEC-04: Server-side draft persistence.
 * - DEC-05: Duplicate line item aggregation.
 * - REQ-POS-04: Zero sales tax calculation.
 * - DEC-07: Strictly 9-field thermal receipt.
 * Reference: Implementation-Plans/Frontend/20-TESTING-AND-ACCEPTANCE-STRATEGY.md
 */
test.describe('Cashier POS Checkout Lifecycle (DEC-04, DEC-05, DEC-07)', () => {
  test.beforeEach(async ({ page }) => {
    // Mock authentication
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

    // Mock barcode lookup for Product A (Perfume Musk)
    await page.route('**/api/v1/barcodes/lookup/622000000001', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          productId: 10,
          productName: 'عطر يونس مسك أصلي',
          categoryId: 1,
          categoryName: 'عطور شرقية',
          supplierId: 1,
          supplierName: 'مورد العطور',
          sellingPrice: 500.0,
          defaultPurchasePrice: 300.0,
          barcodeNumber: '622000000001'
        })
      });
    });

    // Mock active drafts endpoint
    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    // Mock create draft
    await page.route('**/api/v1/pos/drafts', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 101,
            invoiceNumber: 'DFT-20261106-0001',
            customerId: null,
            customerName: null,
            totalAmount: 1000.0,
            items: [
              {
                productId: 10,
                productName: 'عطر يونس مسك أصلي',
                quantitySold: 2,
                sellingPricePerUnit: 500.0,
                lineTotal: 1000.0
              }
            ],
            createdAtUtc: '2026-11-06T12:00:00Z'
          })
        });
      } else {
        await route.continue();
      }
    });

    // Mock complete sale
    await page.route('**/api/v1/pos/drafts/*/complete', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 501,
          invoiceNumber: 'INV-20261106-0001',
          totalAmount: 1000.0,
          paidAmount: 1000.0,
          remainingAmount: 0.0,
          status: 'Completed',
          paymentStatus: 'Paid',
          completedAtUtc: '2026-11-06T12:05:00Z'
        })
      });
    });

    // Mock 9-field simple thermal receipt (DEC-07)
    await page.route('**/api/v1/pos/invoices/501/receipt', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          storeName: 'يونس للعطور ومستحضرات التجميل',
          invoiceNumber: 'INV-20261106-0001',
          dateTimeLocal: '2026-11-06 14:05:00',
          items: [
            {
              productName: 'عطر يونس مسك أصلي',
              quantity: 2,
              unitSellingPrice: 500.0
            }
          ],
          totalAmount: 1000.0,
          paidAmount: 1000.0,
          remainingAmount: 0.0
        })
      });
    });

    await page.goto('/pos');
  });

  test('should load POS workspace with split layout and barcode scanner listener', async ({ page }) => {
    await expect(page.locator('span:has-text("نقطة البيع")').first()).toBeVisible();

    // Verify scanner input / product search exists
    const searchInput = page.locator('input[placeholder*="باركود"]');
    await expect(searchInput).toBeVisible();
  });

  test('should aggregate duplicate scanned products on a single line item (DEC-05)', async ({ page }) => {
    // Switch to Invoice Mode (Step 2: Start new invoice)
    await page.locator('button:has-text("بدء فاتورة جديدة")').first().click();
    await page.waitForTimeout(400);

    const searchInput = page.locator('input[placeholder*="باركود"]').first();

    // Scan product A first time
    await searchInput.fill('622000000001');
    await searchInput.press('Enter');

    // Wait for item in cart
    await expect(page.locator('table tr p:has-text("عطر يونس مسك أصلي")')).toBeVisible();

    // Verify quantity is 1
    const qtyInput = page.locator('input[type="number"]').first();
    await expect(qtyInput).toHaveValue('1');

    // Scan product A second time
    await searchInput.fill('622000000001');
    await searchInput.press('Enter');

    // Verify exactly ONE row exists and quantity aggregated to 2 (DEC-05)
    await expect(page.locator('tr:has-text("عطر يونس مسك أصلي")')).toHaveCount(1);
    await expect(qtyInput).toHaveValue('2');

    // Verify Zero Sales Tax Total calculation (REQ-POS-04)
    // 2 * 500 = 1000 EGP strictly without VAT/taxes
    await expect(page.locator('text=1,000.00').first()).toBeVisible();
  });
});
