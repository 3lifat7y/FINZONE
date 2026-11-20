import { test, expect } from '@playwright/test';

/**
 * End-to-End Test Suite: Invoice Number Search and One-Click Copy Across Younes POS
 *
 * Requirements Verified:
 * 1. Search by complete invoice number in Sales History.
 * 2. Search by partial invoice number in Sales History.
 * 3. Combine invoice search with chronological period filters (Daily, Monthly, Weekly, Custom).
 * 4. Clear search restoring original filtered period results.
 * 5. Informative empty state when no matching invoice is found, with empty state clear button.
 * 6. One-click copy invoice number from Sales History table without row navigation.
 * 7. One-click copy invoice number from Completed Invoice Details screen.
 * 8. One-click copy invoice number from Outstanding Invoices (Credit) list screen.
 * 9. Exact clipboard copy validation.
 * 10. Theme adaptability across Dark Mode and Light Mode with mobile responsiveness.
 */
test.describe('Invoice Number Search and One-Click Copy', () => {
  const mockDailyInvoices = [
    {
      id: 201,
      invoiceNumber: 'INV-20261106-0001',
      invoiceDateTimeLocal: '06/11/2026 10:15 ص',
      customerName: 'محمود عبد الرازق',
      totalAmount: 1500.0,
      paidAmount: 1500.0,
      remainingAmount: 0.0,
      paymentStatus: 'Paid'
    },
    {
      id: 202,
      invoiceNumber: 'INV-20261106-0002',
      invoiceDateTimeLocal: '06/11/2026 11:30 ص',
      customerName: 'سارة إبراهيم',
      totalAmount: 850.0,
      paidAmount: 500.0,
      remainingAmount: 350.0,
      paymentStatus: 'PartiallyPaid'
    },
    {
      id: 203,
      invoiceNumber: 'INV-20261106-0003',
      invoiceDateTimeLocal: '06/11/2026 01:45 م',
      customerName: null,
      totalAmount: 1450.0,
      paidAmount: 1200.0,
      remainingAmount: 250.0,
      paymentStatus: 'PartiallyPaid'
    }
  ];

  const mockMonthlyInvoices = [
    ...mockDailyInvoices,
    {
      id: 198,
      invoiceNumber: 'INV-20261101-0088',
      invoiceDateTimeLocal: '01/11/2026 04:20 م',
      customerName: 'أحمد سعيد',
      totalAmount: 2200.0,
      paidAmount: 2200.0,
      remainingAmount: 0.0,
      paymentStatus: 'Paid'
    }
  ];

  const mockInvoiceDetails = {
    id: 201,
    invoiceNumber: 'INV-20261106-0001',
    invoiceDateTimeLocal: '06/11/2026 10:15 ص',
    customerName: 'محمود عبد الرازق',
    totalAmount: 1500.0,
    paidAmount: 1500.0,
    remainingAmount: 0.0,
    paymentStatus: 'Paid',
    items: [
      {
        productId: 10,
        productName: 'Royal Oud Parfum 100ml',
        quantitySold: 2,
        sellingPricePerUnit: 750.0,
        lineTotal: 1500.0
      }
    ]
  };

  test.beforeEach(async ({ page, context }) => {
    // Grant clipboard read & write permissions
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    // Mock Sales Invoices list endpoint
    await page.route('**/api/v1/sales?*', async (route) => {
      const url = new URL(route.request().url());
      const period = url.searchParams.get('period') || 'daily';
      const searchInv = url.searchParams.get('invoiceNumber');

      let source = period === 'monthly' ? mockMonthlyInvoices : mockDailyInvoices;

      if (searchInv) {
        source = source.filter((inv) =>
          inv.invoiceNumber.toLowerCase().includes(searchInv.toLowerCase())
        );
      }

      const total = source.reduce((sum, i) => sum + i.totalAmount, 0);

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalCount: source.length,
          periodTotalAmount: total,
          invoices: source
        })
      });
    });

    // Mock individual invoice details endpoint
    await page.route('**/api/v1/sales/201/details*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockInvoiceDetails)
      });
    });

    // Mock outstanding sales credit endpoint
    await page.route('**/api/v1/sales/outstanding*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 202,
            invoiceNumber: 'INV-20261106-0002',
            invoiceDateTimeLocal: '06/11/2026 11:30 ص',
            customerName: 'سارة إبراهيم',
            totalAmount: 850.0,
            paidAmount: 500.0,
            remainingAmount: 350.0,
            paymentStatus: 'PartiallyPaid'
          }
        ])
      });
    });

    // Authenticate as Admin
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('Scenario 1: Search by complete invoice number in Sales History', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    // Confirm initial invoices are displayed
    await expect(page.locator('text=INV-20261106-0001')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0002')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0003')).toBeVisible();

    // Type full invoice number in search input
    const searchInput = page.locator('#invoiceNumberSearchInput');
    await expect(searchInput).toBeVisible();
    await searchInput.fill('INV-20261106-0001');

    // Wait for debounced search request (350ms)
    await page.waitForTimeout(600);

    // Verify filtered results
    await expect(page.locator('text=INV-20261106-0001')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0002')).not.toBeVisible();
    await expect(page.locator('text=INV-20261106-0003')).not.toBeVisible();
  });

  test('Scenario 2: Search by partial invoice number in Sales History', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    const searchInput = page.locator('#invoiceNumberSearchInput');
    // Search with partial number "0002"
    await searchInput.fill('0002');
    await page.waitForTimeout(600);

    await expect(page.locator('text=INV-20261106-0002')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0001')).not.toBeVisible();
    await expect(page.locator('text=INV-20261106-0003')).not.toBeVisible();
  });

  test('Scenario 3: Combine invoice search with monthly period filter', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    // Switch to Monthly filter
    const monthlyBtn = page.locator('button:has-text("الشهري")');
    await monthlyBtn.click();
    await page.waitForTimeout(400);

    // Search for the invoice specific to monthly records: "0088"
    const searchInput = page.locator('#invoiceNumberSearchInput');
    await searchInput.fill('0088');
    await page.waitForTimeout(600);

    await expect(page.locator('text=INV-20261101-0088')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0001')).not.toBeVisible();
  });

  test('Scenario 4: Clear search button restores normal filtered results', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    const searchInput = page.locator('#invoiceNumberSearchInput');
    await searchInput.fill('0001');
    await page.waitForTimeout(600);

    await expect(page.locator('text=INV-20261106-0001')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0002')).not.toBeVisible();

    // Click clear button
    const clearBtn = page.locator('#clearInvoiceSearchBtn');
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();
    await page.waitForTimeout(400);

    // Verify all original invoices returned
    await expect(page.locator('text=INV-20261106-0001')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0002')).toBeVisible();
    await expect(page.locator('text=INV-20261106-0003')).toBeVisible();
    await expect(searchInput).toHaveValue('');
  });

  test('Scenario 5: Empty state when no matching invoice is found, with empty state clear button', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    const searchInput = page.locator('#invoiceNumberSearchInput');
    await searchInput.fill('NONEXISTENT-999');
    await page.waitForTimeout(600);

    // Verify empty state text
    await expect(page.locator('text=لا توجد فواتير مبيعات تطابق رقم الفاتورة "NONEXISTENT-999"')).toBeVisible();

    // Click empty state clear button
    const emptyClearBtn = page.locator('#emptyStateClearSearchBtn');
    await expect(emptyClearBtn).toBeVisible();
    await emptyClearBtn.click();
    await page.waitForTimeout(400);

    // Verify invoices restored
    await expect(page.locator('text=INV-20261106-0001')).toBeVisible();
  });

  test('Scenario 6: One-click copy invoice number from Sales History without row navigation', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    // Locate the copy button next to the first invoice
    const firstRow = page.locator('table tbody tr').first();
    const copyBtn = firstRow.locator('.copy-invoice-btn');
    await expect(copyBtn).toBeVisible();

    // Click copy button
    await copyBtn.click();

    // Verify toast notification appears
    await expect(page.locator('text=تم نسخ رقم الفاتورة')).toBeVisible();

    // Verify button transitioned to copied checkmark state
    await expect(copyBtn).toHaveAttribute('aria-label', 'تم نسخ رقم الفاتورة');

    // Verify page remained on /sales (did not navigate away)
    expect(page.url()).toContain('/sales');
    expect(page.url()).not.toContain('/sales/201');

    // Verify clipboard content
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toBe('INV-20261106-0001');
  });

  test('Scenario 7: One-click copy invoice number from Invoice Details screen', async ({ page }) => {
    await page.goto('/sales/201');
    await expect(page.getByText('تفاصيل فاتورة المبيعات')).toBeVisible();

    // Verify invoice number in header
    await expect(page.locator('text=INV-20261106-0001')).toBeVisible();

    const copyBtn = page.locator('app-copy-invoice-button button');
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    await expect(page.locator('text=تم نسخ رقم الفاتورة')).toBeVisible();

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toBe('INV-20261106-0001');
  });

  test('Scenario 8: One-click copy invoice number from Outstanding Invoices list', async ({ page }) => {
    await page.goto('/sales/credit');
    await expect(page.getByRole('heading', { name: 'آجل المبيعات والفواتير غير المسددة' })).toBeVisible();

    await expect(page.locator('text=INV-20261106-0002')).toBeVisible();

    const copyBtn = page.locator('.copy-invoice-btn').first();
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    await expect(page.locator('text=تم نسخ رقم الفاتورة')).toBeVisible();

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toBe('INV-20261106-0002');
  });

  test('Scenario 9: Exact value copied without surrounding whitespace or IDs', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    const secondRow = page.locator('table tbody tr').nth(1);
    const copyBtn = secondRow.locator('.copy-invoice-btn');
    await copyBtn.click();

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    // Must match exact string without "رقم الفاتورة" or whitespace
    expect(clipboardText).toBe('INV-20261106-0002');
  });

  test('Scenario 10: Verify Copy button in Dark Mode and Light Mode with mobile responsiveness', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();

    // Test Dark Mode
    const copyBtn = page.locator('.copy-invoice-btn').first();
    await expect(copyBtn).toBeVisible();

    // Toggle Light Mode via document attribute
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
    });

    await expect(copyBtn).toBeVisible();

    // Switch to Mobile Viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toBe('INV-20261106-0001');
  });
});
