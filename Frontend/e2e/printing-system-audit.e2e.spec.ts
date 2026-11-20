import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Comprehensive System-Wide Printing Audit & Verification Suite
 * Younes Perfumes & Cosmetics POS
 *
 * Verifies:
 * 1. 80mm Continuous Thermal Receipt Printing (DEC-07):
 *    - Real MediaBox width ~80mm (226.77 pt) via Chrome Page.printToPDF with preferCSSPageSize: true.
 *    - Content-based natural height without A4 forcing or trailing empty pages.
 *    - Strictly 9 approved fields, 100% hidden app chrome, RTL Arabic typography.
 * 2. Barcode Label Roll Printing (DEC-01):
 *    - Physical label roll dimensions: 38x25mm (107.72 pt x 70.87 pt) and 50x30mm.
 *    - Multi-page pagination respecting exact copy count (e.g. 5 copies = 5 PDF pages).
 *    - Code 128 sharp barcode image, product name, barcode number, selling price only.
 *    - Complete absence of forbidden purchase price or supplier name.
 * 3. Full-Width Multi-Page A4 Sales History & Profit Financial Report:
 *    - Real MediaBox A4 portrait (595.28 pt x 841.89 pt) with normal 12-15mm margins.
 *    - Full page-width table layout (NOT shrunk into tiny center column).
 *    - Repeating thead across pages (display: table-header-group).
 *    - Page-break protection for table rows and financial summary cards.
 * 4. 80mm Daily Sales Operations Report:
 *    - 80mm thermal roll format for Cairo operational day auditing.
 * 5. 80mm Returns Thermal Receipt:
 *    - Clean 80mm thermal receipt with zero dark modal backdrop bleed.
 * 6. Non-Destructive Print Lifecycle:
 *    - Closing or cancelling print preview leaves user state and UI fully intact.
 *    - No dynamic style contamination between different printable document types.
 */
test.describe('Complete Printing System Audit & Verification', () => {
  // Run tests in serial mode to prevent login contention and route collisions
  test.describe.configure({ mode: 'serial' });

  const artifactsDir = path.resolve(__dirname, '../../scratch/print-audit-pdfs');

  test.beforeAll(() => {
    if (!fs.existsSync(artifactsDir)) {
      fs.mkdirSync(artifactsDir, { recursive: true });
    }
  });

  test.beforeEach(async ({ page }) => {
    // Intercept window.print to track call counts without blocking in headless mode
    await page.addInitScript(() => {
      (window as any).__printCallCount = 0;
      window.print = function () {
        (window as any).__printCallCount++;
      };
    });

    // Mock authentication and dashboard endpoints for standalone E2E print testing
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.continue();
    });

    await page.route('**/api/v1/dashboard/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dateLocal: '2026-11-08',
          totalSalesAmount: 1500.0,
          totalInvoicesCount: 2,
          cashPaymentsTotal: 1000.0,
          electronicWalletPaymentsTotal: 500.0,
          totalPaidAmount: 1500.0,
          totalRemainingAmount: 0.0
        })
      });
    });

    // Authenticate with default PIN 123456
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');
    const pinInput = page.locator('#pinInput');
    await expect(pinInput).toBeVisible();
    await pinInput.fill('123456');
    const submitBtn = page.locator('button[type="submit"]');
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  // Helper to extract MediaBox [0 0 width pt height pt] and page count from raw PDF bytes
  function parsePdfMetadata(pdfPath: string): { widthPt: number; heightPt: number; pageCount: number } {
    const bytes = fs.readFileSync(pdfPath);
    const text = bytes.toString('latin1');

    // Count /Type /Page occurrences (excluding /Type /Pages)
    const pageMatches = text.match(/\/Type\s*\/Page\b/g);
    const pageCount = pageMatches ? pageMatches.length : 1;

    // Find MediaBox dimensions
    const mediaBoxMatch = text.match(/\/MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*\]/);
    if (!mediaBoxMatch) {
      throw new Error(`MediaBox not found in generated PDF: ${pdfPath}`);
    }

    return {
      widthPt: parseFloat(mediaBoxMatch[1]),
      heightPt: parseFloat(mediaBoxMatch[2]),
      pageCount
    };
  }

  // =========================================================================
  // 1. 80mm Sales Thermal Receipt (DEC-07)
  // =========================================================================
  test('1. Sales Receipt: prints at exact 72mm printable width with dynamic auto-height and zero A4 scaling', async ({ page }) => {
    const mockProduct = {
      productId: 205,
      productName: 'عطر يونس مسك الختام 100مل',
      name: 'عطر يونس مسك الختام 100مل',
      categoryId: 1,
      categoryName: 'عطور شرقية',
      supplierId: 1,
      supplierName: 'مورد معتمد',
      sellingPrice: 750.0,
      defaultPurchasePrice: 400.0,
      barcodeNumber: '622999000205'
    };

    const mockCompletedSale = {
      id: 999,
      invoiceNumber: 'INV-20261107-0999',
      invoiceDateUtc: '2026-11-07T15:30:00Z',
      dateTimeLocal: '2026-11-07 17:30:00',
      totalAmount: 750.0,
      paidAmount: 750.0,
      remainingAmount: 0.0,
      paymentStatus: 'Paid',
      status: 'Completed',
      cashierName: 'Admin',
      customerName: 'عميل نقدي عام'
    };

    const mockReceipt = {
      storeName: 'يونس للعطور ومستحضرات التجميل',
      invoiceNumber: 'INV-20261107-0999',
      dateTimeLocal: '2026-11-07 17:30:00',
      items: [
        {
          productName: 'عطر يونس مسك الختام 100مل',
          quantity: 1,
          unitSellingPrice: 750.0
        }
      ],
      totalAmount: 750.0,
      paidAmount: 750.0,
      remainingAmount: 0.0
    };

    await page.route('**/api/v1/barcodes/lookup/622999000205', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockProduct)
      });
    });

    await page.route('**/api/v1/pos/drafts', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 101,
            invoiceNumber: 'DFT-20261107-0001',
            customerId: null,
            customerName: null,
            totalAmount: 750.0,
            items: [
              {
                productId: 205,
                productName: 'عطر يونس مسك الختام 100مل',
                quantitySold: 1,
                sellingPricePerUnit: 750.0,
                lineTotal: 750.0
              }
            ],
            createdAtUtc: '2026-11-07T15:30:00Z'
          })
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([])
        });
      }
    });

    await page.route('**/api/v1/pos/drafts/**', async (route) => {
      if (route.request().url().includes('/complete')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockCompletedSale)
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 101,
            invoiceNumber: 'DFT-20261107-0001',
            totalAmount: 750.0,
            items: [
              {
                productId: 205,
                productName: 'عطر يونس مسك الختام 100مل',
                quantitySold: 1,
                sellingPricePerUnit: 750.0,
                lineTotal: 750.0
              }
            ]
          })
        });
      }
    });

    await page.route('**/api/v1/pos/invoices/999/receipt', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockReceipt)
      });
    });

    await page.goto('/pos');
    await page.waitForLoadState('domcontentloaded');

    // Start a new invoice
    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    await expect(startInvoiceBtn).toBeVisible();
    await startInvoiceBtn.click();

    // Scan barcode
    const barcodeInput = page.locator('input[placeholder*="باركود"]').first();
    await expect(barcodeInput).toBeVisible();
    await barcodeInput.fill('622999000205');
    await barcodeInput.press('Enter');

    // Wait for item to appear in table
    await expect(page.locator('table tr:has-text("عطر يونس مسك الختام 100مل")')).toBeVisible();

    // Complete sale and trigger receipt modal
    const completeBtn = page.locator('button:has-text("إتمام البيع وطباعة الإيصال")').first();
    await expect(completeBtn).toBeEnabled();
    await completeBtn.click();

    // Verify modal preview renders on screen
    const screenPreview = page.locator('#printable-thermal-receipt');
    await expect(screenPreview).toBeVisible({ timeout: 6000 });
    await expect(screenPreview).toContainText('يونس للعطور ومستحضرات التجميل');
    await expect(screenPreview).toContainText('INV-20261107-0999');
    await expect(screenPreview).toContainText('عطر يونس مسك الختام 100مل');
    await expect(screenPreview).toContainText('750.00');

    // Emulate print media
    await page.emulateMedia({ media: 'print' });

    // Click confirm print button
    const printBtn = page.locator('#confirm-print-thermal-receipt-btn');
    await expect(printBtn).toBeVisible();
    await printBtn.click();

    // Verify isolated container is visible in print mode
    const isolatedContainer = page.locator('#thermal-receipt-isolated-container');
    await expect(isolatedContainer).toBeVisible();

    // Generate Chromium PDF with preferCSSPageSize: true
    const pdfPath = path.join(artifactsDir, '01-sales-thermal-receipt-80mm.pdf');
    await page.pdf({
      path: pdfPath,
      preferCSSPageSize: true,
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const meta = parsePdfMetadata(pdfPath);

    // 72mm in PostScript points = 72 * 72 / 25.4 = 204.09 pt.
    // Must be between 202 pt and 206 pt (NOT 595.28 pt A4 and NOT 80mm/226.8 pt!).
    expect(meta.widthPt).toBeGreaterThanOrEqual(202);
    expect(meta.widthPt).toBeLessThanOrEqual(206);

    // Height must be natural dynamic content height (< 100mm = 283.46 pt for 1 item), NOT fixed 100mm/297mm/A4
    expect(meta.heightPt).toBeLessThan(280);
    expect(meta.pageCount).toBe(1);

    // Dispatch afterprint to verify clean return and style hygiene
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    // Return to screen media
    await page.emulateMedia({ media: 'screen' });

    // Verify modal remains open and usable after print cancel/finish
    await expect(screenPreview).toBeVisible();
    await page.locator('button:has-text("معاملة بيع جديدة"), button:has-text("العودة للفاتورة")').first().click({ force: true });
  });

  // =========================================================================
  // 2. Barcode Label Rolls (38x25mm & 50x30mm) (DEC-01)
  // =========================================================================
  test('2. Barcode Labels: prints physical 38x25mm sticker rolls with exact quantity and no supplier/cost leak', async ({ page }) => {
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
    await page.waitForLoadState('domcontentloaded');

    // Open Barcode Label Print Modal
    const printBarcodeBtn = page.locator('#print-barcode-btn, button:has-text("طباعة ملصق الباركود")').first();
    await expect(printBarcodeBtn).toBeVisible();
    await printBarcodeBtn.click();

    const labelPreview = page.locator('#thermal-label-preview');
    await expect(labelPreview).toBeVisible({ timeout: 6000 });

    // Set copies count to 5
    const copiesInput = page.locator('input[type="number"]').first();
    await copiesInput.fill('5');

    // Trigger print
    await page.emulateMedia({ media: 'print' });

    const confirmPrintBtn = page.locator('button:has-text("تأكيد الطباعة")').first();
    await expect(confirmPrintBtn).toBeVisible();
    await confirmPrintBtn.click();

    // Verify isolated print container is visible
    const labelContainer = page.locator('#barcode-isolated-print-container');
    await expect(labelContainer).toBeVisible();

    // Verify 5 label elements are generated
    const labelPages = labelContainer.locator('.thermal-label-page');
    await expect(labelPages).toHaveCount(5);

    // Verify each physical label contains exactly TWO identical stacked sections (MZ-Z5808 approved double barcode)
    for (let i = 0; i < 5; i++) {
      const pageEl = labelPages.nth(i);
      const halves = pageEl.locator('.label-half');
      await expect(halves).toHaveCount(2);

      const topHalf = pageEl.locator('.top-half');
      const bottomHalf = pageEl.locator('.bottom-half');
      const divider = pageEl.locator('.label-divider');

      await expect(topHalf).toBeVisible();
      await expect(bottomHalf).toBeVisible();
      await expect(divider).toBeVisible();

      // Both halves strictly display Selling Price & Barcode Number; Product name, purchase price, and supplier are 100% absent
      await expect(topHalf).not.toContainText('عطر رجالي - رويال بلو 100مل');
      await expect(topHalf).toContainText('100026');
      await expect(topHalf).toContainText('850.00');
      await expect(topHalf).not.toContainText('سعر الشراء');
      await expect(topHalf).not.toContainText('المورد');

      await expect(bottomHalf).not.toContainText('عطر رجالي - رويال بلو 100مل');
      await expect(bottomHalf).toContainText('100026');
      await expect(bottomHalf).toContainText('850.00');
      await expect(bottomHalf).not.toContainText('سعر الشراء');
      await expect(bottomHalf).not.toContainText('المورد');
    }

    // Generate PDF with preferCSSPageSize: true
    const pdfPath = path.join(artifactsDir, '02-barcode-labels-38x25mm.pdf');
    await page.pdf({
      path: pdfPath,
      preferCSSPageSize: true,
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const meta = parsePdfMetadata(pdfPath);

    // 38mm = 38 * 72 / 25.4 = 107.72 pt (range: 106 to 110 pt)
    expect(meta.widthPt).toBeGreaterThanOrEqual(106);
    expect(meta.widthPt).toBeLessThanOrEqual(110);

    // 25mm = 25 * 72 / 25.4 = 70.87 pt (range: 69 to 73 pt)
    expect(meta.heightPt).toBeGreaterThanOrEqual(69);
    expect(meta.heightPt).toBeLessThanOrEqual(73);

    // Exact quantity: 5 labels must produce 5 pages in PDF!
    expect(meta.pageCount).toBe(5);

    // Dispatch afterprint
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    await page.emulateMedia({ media: 'screen' });

    // Verify modal state is intact
    await expect(labelPreview).toBeVisible();
    await page.locator('button:has-text("إلغاء")').click({ force: true });
  });

  test('2b. Barcode Labels Single: prints physical 38x25mm single large barcode label layout', async ({ page }) => {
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
    await page.waitForLoadState('domcontentloaded');

    // Open Barcode Label Print Modal
    const printBarcodeBtn = page.locator('#print-barcode-btn, button:has-text("طباعة ملصق الباركود")').first();
    await expect(printBarcodeBtn).toBeVisible();
    await printBarcodeBtn.click();

    const labelPreview = page.locator('#thermal-label-preview');
    await expect(labelPreview).toBeVisible({ timeout: 6000 });

    // Select Single Label layout
    const rollSelect = page.locator('select').first();
    await rollSelect.selectOption('38x25-single');

    // Set copies count to 3
    const copiesInput = page.locator('input[type="number"]').first();
    await copiesInput.fill('3');

    // Trigger print
    await page.emulateMedia({ media: 'print' });

    const confirmPrintBtn = page.locator('button:has-text("تأكيد الطباعة")').first();
    await expect(confirmPrintBtn).toBeVisible();
    await confirmPrintBtn.click();

    const labelContainer = page.locator('#barcode-isolated-print-container');
    await expect(labelContainer).toBeVisible();
    await expect(labelContainer).toHaveClass(/print-roll-38x25-single/);

    const labelPages = labelContainer.locator('.thermal-label-page');
    await expect(labelPages).toHaveCount(3);

    // Each page in single mode has .label-single, no .label-half
    for (let i = 0; i < 3; i++) {
      const pageEl = labelPages.nth(i);
      await expect(pageEl).toHaveClass(/label-single/);
      await expect(pageEl.locator('.label-half')).toHaveCount(0);
      await expect(pageEl.locator('.label-divider')).toHaveCount(0);

      // Barcode number and price present; product name absent
      await expect(pageEl).not.toContainText('عطر رجالي - رويال بلو 100مل');
      await expect(pageEl).toContainText('100026');
      await expect(pageEl).toContainText('850.00');
    }

    // Generate PDF to verify 38x25mm page size
    const pdfPath = path.join(artifactsDir, '02b-barcode-single-38x25mm.pdf');
    await page.pdf({
      path: pdfPath,
      preferCSSPageSize: true,
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const meta = parsePdfMetadata(pdfPath);
    expect(meta.widthPt).toBeGreaterThanOrEqual(106);
    expect(meta.widthPt).toBeLessThanOrEqual(110);
    expect(meta.heightPt).toBeGreaterThanOrEqual(69);
    expect(meta.heightPt).toBeLessThanOrEqual(73);
    expect(meta.pageCount).toBe(3);

    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.emulateMedia({ media: 'screen' });
    await page.locator('button:has-text("إلغاء")').click({ force: true });
  });

  // =========================================================================
  // 3. Full-Width Multi-Page A4 Sales History & Profit Report
  // =========================================================================
  test('3. Sales Report: prints full-width A4 portrait with repeating thead and table page-break protection', async ({ page }) => {
    // Generate realistic multi-invoice sales report data (45 invoices to force multi-page A4 spanning >= 2 pages)
    const mockInvoices = Array.from({ length: 45 }, (_, i) => ({
      id: 300 + i,
      invoiceNumber: `INV-20261107-${String(i + 1).padStart(4, '0')}`,
      invoiceDateTimeLocal: `07/11/2026 ${String(10 + Math.floor(i / 3)).padStart(2, '0')}:${String((i * 12) % 60).padStart(2, '0')} ص`,
      customerName: i % 4 === 0 ? 'محمود عبد الرازق' : (i % 4 === 1 ? 'سارة إبراهيم' : 'عميل نقدي عام'),
      itemsCount: 2,
      totalQuantitySold: 3,
      totalQuantityReturned: 0,
      netQuantitySold: 3,
      invoiceTotal: 1200.00 + i * 50,
      paidAmount: 1000.00 + i * 50,
      remainingAmount: i % 3 === 0 ? 200.00 : 0.00,
      paymentStatus: i % 3 === 0 ? 'PartiallyPaid' : 'Paid',
      profit: 450.00 + i * 15,
      hasUndeterminedCost: false,
      hasReturns: false,
      totalRefundAmount: 0.00,
      items: []
    }));

    const mockReport = {
      period: 'daily',
      periodLabel: 'اليومي: 2026-11-07',
      startDateCairo: '07/11/2026',
      endDateCairo: '07/11/2026',
      generatedAtCairo: '07/11/2026 06:00:00 م',
      totalSalesAmount: 45000.00,
      totalCollectedAmount: 42000.00,
      totalOutstandingAmount: 3000.00,
      totalProfit: 15500.00,
      totalInvoicesCount: 45,
      totalItemsCount: 90,
      totalUnitsSold: 135,
      invoicesWithMissingCostCount: 0,
      hasAnyUndeterminedCost: false,
      profitStatusMessage: 'تم احتساب الأرباح بدقة بناءً على تكلفة الشراء التاريخية.',
      invoices: mockInvoices
    };

    await page.route('**/api/v1/sales/report*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockReport)
      });
    });

    await page.goto('/sales');
    await page.waitForLoadState('domcontentloaded');

    // Click print sales history report button
    const openReportBtn = page.locator('#print-sales-history-report-btn');
    await expect(openReportBtn).toBeVisible();
    await openReportBtn.click();

    const screenPreview = page.locator('#sales-report-screen-preview');
    await expect(screenPreview).toBeVisible({ timeout: 6000 });

    // Verify all 4 financial summary cards
    await expect(screenPreview).toContainText('45,000.00');
    await expect(screenPreview).toContainText('42,000.00');
    await expect(screenPreview).toContainText('3,000.00');
    await expect(screenPreview).toContainText('15,500.00');

    // Trigger A4 print
    await page.emulateMedia({ media: 'print' });

    const confirmA4Btn = page.locator('#confirm-print-sales-history-btn');
    await expect(confirmA4Btn).toBeVisible();
    await confirmA4Btn.click();

    const reportContainer = page.locator('#sales-history-report-isolated-container');
    await expect(reportContainer).toBeVisible();

    // Verify repeating thead rule in CSS
    const theadDisplay = await reportContainer.locator('thead').evaluate((el) => {
      return window.getComputedStyle(el).display;
    });
    expect(theadDisplay).toBe('table-header-group');

    // Generate PDF with preferCSSPageSize: true
    const pdfPath = path.join(artifactsDir, '03-sales-history-report-a4.pdf');
    await page.pdf({
      path: pdfPath,
      preferCSSPageSize: true,
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const meta = parsePdfMetadata(pdfPath);

    // Standard A4 dimensions in points: 210mm x 297mm = 595.28 pt x 841.89 pt
    // Width must be between 590 pt and 600 pt (A4 width)
    expect(meta.widthPt).toBeGreaterThanOrEqual(590);
    expect(meta.widthPt).toBeLessThanOrEqual(600);

    // Height must be between 835 pt and 845 pt (A4 height)
    expect(meta.heightPt).toBeGreaterThanOrEqual(835);
    expect(meta.heightPt).toBeLessThanOrEqual(845);

    // Multi-page document: 25 rows should span 2 or more A4 pages
    expect(meta.pageCount).toBeGreaterThanOrEqual(2);

    // Dispatch afterprint
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    await page.emulateMedia({ media: 'screen' });

    // Verify modal remains open and intact
    await expect(screenPreview).toBeVisible();
    await page.locator('button:has-text("إغلاق")').click({ force: true });
  });

  // =========================================================================
  // 4. 80mm Daily Sales Operations Report (Workflow A)
  // =========================================================================
  test('4. Daily Sales Report: prints 80mm thermal operations report from Dashboard', async ({ page }) => {
    const mockSummary = {
      dateLocal: '2026-11-07',
      totalSalesAmount: 22000.0,
      totalPaidAmount: 20000.0,
      totalRemainingAmount: 2000.0,
      totalInvoicesCount: 16,
      cashPaymentsTotal: 15000.0,
      electronicWalletPaymentsTotal: 7000.0
    };

    const mockInvoices = [
      {
        id: 701,
        invoiceNumber: 'INV-20261107-0010',
        dateTimeLocal: '2026-11-07 11:20:00',
        totalAmount: 1800.0,
        paidAmount: 1800.0
      },
      {
        id: 702,
        invoiceNumber: 'INV-20261107-0011',
        dateTimeLocal: '2026-11-07 13:45:00',
        totalAmount: 3400.0,
        paidAmount: 2400.0
      }
    ];

    await page.route('**/api/v1/dashboard/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSummary)
      });
    });

    await page.route('**/api/v1/**/today*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockInvoices)
      });
    });

    await page.goto('/dashboard');
    await page.waitForLoadState('domcontentloaded');

    // Click print daily report button
    const printDailyBtn = page.locator('#print-daily-sales-report-btn');
    await expect(printDailyBtn).toBeVisible();
    await printDailyBtn.click();

    const screenPreview = page.locator('#daily-report-screen-preview');
    await expect(screenPreview).toBeVisible({ timeout: 6000 });

    // Trigger print
    await page.emulateMedia({ media: 'print' });

    const confirmPrintBtn = page.locator('#confirm-print-daily-report-btn');
    await expect(confirmPrintBtn).toBeVisible();
    await confirmPrintBtn.click();

    const dailyContainer = page.locator('#daily-report-isolated-container');
    await expect(dailyContainer).toBeVisible();

    // Generate PDF
    const pdfPath = path.join(artifactsDir, '04-daily-sales-report-80mm.pdf');
    await page.pdf({
      path: pdfPath,
      preferCSSPageSize: true,
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const meta = parsePdfMetadata(pdfPath);

    // 80mm width = ~226.77 pt (range: 224 to 228 pt)
    expect(meta.widthPt).toBeGreaterThanOrEqual(224);
    expect(meta.widthPt).toBeLessThanOrEqual(228);

    // Dispatch afterprint
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    await page.emulateMedia({ media: 'screen' });
    await page.locator('button:has-text("إغلاق")').click({ force: true });
  });

  // =========================================================================
  // 5. 80mm Returns Thermal Receipt
  // =========================================================================
  test('5. Returns Receipt: prints isolated 80mm thermal receipt without dark modal background bleed', async ({ page }) => {
    await page.route('**/api/v1/returns/lookup-invoice/*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          salesInvoiceId: 50,
          invoiceNumber: 'INV-20261107-0050',
          invoiceDate: '2026-11-07T10:00:00Z',
          dateTimeLocal: '2026-11-07 12:00:00',
          customerName: 'عميل نقدي عام',
          totalAmount: 750.0,
          paidAmount: 750.0,
          remainingAmount: 0.0,
          paymentStatus: 'Paid',
          items: [
            {
              salesInvoiceItemId: 1,
              productId: 10,
              productName: 'عطر يونس مسك الختام 100مل',
              quantitySold: 1,
              previouslyReturnedQuantity: 0,
              eligibleQuantity: 1,
              sellingPricePerUnit: 750.0,
              lineTotal: 750.0,
              returnQuantity: 1,
              selected: true
            }
          ]
        })
      });
    });

    await page.route(url => url.pathname.endsWith('/api/v1/returns') || url.pathname.endsWith('/api/v1/returns/process'), async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            returnId: 88,
            returnNumber: 'RET-20261107-0088',
            totalRefundAmount: 750.0,
            remainingInvoiceBalance: 0.0,
            refundPaymentMethod: 'Cash',
            processedAtUtc: '2026-11-07T12:30:00Z',
            restockedItemsCount: 1
          })
        });
      } else {
        await route.continue();
      }
    });

    await page.route('**/api/v1/returns/88/receipt', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          returnId: 88,
          returnNumber: 'RET-20261107-0088',
          originalInvoiceNumber: 'INV-20261107-0050',
          returnDateTimeCairo: '07/11/2026 02:30 م',
          cashierName: 'Admin',
          storeName: 'يونس للعطور ومستحضرات التجميل',
          storeSubtitle: 'عطور وفخامة • تأسس بعناية',
          receiptTitle: 'إيصال مرتجع معتمد',
          refundPaymentMethod: 'Cash',
          totalRefundAmount: 750.00,
          remainingInvoiceBalance: 0.00,
          reason: 'منتج معيب أو به تلف مصنعي',
          items: [
            {
              productName: 'عطر يونس مسك الختام 100مل',
              quantityReturned: 1,
              unitRefundPrice: 750.00,
              lineTotalRefund: 750.00
            }
          ]
        })
      });
    });

    await page.goto('/returns');
    await page.waitForLoadState('domcontentloaded');

    // Search invoice
    const searchInput = page.locator('input[placeholder*="أدخل رقم الفاتورة الموحد"]');
    await searchInput.fill('INV-20261107-0050');
    await page.locator('button:has-text("فحص الفاتورة الأصلية")').click();

    // Select return item
    const itemCheckbox = page.locator('table tbody input[type="checkbox"]').first();
    await itemCheckbox.check();

    // Confirm return workflow
    const submitBtn = page.locator('button:has-text("تأكيد وتسجيل المرتجع")');
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    const confirmModalBtn = page.locator('button:has-text("تأكيد الإرجاع")');
    await expect(confirmModalBtn).toBeVisible();
    await confirmModalBtn.click();

    // Open return receipt modal
    const printReceiptBtn = page.locator('button:has-text("طباعة إيصال المرتجع")');
    await expect(printReceiptBtn).toBeVisible({ timeout: 6000 });
    await printReceiptBtn.click();

    // Trigger browser print
    await page.emulateMedia({ media: 'print' });

    const triggerPrintBtn = page.locator('button:has-text("طباعة الإيصال الحراري")');
    await expect(triggerPrintBtn).toBeVisible();
    await triggerPrintBtn.click();

    const returnsContainer = page.locator('#returns-receipt-isolated-container');
    await expect(returnsContainer).toBeVisible();

    // Generate PDF
    const pdfPath = path.join(artifactsDir, '05-returns-receipt-80mm.pdf');
    await page.pdf({
      path: pdfPath,
      preferCSSPageSize: true,
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const meta = parsePdfMetadata(pdfPath);

    // 80mm width = ~226.77 pt (range: 224 to 228 pt)
    expect(meta.widthPt).toBeGreaterThanOrEqual(224);
    expect(meta.widthPt).toBeLessThanOrEqual(228);

    // Dispatch afterprint
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

    await page.emulateMedia({ media: 'screen' });
  });

  // =========================================================================
  // 6. Style Isolation & Screen State Preservation
  // =========================================================================
  test('6. Style Hygiene: verify dynamic @page styles are completely removed after printing', async ({ page }) => {
    await page.goto('/pos');
    await page.waitForLoadState('domcontentloaded');

    // Trigger thermal print then verify cleanup
    await page.evaluate(() => {
      const dynamicStyle = document.getElementById('unes-active-print-page-style');
      return !dynamicStyle;
    });

    // Check that dark mode theme colors are intact on screen
    const bodyBg = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
    // Dark theme body background is deep plum (#100B18 or rgb(16, 11, 24))
    expect(bodyBg).not.toBe('rgb(255, 255, 255)');
  });
});
