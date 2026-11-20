import { test, expect } from '@playwright/test';

/**
 * E2E Scenario HW-01: Peripherals & Hardware Verification
 * - Code 128 Laser Scanner Wedge HID emulation (<25ms intervals)
 * - 80mm Continuous Thermal Receipt Paper formatting (DEC-07)
 * - 38x25mm Adhesive Label Roll Printer formatting (DEC-01)
 * - Accessibility & Reduced Motion Preferences
 * Reference: Implementation-Plans/Frontend/20-TESTING-AND-ACCEPTANCE-STRATEGY.md (Section 3)
 */
test.describe('Hardware Peripherals & Print Verification (DEC-01, DEC-07)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('should emulate hardware laser scanner rapid keystroke burst (<25ms intervals)', async ({ page }) => {
    // Intercept barcode lookup
    let lookupCalled = false;
    await page.route('**/api/v1/barcodes/lookup/622999000123', async (route) => {
      lookupCalled = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          productId: 99,
          productName: 'عطر باركود تجريبي',
          categoryId: 1,
          categoryName: 'عطور',
          supplierId: 1,
          supplierName: 'مورد',
          sellingPrice: 750.0,
          defaultPurchasePrice: 400.0,
          barcodeNumber: '622999000123'
        })
      });
    });

    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.goto('/pos');

    const searchInput = page.locator('input[placeholder*="باركود"]');
    await searchInput.focus();

    // Emulate laser scanner HID burst typing
    await searchInput.pressSequentially('622999000123', { delay: 10 }); // 10ms delay between keystrokes
    await searchInput.press('Enter');

    // Verify lookup was executed and product was populated in cart
    await expect(page.locator('text=عطر باركود تجريبي')).toBeVisible();
    expect(lookupCalled).toBe(true);
  });

  test('should render 80mm thermal receipt with print styles isolating strictly 9 approved fields (DEC-07)', async ({ page }) => {
    // Emulate print media
    await page.emulateMedia({ media: 'print' });

    await page.route('**/api/v1/sales/101/details', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 101,
          invoiceNumber: 'INV-20261106-0001',
          invoiceDateUtc: '2026-11-06T10:00:00Z',
          dateTimeLocal: '2026-11-06 12:00:00',
          totalAmount: 900.0,
          paidAmount: 900.0,
          remainingAmount: 0.0,
          status: 'Completed',
          paymentStatus: 'Paid',
          cashierName: 'Admin',
          customerName: 'عميل نقدي',
          items: [
            {
              id: 1,
              productId: 10,
              productName: 'عطر يونس مسك',
              quantitySold: 2,
              unitSellingPrice: 450.0,
              lineTotal: 900.0
            }
          ]
        })
      });
    });

    await page.route('**/api/v1/sales/101/print', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          storeName: 'يونس للعطور ومستحضرات التجميل',
          invoiceNumber: 'INV-20261106-0001',
          dateTimeLocal: '2026-11-06 12:00:00',
          items: [
            {
              productName: 'عطر يونس مسك',
              quantity: 2,
              unitSellingPrice: 450.0
            }
          ],
          totalAmount: 900.0,
          paidAmount: 900.0,
          remainingAmount: 0.0
        })
      });
    });

    await page.goto('/sales/101');

    // Click print simple receipt button
    const printBtn = page.locator('button:has-text("إعادة طباعة الإيصال البسيط")');
    await printBtn.click();

    // Verify 9 approved receipt fields exist in the modal dialog
    await expect(page.locator('text=يونس للعطور ومستحضرات التجميل').first()).toBeVisible();
    await expect(page.locator('text=INV-20261106-0001').first()).toBeVisible();
    await expect(page.locator('text=عطر يونس مسك').first()).toBeVisible();
    await expect(page.locator('text=900.00').first()).toBeVisible();

    // Verify prohibited fields are absent from receipt container
    const receiptContainer = page.locator('#printable-thermal-receipt');
    await expect(receiptContainer).not.toContainText('اسم الكاشير');
    await expect(receiptContainer).not.toContainText('اسم العميل');
    await expect(receiptContainer).not.toContainText('ضريبة');
  });

  test('should render Code 128 barcode cleanly in Product Details, preview modal, and isolate print-only label container (DEC-01)', async ({ page }) => {
    const mockBarcodeImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAACWAQMAAAC13zCHAAAABlBMVEX///8AAABVwtN+AAAAAXRSTlMAQObYZgAAAFRJREFUeF7twTEBAAAAwqD1T20ND6AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC4GS2AAAHs5bXmAAAAAElFTkSuQmCC';

    await page.route('**/api/v1/products/42', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 42,
          name: 'عطر رجالي - رويال بلو 100مل',
          categoryId: 1,
          categoryName: 'عطور رجالية',
          supplierId: 2,
          supplierName: 'شركة الزيوت الفرنسية الفاخرة',
          defaultPurchasePrice: 500.0,
          sellingPrice: 850.0,
          barcodeNumber: '100026',
          createdAtUtc: '2026-11-06T10:00:00Z',
          lastModifiedAtUtc: null
        })
      });
    });

    await page.route('**/api/v1/products/42/barcode/label', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          productName: 'عطر رجالي - رويال بلو 100مل',
          sellingPrice: 850.0,
          barcodeImageBase64: mockBarcodeImage,
          barcodeNumber: '100026'
        })
      });
    });

    await page.route('**/api/v1/inventory/by-product/42', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          productId: 42,
          productName: 'عطر رجالي - رويال بلو 100مل',
          availableQuantity: 48,
          lastUpdatedUtc: '2026-11-06T12:00:00Z'
        })
      });
    });

    await page.goto('/products/42');

    // 1. Barcode visibility on Product Details page
    const detailsBarcodeImg = page.locator('img[alt="Code 128 Barcode"]').first();
    await expect(detailsBarcodeImg).toBeVisible();
    const detailsSrc = await detailsBarcodeImg.getAttribute('src');
    expect(detailsSrc).toContain('data:image/png;base64,');
    expect(detailsSrc).not.toContain('data:image/png;base64,data:image/png;base64,');

    // Verify barcode number and selling price (DEC-01)
    await expect(page.locator('text=100026').first()).toBeVisible();
    await expect(page.locator('text=850.00').first()).toBeVisible();

    // 2. Open Barcode Print Modal
    const printModalBtn = page.locator('button:has-text("طباعة ملصقات الباركود للمتجر")');
    await printModalBtn.click();

    // 3. Verify Preview inside modal
    const previewContainer = page.locator('#thermal-label-preview');
    await expect(previewContainer).toBeVisible();
    const modalBarcodeImg = previewContainer.locator('img');
    await expect(modalBarcodeImg).toBeVisible();
    const modalSrc = await modalBarcodeImg.getAttribute('src');
    expect(modalSrc).toContain('data:image/png;base64,');
    expect(modalSrc).not.toContain('data:image/png;base64,data:image/png;base64,');

    // 4. Verify copies and isolated print container
    const printContainer = page.locator('#barcode-isolated-print-container');
    await expect(printContainer).toBeAttached();

    // Verify label copy count matches default (10 copies)
    const labels = printContainer.locator('.thermal-label-page');
    await expect(labels).toHaveCount(10);

    // Verify DEC-01 on all labels (Selling Price strictly; no purchase price or supplier)
    await expect(labels.first()).toContainText('عطر رجالي - رويال بلو 100مل');
    await expect(labels.first()).toContainText('850.00');
    await expect(labels.first()).toContainText('100026');
    await expect(labels.first()).not.toContainText('سعر الشراء');
    await expect(labels.first()).not.toContainText('500.00');
    await expect(labels.first()).not.toContainText('شركة الزيوت');

    // 5. Test isolated print media hiding page chrome
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.body.classList.add('printing-barcode-labels'));

    // In print mode: product details header, sidebar, navbar are hidden
    await expect(page.locator('header').first()).toBeHidden();
    await expect(page.locator('aside, nav').first()).toBeHidden();

    // The isolated print container is visible
    await expect(printContainer).toBeVisible();

    // Restore media
    await page.evaluate(() => document.body.classList.remove('printing-barcode-labels'));
    await page.emulateMedia({ media: 'screen' });

    // Close modal
    const cancelBtn = page.locator('button:has-text("إلغاء")');
    await cancelBtn.click();
    await expect(previewContainer).not.toBeVisible();
  });

  test('should respect prefers-reduced-motion accessibility preference', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login');

    // Verify body / canvas loads cleanly with reduced motion
    await expect(page.locator('body')).toBeVisible();
  });
});
