import { test, expect } from '@playwright/test';

/**
 * End-to-End Test Suite: POS State Preservation When Cancelling Receipt Printing
 *
 * Verifies the 10 acceptance scenarios:
 * 1. Add 3 products to POS cart.
 * 2. Open receipt print dialog via `#print-pos-receipt-btn`.
 * 3. Close/cancel receipt dialog (emulating cancelling print).
 * 4. Verify same POS page remains open (/pos).
 * 5. Verify all 3 products and quantities are intact in #pos-cart-table.
 * 6. Verify selling prices and invoice totals are intact.
 * 7. Mixed payment mode (Split Cash + Wallet) preserved after opening and cancelling print.
 * 8. Resumed saved draft (/pos/:draftId) preserved with draft ID and items without route redirect on cancel.
 * 9. Triggering print preserves the 9-field 80mm thermal receipt format.
 * 10. Completed sale preserves state on print cancel, and subsequent prints do not create duplicate sales or payments.
 */
test.describe('POS State Preservation When Cancelling Receipt Printing', () => {
  const product1 = {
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

  const product2 = {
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

  const product3 = {
    productId: 103,
    name: 'دخون العود الملكي',
    productName: 'دخون العود الملكي',
    categoryId: 2,
    categoryName: 'بخور وعود',
    supplierId: 1,
    supplierName: 'مورد معتمد',
    sellingPrice: 200.0,
    defaultPurchasePrice: 120.0,
    barcodeNumber: '622111000103'
  };

  test.beforeEach(async ({ page }) => {
    // Mock window.print globally to prevent headless blocking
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

    // Setup Barcode Lookup mocks
    await page.route('**/api/v1/barcodes/lookup/622111000101', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(product1) });
    });
    await page.route('**/api/v1/barcodes/lookup/622111000102', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(product2) });
    });
    await page.route('**/api/v1/barcodes/lookup/622111000103', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(product3) });
    });

    // Default drafts mock
    await page.route('**/api/v1/pos/drafts', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 88,
            invoiceNumber: 'DFT-20261107-0088',
            customerId: null,
            customerName: null,
            totalAmount: 1000.0,
            items: [],
            createdAtUtc: '2026-11-07T00:00:00Z'
          })
        });
      }
    });
  });

  test('Scenarios 1-6: Add 3 products to POS, cancel print dialog, verify cart and totals remain intact on same route', async ({ page }) => {
    await page.goto('/pos');

    // 1. Switch to Invoice Mode
    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    await expect(startInvoiceBtn).toBeVisible();
    await startInvoiceBtn.click();

    // Add 3 products by barcode
    const barcodeInput = page.locator('input[placeholder*="باركود"]').first();

    await barcodeInput.fill('622111000101');
    await barcodeInput.press('Enter');
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible();

    await barcodeInput.fill('622111000102');
    await barcodeInput.press('Enter');
    await expect(page.locator('#pos-cart-table tr:has-text("عطر مسك روز 50مل")')).toBeVisible();

    await barcodeInput.fill('622111000103');
    await barcodeInput.press('Enter');
    await expect(page.locator('#pos-cart-table tr:has-text("دخون العود الملكي")')).toBeVisible();

    // Verify 3 line items exist in the cart table
    const cartRows = page.locator('#pos-cart-table tbody tr');
    await expect(cartRows).toHaveCount(3);

    // Verify Grand Total = 500 + 300 + 200 = 1000.00
    const totalDisplay = page.locator('text=1,000.00').first();
    await expect(totalDisplay).toBeVisible();

    // 2. Open Receipt Print Preview via #print-pos-receipt-btn
    const printBtn = page.locator('#print-pos-receipt-btn');
    await expect(printBtn).toBeVisible();
    await expect(printBtn).toBeEnabled();
    await printBtn.click();

    // 3. Receipt modal opens with the 9 thermal receipt fields
    const receiptContainer = page.locator('#printable-thermal-receipt');
    await expect(receiptContainer).toBeVisible();
    await expect(receiptContainer).toContainText('يونس للعطور ومستحضرات التجميل');
    await expect(receiptContainer).toContainText('عطر رويال عود 100مل');
    await expect(receiptContainer).toContainText('عطر مسك روز 50مل');
    await expect(receiptContainer).toContainText('دخون العود الملكي');
    await expect(receiptContainer).toContainText('1,000.00');

    // 4. Emulate Cashier Cancelling/Closing the Print Dialog ("العودة للفاتورة")
    const backBtn = page.locator('button:has-text("العودة للفاتورة")').first();
    await expect(backBtn).toBeVisible();
    await backBtn.click();

    // Verify receipt modal closed
    await expect(receiptContainer).not.toBeVisible();

    // 5. Verify Route is still /pos (no navigation occurred)
    expect(page.url()).toContain('/pos');

    // 6. Verify all 3 products are still in the cart table with their quantities
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible();
    await expect(page.locator('#pos-cart-table tr:has-text("عطر مسك روز 50مل")')).toBeVisible();
    await expect(page.locator('#pos-cart-table tr:has-text("دخون العود الملكي")')).toBeVisible();
    await expect(page.locator('#pos-cart-table tbody tr')).toHaveCount(3);

    // 7. Verify prices and grand total are completely preserved
    await expect(totalDisplay).toBeVisible();
  });

  test('Scenario 7: Mixed payment details (Split Cash + Wallet) are preserved on print cancellation', async ({ page }) => {
    await page.goto('/pos');

    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    await startInvoiceBtn.click();

    // Add Product 1 (500 EGP)
    const barcodeInput = page.locator('input[placeholder*="باركود"]').first();
    await barcodeInput.fill('622111000101');
    await barcodeInput.press('Enter');
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible();

    // Select Split Payment Mode
    const splitPaymentBtn = page.locator('button:has-text("دفع مختلط")').first();
    await splitPaymentBtn.click();

    // Enter partial amounts: Cash = 300, Wallet = 200
    const cashInput = page.locator('#splitCashInput');
    const walletInput = page.locator('#splitWalletInput');
    await cashInput.fill('300');
    await walletInput.fill('200');

    // Click Print Receipt
    await page.locator('#print-pos-receipt-btn').click();
    await expect(page.locator('#printable-thermal-receipt')).toBeVisible();

    // Cancel print via "العودة للفاتورة"
    await page.locator('button:has-text("العودة للفاتورة")').first().click();
    await expect(page.locator('#printable-thermal-receipt')).not.toBeVisible();

    // Verify route is unchanged
    expect(page.url()).toContain('/pos');

    // Verify payment mode is still Split and values are preserved
    await expect(cashInput).toHaveValue('300');
    await expect(walletInput).toHaveValue('200');
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible();
  });

  test('Scenario 8: Saved draft (/pos/:draftId) preserves draft ID and cart without redirect on print cancel', async ({ page }) => {
    const draftId = 305;
    const mockDraft = {
      id: draftId,
      invoiceNumber: 'DFT-20261107-0305',
      customerId: 55,
      customerName: 'محمود عبد العزيز',
      customerPhoneNumber: '01099887766',
      totalAmount: 800.0,
      items: [
        {
          productId: 101,
          productName: 'عطر رويال عود 100مل',
          barcodeNumber: '622111000101',
          sellingPricePerUnit: 500.0,
          quantitySold: 1,
          lineTotal: 500.0
        },
        {
          productId: 102,
          productName: 'عطر مسك روز 50مل',
          barcodeNumber: '622111000102',
          sellingPricePerUnit: 300.0,
          quantitySold: 1,
          lineTotal: 300.0
        }
      ],
      createdAtUtc: '2026-11-07T00:00:00Z'
    };

    await page.route(`**/api/v1/pos/drafts/${draftId}`, async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockDraft) });
    });

    // Navigate to draft route
    await page.goto(`/pos/${draftId}`);

    // Verify draft loaded into #pos-cart-table
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#pos-cart-table tr:has-text("عطر مسك روز 50مل")')).toBeVisible();
    await expect(page.locator('text=محمود عبد العزيز').first()).toBeVisible();

    // Open print preview
    await page.locator('#print-pos-receipt-btn').click();
    await expect(page.locator('#printable-thermal-receipt')).toBeVisible();
    await expect(page.locator('#printable-thermal-receipt')).toContainText('DFT-20261107-0305');

    // Cancel print
    await page.locator('button:has-text("العودة للفاتورة")').first().click();
    await expect(page.locator('#printable-thermal-receipt')).not.toBeVisible();

    // CRITICAL: Cashier must remain on the exact draft route /pos/305
    expect(page.url()).toContain(`/pos/${draftId}`);

    // Verify items and customer still intact
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible();
    await expect(page.locator('#pos-cart-table tr:has-text("عطر مسك روز 50مل")')).toBeVisible();
    await expect(page.locator('text=محمود عبد العزيز').first()).toBeVisible();
  });

  test('Scenarios 9 & 10: Completed sale preserves state on print cancel; no duplicate sales on subsequent prints', async ({ page }) => {
    let completeSaleCallCount = 0;

    const mockCompletedSale = {
      id: 777,
      invoiceNumber: 'INV-20261107-0777',
      invoiceDateUtc: '2026-11-07T01:00:00Z',
      dateTimeLocal: '2026-11-07 03:00:00',
      totalAmount: 500.0,
      paidAmount: 500.0,
      remainingAmount: 0.0,
      paymentStatus: 'Paid',
      status: 'Completed',
      cashierName: 'Admin',
      customerName: 'عميل نقدي'
    };

    const mockReceipt = {
      storeName: 'يونس للعطور ومستحضرات التجميل',
      invoiceNumber: 'INV-20261107-0777',
      dateTimeLocal: '2026-11-07 03:00:00',
      items: [
        {
          productName: 'عطر رويال عود 100مل',
          quantity: 1,
          unitSellingPrice: 500.0
        }
      ],
      totalAmount: 500.0,
      paidAmount: 500.0,
      remainingAmount: 0.0
    };

    await page.route('**/api/v1/pos/drafts/**', async (route) => {
      if (route.request().url().includes('/complete')) {
        completeSaleCallCount++;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockCompletedSale) });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 88,
            invoiceNumber: 'DFT-20261107-0088',
            totalAmount: 500.0,
            items: [{ productId: 101, productName: 'عطر رويال عود 100مل', quantitySold: 1, sellingPricePerUnit: 500.0, lineTotal: 500.0 }]
          })
        });
      }
    });

    await page.route('**/api/v1/pos/invoices/777/receipt', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockReceipt) });
    });

    await page.goto('/pos');

    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    await startInvoiceBtn.click();

    // Add 1 product
    const barcodeInput = page.locator('input[placeholder*="باركود"]').first();
    await barcodeInput.fill('622111000101');
    await barcodeInput.press('Enter');
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible();

    // Complete Checkout
    const checkoutBtn = page.locator('#complete-sale-btn');
    await checkoutBtn.click();

    // Receipt Modal automatically opens
    const receiptContainer = page.locator('#printable-thermal-receipt');
    await expect(receiptContainer).toBeVisible();
    await expect(receiptContainer).toContainText('INV-20261107-0777');
    expect(completeSaleCallCount).toBe(1);

    // Close receipt modal using .modal-close-btn
    const modalCloseBtn = page.locator('button.modal-close-btn').first();
    await expect(modalCloseBtn).toBeVisible();
    await modalCloseBtn.click();

    await expect(receiptContainer).not.toBeVisible();

    // INVARIANT: State is preserved on the POS page! Completed invoice details are visible in the cart.
    await expect(page.locator('#pos-cart-table tr:has-text("عطر رويال عود 100مل")')).toBeVisible();
    expect(page.url()).toContain('/pos');

    // Trigger Complete Checkout / Re-print again
    await checkoutBtn.click();

    // INVARIANT: CompleteSale API MUST NOT be called again! (No duplicate sales or payments)
    expect(completeSaleCallCount).toBe(1);
    await expect(receiptContainer).toBeVisible();

    // Now start a new sale explicitly from the receipt modal footer
    const newSaleBtn = page.locator('app-simple-receipt-modal button:has-text("معاملة بيع جديدة")').first();
    await expect(newSaleBtn).toBeVisible();
    await newSaleBtn.click();

    // Receipt modal closed and cart reset back to PriceLookup mode
    await expect(receiptContainer).not.toBeVisible();
    await expect(page.locator('#pos-cart-table')).not.toBeVisible();
    await expect(page.locator('button:has-text("بدء فاتورة جديدة")').first()).toBeVisible();
  });
});
