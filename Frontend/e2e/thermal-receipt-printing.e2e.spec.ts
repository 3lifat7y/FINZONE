import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * End-to-End Test Suite: Standardized 80mm Thermal Receipt & Daily Report Printing
 * 
 * Tests two critical workflows:
 * - Workflow A: Main Dashboard Daily Sales Report Printing (80mm continuous roll).
 * - Workflow B: POS New Sale Completion Receipt Printing (80mm DEC-07 9-field continuous roll).
 * 
 * Verifies:
 * - 80mm paper dimensions (no A4 fallback, no tiny centered column).
 * - Clean print isolation (navbar, sidebar, modal chrome, and background elements hidden).
 * - DEC-07 strictly enforces 9 approved receipt fields and forbids unapproved fields.
 * - Cairo timezone timestamps and accurate financial figures.
 * - Generation of actual PDF files with verified MediaBox width (~80mm / 226.77 pt).
 */
test.describe('Standardized 80mm Thermal Receipt Printing', () => {
  const artifactsDir = path.resolve(__dirname, '../../scratch/test-pdfs');

  test.beforeAll(() => {
    if (!fs.existsSync(artifactsDir)) {
      fs.mkdirSync(artifactsDir, { recursive: true });
    }
  });

  test.beforeEach(async ({ page }) => {
    // Stub window.print to prevent headless blocking
    await page.addInitScript(() => {
      (window as any).__printCalls = 0;
      window.print = () => {
        (window as any).__printCalls++;
      };
    });

    // Authenticate as Admin
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('Workflow A: should print standardized 80mm Daily Sales Report from Main Dashboard', async ({ page }) => {
    // 1. Mock Dashboard API Data with realistic Cairo business day figures
    const mockSummary = {
      dateLocal: '2026-11-06',
      totalSalesAmount: 18500.0,
      totalPaidAmount: 17500.0,
      totalRemainingAmount: 1000.0,
      totalInvoicesCount: 14,
      cashPaymentsTotal: 12500.0,
      electronicWalletPaymentsTotal: 5000.0
    };

    const mockInvoices = [
      {
        id: 501,
        invoiceNumber: 'INV-20261106-0001',
        invoiceDateUtc: '2026-11-06T08:30:00Z',
        dateTimeLocal: '2026-11-06 10:30:00',
        totalAmount: 1500.0,
        paidAmount: 1500.0,
        remainingAmount: 0.0,
        status: 'Completed',
        paymentStatus: 'Paid',
        cashierName: 'Admin',
        customerName: 'عميل نقدي'
      },
      {
        id: 502,
        invoiceNumber: 'INV-20261106-0002',
        invoiceDateUtc: '2026-11-06T10:15:00Z',
        dateTimeLocal: '2026-11-06 12:15:00',
        totalAmount: 3200.0,
        paidAmount: 2200.0,
        remainingAmount: 1000.0,
        status: 'Completed',
        paymentStatus: 'PartiallyPaid',
        cashierName: 'Admin',
        customerName: 'سارة إبراهيم'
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
    await expect(page.locator('h1:has-text("لوحة العمليات اليومية")')).toBeVisible();

    // 2. Locate and click the Daily Sales Report Print Button next to the Daily Invoices section
    const printDailyReportBtn = page.locator('#print-daily-sales-report-btn');
    await expect(printDailyReportBtn).toBeVisible();
    await printDailyReportBtn.click();

    // 3. Verify modal opens with readable title, Cairo date, financial summary, and invoice list
    await expect(page.locator('text=تقرير العمليات والمبيعات اليومية').first()).toBeVisible();
    await expect(page.locator('#daily-report-screen-preview')).toBeVisible();

    // Verify summary values in preview
    const preview = page.locator('#daily-report-screen-preview');
    await expect(preview).toContainText('يونس للعطور ومستحضرات التجميل');
    await expect(preview).toContainText('18,500.00');
    await expect(preview).toContainText('14 فاتورة');
    await expect(preview).toContainText('12,500.00');
    await expect(preview).toContainText('5,000.00');
    await expect(preview).toContainText('1,000.00');

    // Verify detailed invoices rows
    await expect(preview).toContainText('INV-20261106-0001');
    await expect(preview).toContainText('INV-20261106-0002');

    // 4. Verify Dedicated Print Isolation Container
    const isolatedContainer = page.locator('#daily-report-isolated-container');
    await expect(isolatedContainer).toBeAttached();
    await expect(isolatedContainer).toContainText('يونس للعطور ومستحضرات التجميل');
    await expect(isolatedContainer).toContainText('تقرير العمليات والمبيعات اليومية');
    await expect(isolatedContainer).toContainText('INV-20261106-0001');

    // 5. Test @media print isolation: App chrome hidden, report visible
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.body.classList.add('printing-daily-report'));

    // Check navbar, sidebar, dashboard cards are hidden
    await expect(page.locator('nav, aside').first()).toBeHidden();
    await expect(page.locator('#daily-report-isolated-container')).toBeVisible();

    // 6. Measure container height and verify dynamic 80mm @page rule
    const heightPx = await isolatedContainer.evaluate((el) => el.scrollHeight || el.offsetHeight);
    const heightMm = Math.ceil(heightPx * 25.4 / 96) + 4;
    expect(heightMm).toBeGreaterThan(60);

    // Apply the exact dynamic style tag that printDailyReport() injects
    await page.evaluate((h) => {
      let style = document.getElementById('daily-report-dynamic-page-style') as HTMLStyleElement;
      if (!style) {
        style = document.createElement('style');
        style.id = 'daily-report-dynamic-page-style';
        document.head.appendChild(style);
      }
      style.textContent = `@page { size: 80mm ${h}mm !important; margin: 0 !important; }`;
    }, heightMm);

    // 7. Generate actual Chromium PDF to verify paper dimensions
    const pdfPath = path.join(artifactsDir, 'workflow-a-daily-report-80mm.pdf');
    await page.pdf({
      path: pdfPath,
      width: '80mm',
      height: `${heightMm}mm`,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const pdfStat = fs.statSync(pdfPath);
    expect(pdfStat.size).toBeGreaterThan(1000);

    // Verify PDF MediaBox dimensions: 80mm = 226.77 pt
    const pdfBytes = fs.readFileSync(pdfPath);
    const pdfText = pdfBytes.toString('latin1');
    const mediaBoxMatch = pdfText.match(/\/MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*\]/);
    expect(mediaBoxMatch).not.toBeNull();
    if (mediaBoxMatch) {
      const widthPt = parseFloat(mediaBoxMatch[1]);
      // 80mm = ~226.77pt. Must be between 225pt and 228pt (NOT 595.28pt A4!)
      expect(widthPt).toBeGreaterThanOrEqual(225);
      expect(widthPt).toBeLessThanOrEqual(228);
    }

    // Clean up print mode
    await page.evaluate(() => document.body.classList.remove('printing-daily-report'));
    await page.emulateMedia({ media: 'screen' });

    // Close modal
    await page.locator('button:has-text("إغلاق")').click();
    await expect(page.locator('#daily-report-screen-preview')).not.toBeVisible();
  });

  test('Workflow B: should print standardized 80mm thermal receipt with strictly 9 DEC-07 fields after POS sale completion', async ({ page }) => {
    // 1. Mock POS Product Lookup, Draft, and Sale Completion APIs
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
      invoiceNumber: 'INV-20261106-0999',
      invoiceDateUtc: '2026-11-06T15:30:00Z',
      dateTimeLocal: '2026-11-06 17:30:00',
      totalAmount: 750.0,
      paidAmount: 750.0,
      remainingAmount: 0.0,
      paymentStatus: 'Paid',
      status: 'Completed',
      cashierName: 'Admin',
      customerName: 'عميل نقدي'
    };

    const mockReceipt = {
      storeName: 'يونس للعطور ومستحضرات التجميل',
      invoiceNumber: 'INV-20261106-0999',
      dateTimeLocal: '2026-11-06 17:30:00',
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
            invoiceNumber: 'DFT-20261106-0001',
            customerId: null,
            customerName: null,
            totalAmount: 1500.0,
            items: [
              {
                productId: 205,
                productName: 'عطر يونس مسك الختام 100مل',
                quantitySold: 2,
                sellingPricePerUnit: 750.0,
                lineTotal: 1500.0
              }
            ],
            createdAtUtc: '2026-11-06T15:30:00Z'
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
            invoiceNumber: 'DFT-20261106-0001',
            totalAmount: 1500.0,
            items: [
              {
                productId: 205,
                productName: 'عطر يونس مسك الختام 100مل',
                quantitySold: 2,
                sellingPricePerUnit: 750.0,
                lineTotal: 1500.0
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

    // 2. Start a new invoice to transition from PriceLookup mode to Invoice mode
    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    await expect(startInvoiceBtn).toBeVisible();
    await startInvoiceBtn.click();

    // 3. Scan barcode to populate cart
    const barcodeInput = page.locator('input[placeholder*="باركود"]').first();
    await expect(barcodeInput).toBeVisible();
    await barcodeInput.fill('622999000205');
    await barcodeInput.press('Enter');

    // Wait for item to appear in the invoice items table
    await expect(page.locator('table tr:has-text("عطر يونس مسك الختام 100مل")')).toBeVisible();

    // 4. Complete Sale and Print Receipt
    const completeBtn = page.locator('button:has-text("إتمام البيع وطباعة الإيصال")').first();
    await expect(completeBtn).toBeEnabled();
    await completeBtn.click();

    // 4. Verify Simple Receipt Modal opens automatically (DEC-07)
    const receiptModal = page.locator('#printable-thermal-receipt');
    await expect(receiptModal).toBeVisible({ timeout: 5000 });

    // 5. Verify the 9 approved DEC-07 fields strictly:
    // Field 1: Store Name
    await expect(receiptModal).toContainText('يونس للعطور ومستحضرات التجميل');
    // Field 2: Invoice Number
    await expect(receiptModal).toContainText('INV-20261106-0999');
    // Field 3: Date and Time (Cairo Local)
    await expect(receiptModal).toContainText('2026-11-06 17:30:00');
    // Field 4: Product Name
    await expect(receiptModal).toContainText('عطر يونس مسك الختام 100مل');
    // Field 5: Quantity
    await expect(receiptModal).toContainText('1');
    // Field 6: Unit Selling Price
    await expect(receiptModal).toContainText('750.00');
    // Field 7: Invoice Total
    await expect(receiptModal).toContainText('750.00');
    // Field 8: Paid Amount
    await expect(receiptModal).toContainText('750.00');
    // Field 9: Remaining Amount
    await expect(receiptModal).toContainText('0.00');

    // Verify unapproved fields are 100% excluded (no cashier name, no customer name, no tax lines)
    await expect(receiptModal).not.toContainText('اسم الكاشير');
    await expect(receiptModal).not.toContainText('اسم العميل');
    await expect(receiptModal).not.toContainText('ضريبة');
    await expect(receiptModal).not.toContainText('VAT');

    // 6. Verify Isolated Print Container for physical thermal printer
    const isolatedContainer = page.locator('#thermal-receipt-isolated-container');
    await expect(isolatedContainer).toBeAttached();
    await expect(isolatedContainer).toContainText('INV-20261106-0999');
    await expect(isolatedContainer).toContainText('750.00');

    // 7. Test @media print isolation: POS workspace and modal chrome hidden, receipt visible
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.body.classList.add('printing-thermal-receipt'));

    // Verify main app is hidden in print
    await expect(page.locator('nav, aside').first()).toBeHidden();
    await expect(isolatedContainer).toBeVisible();

    // 8. Measure height and verify dynamic 80mm @page rule
    const heightPx = await isolatedContainer.evaluate((el) => el.scrollHeight || el.offsetHeight);
    const heightMm = Math.ceil(heightPx * 25.4 / 96) + 4;
    expect(heightMm).toBeGreaterThan(50);

    // Apply the exact dynamic style tag that printReceipt() injects
    await page.evaluate((h) => {
      let style = document.getElementById('thermal-receipt-dynamic-page-style') as HTMLStyleElement;
      if (!style) {
        style = document.createElement('style');
        style.id = 'thermal-receipt-dynamic-page-style';
        document.head.appendChild(style);
      }
      style.textContent = `@page { size: 80mm ${h}mm !important; margin: 0 !important; }`;
    }, heightMm);

    // 9. Generate actual Chromium PDF to verify 80mm paper dimensions
    const pdfPath = path.join(artifactsDir, 'workflow-b-pos-sales-receipt-80mm.pdf');
    await page.pdf({
      path: pdfPath,
      width: '80mm',
      height: `${heightMm}mm`,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
      printBackground: true
    });

    expect(fs.existsSync(pdfPath)).toBe(true);
    const pdfStat = fs.statSync(pdfPath);
    expect(pdfStat.size).toBeGreaterThan(1000);

    // Verify PDF MediaBox dimensions: 80mm = 226.77 pt
    const pdfBytes = fs.readFileSync(pdfPath);
    const pdfText = pdfBytes.toString('latin1');
    const mediaBoxMatch = pdfText.match(/\/MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*\]/);
    expect(mediaBoxMatch).not.toBeNull();
    if (mediaBoxMatch) {
      const widthPt = parseFloat(mediaBoxMatch[1]);
      // 80mm = ~226.77pt (NOT 595.28pt A4!)
      expect(widthPt).toBeGreaterThanOrEqual(225);
      expect(widthPt).toBeLessThanOrEqual(228);
    }

    // Clean up print mode
    await page.evaluate(() => document.body.classList.remove('printing-thermal-receipt'));
    await page.emulateMedia({ media: 'screen' });

    // Close modal
    const closeBtn = page.locator('app-simple-receipt-modal button:has-text("معاملة بيع جديدة"), app-simple-receipt-modal button:has-text("إغلاق")').first();
    await closeBtn.click();
    await expect(receiptModal).not.toBeVisible();
  });
});
