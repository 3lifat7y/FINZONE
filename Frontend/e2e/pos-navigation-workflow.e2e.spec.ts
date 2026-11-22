import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

test.describe('MONO POS — Navigation & New Sale Workflow Verification', () => {
  const screenshotsDir = path.resolve(__dirname, '../../QA-Reports/POS-Navigation-Workflow');

  const testProduct1 = {
    id: 101,
    productId: 101,
    name: 'عطر رويال عود 100مل',
    productName: 'عطر رويال عود 100مل',
    categoryId: 1,
    categoryName: 'عطور شرقية',
    supplierId: 1,
    supplierName: 'مورد معتمد',
    sellingPrice: 500.0,
    defaultPurchasePrice: 300.0,
    barcodeNumber: '622111000101'
  };

  const testProduct2 = {
    id: 102,
    productId: 102,
    name: 'عطر مسك روز 50مل',
    productName: 'عطر مسك روز 50مل',
    categoryId: 1,
    categoryName: 'عطور غربية',
    supplierId: 1,
    supplierName: 'مورد معتمد',
    sellingPrice: 300.0,
    defaultPurchasePrice: 180.0,
    barcodeNumber: '622111000102'
  };

  test.beforeAll(() => {
    if (!fs.existsSync(screenshotsDir)) {
      fs.mkdirSync(screenshotsDir, { recursive: true });
    }
  });

  test.beforeEach(async ({ page }) => {
    // Intercept window.print to prevent browser print dialog from blocking headless test
    await page.addInitScript(() => {
      (window as any).__printCalls = 0;
      window.print = () => {
        (window as any).__printCalls++;
      };
    });

    // Mock barcode lookups
    await page.route('**/api/v1/barcodes/lookup/622111000101', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(testProduct1) });
    });
    await page.route('**/api/v1/barcodes/lookup/622111000102', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(testProduct2) });
    });

    // Mock products search
    await page.route('**/api/v1/pos/products*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([testProduct1, testProduct2]) });
    });

    // Mock drafts
    await page.route('**/api/v1/pos/drafts', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 99,
            invoiceNumber: 'DFT-20261122-0099',
            customerId: null,
            customerName: null,
            totalAmount: 500.0,
            items: [],
            createdAtUtc: '2026-11-22T00:00:00Z'
          })
        });
      }
    });

    // Mock complete sale
    await page.route('**/api/v1/pos/drafts/*/complete', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 501,
          invoiceNumber: 'INV-20261122-0501',
          totalAmount: 500.0,
          paidAmount: 500.0,
          remainingAmount: 0.0,
          status: 'Completed',
          completedAtUtc: '2026-11-22T10:00:00Z'
        })
      });
    });

    // Mock simple receipt fetch
    await page.route('**/api/v1/pos/invoices/*/receipt', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          storeName: 'MONO - الفرع الرئيسي',
          invoiceNumber: 'INV-20261122-0501',
          dateTimeLocal: '2026-11-22 12:00 PM',
          cashierName: 'Admin',
          customerName: 'عميل نقدي',
          items: [
            {
              productName: 'عطر رويال عود 100مل',
              quantity: 1,
              unitSellingPrice: 500.0
            }
          ],
          totalAmount: 500.0,
          paidAmount: 500.0,
          remainingAmount: 0.0,
          paymentMethod: 'Cash'
        })
      });
    });

    // Sign in
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');
    const pinInput = page.locator('#pinInput');
    const phoneInput = page.locator('#phoneInput, input[type="tel"]');
    if (await pinInput.isVisible()) {
      await pinInput.fill('123456');
      await page.locator('button[type="submit"]').click();
    } else if (await phoneInput.isVisible()) {
      await phoneInput.fill('01004799796');
      await page.locator('#passwordInput, input[type="password"]').fill('123456');
      await page.locator('button[type="submit"]').click();
    }
    await expect(page).toHaveURL(/.*(dashboard|pos)/);
  });

  test('Complete POS Navigation & New Sale Workflow Verification with Screenshots', async ({ page }) => {
    // -------------------------------------------------------------
    // SCENARIO A: Dashboard Quick Sale Navigation
    // -------------------------------------------------------------
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    // Verify Quick Sale button is visible on Dashboard
    const quickSaleBtn = page.locator('button', { hasText: 'عملية بيع سريعة' }).first();
    await expect(quickSaleBtn).toBeVisible();

    // Screenshot 1: Dashboard with Quick Sale Action
    await page.screenshot({
      path: path.join(screenshotsDir, '01-dashboard-quick-sale-action.png'),
      fullPage: false
    });

    // Click Quick Sale action
    await quickSaleBtn.click();

    // Verify direct navigation to POS route
    await expect(page).toHaveURL(/\/pos/);

    // Verify POS is opened directly in Invoice mode (NO intermediate price lookup screen)
    const intermediateScreen = page.locator('h2', { hasText: 'ماسح الأسعار جاهز للاستعلام' });
    await expect(intermediateScreen).not.toBeVisible();

    // Verify active cart area is displayed immediately
    const emptyCartMsg = page.locator('text=سلة الفاتورة فارغة حالياً');
    await expect(emptyCartMsg).toBeVisible();

    // Verify product search and barcode input are ready
    const searchInput = page.locator('#invoiceSearch input, app-product-search input').first();
    await expect(searchInput).toBeVisible();

    // Screenshot 2: POS opened from Quick Sale ready for products
    await page.screenshot({
      path: path.join(screenshotsDir, '02-pos-opened-from-quick-sale.png'),
      fullPage: false
    });

    // -------------------------------------------------------------
    // SCENARIO B: Add product, complete sale, print, and start new sale
    // -------------------------------------------------------------
    // Add product to cart via barcode scanner input
    await searchInput.fill('622111000101');
    await searchInput.press('Enter');

    // Wait for item to appear in cart table
    const cartRow = page.locator('#pos-cart-table tbody tr').first();
    await expect(cartRow).toBeVisible();
    await expect(cartRow).toContainText('عطر رويال عود 100مل');

    // Verify checkout button is enabled
    const checkoutBtn = page.locator('#complete-sale-btn, button:has-text("إتمام البيع وطباعة الإيصال")').first();
    await expect(checkoutBtn).toBeVisible();
    await expect(checkoutBtn).toBeEnabled();

    // Complete the sale (Workflow A)
    await checkoutBtn.click();

    // Wait for the simple receipt modal to appear
    const receiptModal = page.locator('#printable-thermal-receipt');
    await expect(receiptModal).toBeVisible();
    await expect(receiptModal).toContainText('INV-20261122-0501');

    // Screenshot 3: Receipt Modal with New Sale action
    await page.screenshot({
      path: path.join(screenshotsDir, '03-receipt-modal-new-sale-action.png'),
      fullPage: false
    });

    // Find and click the New Sale action ("معاملة بيع جديدة" / "معاينة بيع جديدة")
    const newSaleActionBtn = page.locator('button:has-text("معاملة بيع جديدة"), [title*="معاينة بيع جديدة"], [aria-label*="معاينة بيع جديدة"]').first();
    await expect(newSaleActionBtn).toBeVisible();
    await newSaleActionBtn.click();

    // -------------------------------------------------------------
    // SCENARIO C: Verify Return to Fresh Active POS Cart
    // -------------------------------------------------------------
    // Receipt modal must close
    await expect(receiptModal).not.toBeVisible();

    // User must remain on the POS page
    await expect(page).toHaveURL(/\/pos/);

    // Active cart area must be displayed immediately
    await expect(emptyCartMsg).toBeVisible();

    // Intermediate price lookup screen must NOT appear
    await expect(intermediateScreen).not.toBeVisible();

    // Cart must be empty
    const cartRowsAfterReset = page.locator('#pos-cart-table tbody tr');
    await expect(cartRowsAfterReset).toHaveCount(0);

    // Screenshot 4: New empty cart ready for next transaction
    await page.screenshot({
      path: path.join(screenshotsDir, '04-pos-new-empty-cart-ready.png'),
      fullPage: false
    });

    // -------------------------------------------------------------
    // SCENARIO D: Add product to new cart to verify immediate readiness
    // -------------------------------------------------------------
    await searchInput.fill('622111000102');
    await searchInput.press('Enter');

    // Second product appears in the fresh new cart
    const newCartRow = page.locator('#pos-cart-table tbody tr').first();
    await expect(newCartRow).toBeVisible();
    await expect(newCartRow).toContainText('عطر مسك روز 50مل');

    // Verify new cart total is 300
    const totalAmount = page.locator('text=300.00').first();
    await expect(totalAmount).toBeVisible();
  });
});
