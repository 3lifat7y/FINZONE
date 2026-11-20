import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

function parsePdfDimensions(pdfPath: string): { widthMm: number; heightMm: number; pageCount: number } {
  const buf = fs.readFileSync(pdfPath);
  const text = buf.toString('latin1');
  const mediaBoxMatch = text.match(/\/MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)\s*\]/);
  const pageMatches = text.match(/\/Type\s*\/Page\b/g);

  if (!mediaBoxMatch) {
    throw new Error(`MediaBox not found in ${pdfPath}`);
  }

  const wPt = parseFloat(mediaBoxMatch[1]);
  const hPt = parseFloat(mediaBoxMatch[2]);
  const widthMm = (wPt * 25.4) / 72;
  const heightMm = (hPt * 25.4) / 72;
  const pageCount = pageMatches ? pageMatches.length : 1;

  return { widthMm, heightMm, pageCount };
}

test.describe('Dynamic Sales Thermal Receipt Printing (Xprinter XP-80 / 72mm)', () => {
  const artifactsDir = path.join(__dirname, 'artifacts');

  test.beforeAll(async () => {
    if (!fs.existsSync(artifactsDir)) {
      fs.mkdirSync(artifactsDir, { recursive: true });
    }
  });

  test.beforeEach(async ({ page }) => {
    // Intercept window.print to prevent blocking in headless mode
    await page.addInitScript(() => {
      window.print = function () {};
    });

    // Pass through auth to backend
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.continue();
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

  const testScenarios = [
    { count: 1, name: '1 Product Receipt' },
    { count: 5, name: '5 Products Receipt' },
    { count: 20, name: '20 Products Receipt' }
  ];

  for (const sc of testScenarios) {
    test(`Scenario: ${sc.name} - dynamically adapts height at 72mm width without clipping or extra pages`, async ({ page }) => {
      const items = [];
      for (let i = 1; i <= sc.count; i++) {
        items.push({
          productName: `عطر يونس الفاخر رقم ${i} - 100مل`,
          quantity: 1,
          unitSellingPrice: 150.0 + i * 5
        });
      }
      const totalAmount = items.reduce((acc, it) => acc + it.unitSellingPrice, 0);

      const mockCompletedSale = {
        id: 8000 + sc.count,
        invoiceNumber: `INV-20261111-${String(sc.count).padStart(4, '0')}`,
        invoiceDateUtc: '2026-11-11T20:00:00Z',
        dateTimeLocal: '2026-11-11 22:00:00',
        totalAmount,
        paidAmount: totalAmount,
        remainingAmount: 0.0,
        paymentStatus: 'Paid',
        status: 'Completed',
        cashierName: 'Admin',
        customerName: 'عميل نقدي عام'
      };

      const mockReceipt = {
        storeName: 'يونس للعطور ومستحضرات التجميل',
        invoiceNumber: `INV-20261111-${String(sc.count).padStart(4, '0')}`,
        dateTimeLocal: '2026-11-11 22:00:00',
        items,
        totalAmount,
        paidAmount: totalAmount,
        remainingAmount: 0.0
      };

      await page.route(`**/api/v1/barcodes/lookup/622999000${sc.count}`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            productId: 100 + sc.count,
            productName: `عطر يونس الفاخر رقم 1 - 100مل`,
            name: `عطر يونس الفاخر رقم 1 - 100مل`,
            categoryId: 1,
            categoryName: 'عطور شرقية',
            supplierId: 1,
            supplierName: 'مورد معتمد',
            sellingPrice: 155.0,
            defaultPurchasePrice: 80.0,
            barcodeNumber: `622999000${sc.count}`
          })
        });
      });

      await page.route('**/api/v1/pos/drafts', async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              id: 500 + sc.count,
              invoiceNumber: `DFT-20261111-${String(sc.count).padStart(4, '0')}`,
              customerId: null,
              customerName: null,
              totalAmount,
              items: [
                {
                  productId: 100 + sc.count,
                  productName: `عطر يونس الفاخر رقم 1 - 100مل`,
                  quantitySold: 1,
                  sellingPricePerUnit: 155.0,
                  lineTotal: 155.0
                }
              ],
              createdAtUtc: '2026-11-11T20:00:00Z'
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

      await page.route(`**/api/v1/pos/drafts/${500 + sc.count}/complete`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockCompletedSale)
        });
      });

      await page.route(`**/api/v1/pos/invoices/${8000 + sc.count}/receipt`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockReceipt)
        });
      });

      await page.goto('/pos');
      await page.waitForLoadState('domcontentloaded');

      // Start new invoice
      const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
      await expect(startInvoiceBtn).toBeVisible();
      await startInvoiceBtn.click();

      // Scan barcode
      const barcodeInput = page.locator('input[placeholder*="باركود"]').first();
      await expect(barcodeInput).toBeVisible();
      await barcodeInput.fill(`622999000${sc.count}`);
      await barcodeInput.press('Enter');

      // Wait for item to appear in draft
      await expect(page.locator('table tr:has-text("عطر يونس الفاخر")')).toBeVisible();

      // Complete sale
      const completeBtn = page.locator('button:has-text("إتمام البيع وطباعة الإيصال")').first();
      await expect(completeBtn).toBeEnabled();
      await completeBtn.click();

      // Receipt preview must appear
      const screenPreview = page.locator('#printable-thermal-receipt');
      await expect(screenPreview).toBeVisible({ timeout: 6000 });
      await expect(screenPreview).toContainText('يونس للعطور ومستحضرات التجميل');
      await expect(screenPreview).toContainText(mockReceipt.invoiceNumber);

      // Emulate print media first
      await page.emulateMedia({ media: 'print' });

      // Click print button to activate print isolation
      const printBtn = page.locator('#confirm-print-thermal-receipt-btn');
      await expect(printBtn).toBeVisible();
      await printBtn.click();

      // Verify isolated container is visible in print mode
      const isolatedContainer = page.locator('#thermal-receipt-isolated-container');
      await expect(isolatedContainer).toBeVisible();
      await expect(isolatedContainer).toContainText('يونس للعطور ومستحضرات التجميل');
      await expect(isolatedContainer).toContainText('شكراً لزيارتكم');

      // Generate Chromium PDF with preferCSSPageSize: true
      const pdfPath = path.join(artifactsDir, `receipt-${sc.count}-items-e2e.pdf`);
      await page.pdf({
        path: pdfPath,
        preferCSSPageSize: true,
        printBackground: true
      });

      expect(fs.existsSync(pdfPath)).toBe(true);
      const { widthMm, heightMm, pageCount } = parsePdfDimensions(pdfPath);

      console.log(`[E2E Scenario: ${sc.name}]`);
      console.log(`  Width: ${widthMm.toFixed(1)} mm (Expected: ~72mm)`);
      console.log(`  Height: ${heightMm.toFixed(1)} mm`);
      console.log(`  Pages: ${pageCount} (Expected: exactly 1)`);

      // 1. Width must be 72mm (within 1mm tolerance for points conversion)
      expect(widthMm).toBeGreaterThanOrEqual(71.0);
      expect(widthMm).toBeLessThanOrEqual(73.0);

      // 2. Exactly 1 physical page produced
      expect(pageCount).toBe(1);

      // 3. Dynamic height check:
      if (sc.count === 1) {
        // 1 item receipt: between 60mm and 90mm (< 100mm, NOT 100mm, NOT 297mm!)
        expect(heightMm).toBeGreaterThan(60);
        expect(heightMm).toBeLessThan(90);
      } else if (sc.count === 5) {
        // 5 items receipt: between 95mm and 130mm
        expect(heightMm).toBeGreaterThan(95);
        expect(heightMm).toBeLessThan(130);
      } else if (sc.count === 20) {
        // 20 items receipt: between 200mm and 280mm, completely on ONE page without clipping
        expect(heightMm).toBeGreaterThan(200);
        expect(heightMm).toBeLessThan(280);
      }

      // Cleanup
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      await page.emulateMedia({ media: 'screen' });
    });
  }
});
