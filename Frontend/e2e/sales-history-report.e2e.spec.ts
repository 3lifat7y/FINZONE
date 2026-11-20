import { test, expect } from '@playwright/test';

/**
 * End-to-End Test Suite: Sales History Printable Sales & Profit Financial Report (DEC-08)
 *
 * Requirements Tested:
 * 1. Prominent "طباعة سجل المبيعات" button in Sales History page header.
 * 2. Strict Period Filtering (Daily, Weekly, Monthly, Custom Range) with dynamic synchronization.
 * 3. 4 Key Financial Summary Cards:
 *    - Total Sales (إجمالي المبيعات)
 *    - Total Collected (إجمالي المبالغ المحصلة)
 *    - Total Outstanding (المتبقي الآجل)
 *    - Total Profit (إجمالي الأرباح)
 * 4. Profit Calculation: Profit = (Selling Price - Unit Purchase Cost) * Quantity.
 * 5. Historical Purchase Cost Integrity: Invoices without cost snapshot are flagged as "غير محدد*"
 *    and excluded from total profit with an accounting disclosure notice.
 * 6. Returns & Refunds Accounting: Net quantities and net invoice totals reflect returns.
 * 7. Multi-page A4 Isolated Printing: Table headers, page-break avoidance, branding ("يونس للعطور ومستحضرات التجميل").
 */
test.describe('Sales History – Printable Sales and Profit Report', () => {
  const mockDailyReport = {
    period: 'daily',
    periodLabel: 'اليومي: 2026-11-06',
    startDateCairo: '06/11/2026',
    endDateCairo: '06/11/2026',
    generatedAtCairo: '06/11/2026 03:00:00 م',
    totalSalesAmount: 3800.0,
    totalCollectedAmount: 3200.0,
    totalOutstandingAmount: 600.0,
    totalProfit: 1250.0,
    totalInvoicesCount: 3,
    totalItemsCount: 5,
    totalUnitsSold: 5,
    invoicesWithMissingCostCount: 1,
    hasAnyUndeterminedCost: true,
    profitStatusMessage: 'تنبيه الشفافية المحاسبية: يوجد 1 فاتورة تفتقر لسعر التكلفة التاريخي.',
    invoices: [
      {
        id: 201,
        invoiceNumber: 'INV-20261106-0001',
        invoiceDateTimeLocal: '06/11/2026 10:15 ص',
        customerName: 'محمود عبد الرازق',
        itemsCount: 1,
        totalQuantitySold: 2,
        totalQuantityReturned: 0,
        netQuantitySold: 2,
        invoiceTotal: 1500.0,
        paidAmount: 1500.0,
        remainingAmount: 0.0,
        paymentStatus: 'Paid',
        profit: 600.0, // (750 - 450) * 2 = 600
        hasUndeterminedCost: false,
        hasReturns: false,
        totalRefundAmount: 0.0,
        items: [
          {
            productId: 10,
            productName: 'Royal Oud Parfum 100ml',
            quantitySold: 2,
            quantityReturned: 0,
            netQuantity: 2,
            sellingPricePerUnit: 750.0,
            unitPurchaseCost: 450.0,
            lineTotal: 1500.0,
            lineProfit: 600.0,
            hasUndeterminedCost: false
          }
        ]
      },
      {
        id: 202,
        invoiceNumber: 'INV-20261106-0002',
        invoiceDateTimeLocal: '06/11/2026 11:45 ص',
        customerName: 'فاطمة الزهراء',
        itemsCount: 1,
        totalQuantitySold: 2,
        totalQuantityReturned: 0,
        netQuantitySold: 2,
        invoiceTotal: 1300.0,
        paidAmount: 1000.0,
        remainingAmount: 300.0,
        paymentStatus: 'PartiallyPaid',
        profit: 650.0, // (650 - 325) * 2 = 650
        hasUndeterminedCost: false,
        hasReturns: false,
        totalRefundAmount: 0.0,
        items: [
          {
            productId: 11,
            productName: 'Silk Rose Mist 150ml',
            quantitySold: 2,
            quantityReturned: 0,
            netQuantity: 2,
            sellingPricePerUnit: 650.0,
            unitPurchaseCost: 325.0,
            lineTotal: 1300.0,
            lineProfit: 650.0,
            hasUndeterminedCost: false
          }
        ]
      },
      {
        id: 203,
        invoiceNumber: 'INV-20261106-0003',
        invoiceDateTimeLocal: '06/11/2026 01:20 م',
        customerName: null,
        itemsCount: 1,
        totalQuantitySold: 1,
        totalQuantityReturned: 0,
        netQuantitySold: 1,
        invoiceTotal: 1000.0,
        paidAmount: 700.0,
        remainingAmount: 300.0,
        paymentStatus: 'PartiallyPaid',
        profit: null, // Undetermined cost
        hasUndeterminedCost: true,
        hasReturns: false,
        totalRefundAmount: 0.0,
        items: [
          {
            productId: 12,
            productName: 'Legacy Vintage Musk',
            quantitySold: 1,
            quantityReturned: 0,
            netQuantity: 1,
            sellingPricePerUnit: 1000.0,
            unitPurchaseCost: null,
            lineTotal: 1000.0,
            lineProfit: null,
            hasUndeterminedCost: true
          }
        ]
      }
    ]
  };

  const mockWeeklyReport = {
    ...mockDailyReport,
    period: 'weekly',
    periodLabel: 'الأسبوعي: من 2026-11-01 إلى 2026-11-07',
    totalSalesAmount: 24500.0,
    totalCollectedAmount: 21000.0,
    totalOutstandingAmount: 3500.0,
    totalProfit: 8900.0,
    totalInvoicesCount: 18
  };

  const mockMonthlyReport = {
    ...mockDailyReport,
    period: 'monthly',
    periodLabel: 'الشهري: نوفمبر 2026',
    totalSalesAmount: 98000.0,
    totalCollectedAmount: 85000.0,
    totalOutstandingAmount: 13000.0,
    totalProfit: 35400.0,
    totalInvoicesCount: 72
  };

  test.beforeEach(async ({ page }) => {
    // Authenticate
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    // Mock Sales Invoices list endpoint for Sales History page
    await page.route('**/api/v1/sales?*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalCount: 3,
          periodTotalAmount: 3800.0,
          invoices: [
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
              invoiceDateTimeLocal: '06/11/2026 11:45 ص',
              customerName: 'فاطمة الزهراء',
              totalAmount: 1300.0,
              paidAmount: 1000.0,
              remainingAmount: 300.0,
              paymentStatus: 'PartiallyPaid'
            },
            {
              id: 203,
              invoiceNumber: 'INV-20261106-0003',
              invoiceDateTimeLocal: '06/11/2026 01:20 م',
              customerName: null,
              totalAmount: 1000.0,
              paidAmount: 700.0,
              remainingAmount: 300.0,
              paymentStatus: 'PartiallyPaid'
            }
          ]
        })
      });
    });

    // Mock Sales Report API endpoint
    await page.route('**/api/v1/sales/report?*', async (route) => {
      const url = new URL(route.request().url());
      const period = url.searchParams.get('period');

      if (period === 'weekly') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockWeeklyReport)
        });
      } else if (period === 'monthly') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockMonthlyReport)
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockDailyReport)
        });
      }
    });

    // Navigate to Sales History page
    await page.goto('/sales');
    await expect(page.getByRole('heading', { name: 'سجل المبيعات والتدقيق الزمني' })).toBeVisible();
  });

  test('Scenario 1: Prominently renders "طباعة سجل المبيعات" button and opens A4 report modal', async ({ page }) => {
    const printBtn = page.locator('#print-sales-history-report-btn');
    await expect(printBtn).toBeVisible();
    await expect(printBtn).toContainText('طباعة سجل المبيعات');

    // Click print button
    await printBtn.click();

    // Verify modal is open and visible
    await expect(page.locator('#sales-report-screen-preview')).toBeVisible();
    await expect(page.getByText('تقرير سجل المبيعات والأرباح المعتمد (A4)')).toBeVisible();
  });

  test('Scenario 2: Displays Younes Perfumes & Cosmetics branding, date, and Cairo metadata', async ({ page }) => {
    await page.locator('#print-sales-history-report-btn').click();

    const modal = page.locator('app-sales-report-print-modal');
    await expect(modal).toContainText('يونس للعطور ومستحضرات التجميل');
    await expect(modal).toContainText('تقرير سجل المبيعات والأرباح');
    await expect(modal).toContainText('اليومي: 2026-11-06');
    await expect(modal).toContainText('بتوقيت القاهرة');
  });

  test('Scenario 3: Displays all 4 Financial Summary cards correctly with exact figures', async ({ page }) => {
    await page.locator('#print-sales-history-report-btn').click();

    const modal = page.locator('app-sales-report-print-modal');

    // 1. Total Sales
    await expect(modal).toContainText('إجمالي المبيعات');
    await expect(modal).toContainText('3,800.00');

    // 2. Total Collected
    await expect(modal).toContainText('إجمالي المحصل');
    await expect(modal).toContainText('3,200.00');

    // 3. Total Outstanding
    await expect(modal).toContainText('المتبقي الآجل');
    await expect(modal).toContainText('600.00');

    // 4. Total Profit
    await expect(modal).toContainText('إجمالي الأرباح');
    await expect(modal).toContainText('1,250.00');
  });

  test('Scenario 4: Validates historical profit calculation and transparent undetermined cost handling', async ({ page }) => {
    await page.locator('#print-sales-history-report-btn').click();

    const modal = page.locator('app-sales-report-print-modal');

    // Invoices with verified frozen purchase cost
    await expect(modal).toContainText('INV-20261106-0001');
    await expect(modal).toContainText('600.00'); // 600 EGP profit

    await expect(modal).toContainText('INV-20261106-0002');
    await expect(modal).toContainText('650.00'); // 650 EGP profit

    // Invoice with missing cost snapshot flagged with asterisk without guessing
    await expect(modal).toContainText('INV-20261106-0003');
    await expect(modal).toContainText('غير محدد*');

    // Notice banner for financial transparency
    await expect(modal).toContainText('تنبيه الشفافية المحاسبية');
    await expect(modal).toContainText('يوجد 1 فاتورة تفتقر لسعر التكلفة التاريخي');
  });

  test('Scenario 5: Switching period filters updates report and financial totals dynamically', async ({ page }) => {
    // 1. Open report modal in daily mode
    await page.locator('#print-sales-history-report-btn').click();
    const modal = page.locator('app-sales-report-print-modal');
    await expect(modal).toContainText('3,800.00');
    await expect(modal).toContainText('اليومي: 2026-11-06');

    // Close modal
    await modal.locator('button:has-text("إغلاق")').click();

    // 2. Switch to Weekly filter on page
    await page.locator('button:has-text("الأسبوعي (Weekly)")').click();
    await page.locator('#print-sales-history-report-btn').click();
    await expect(modal).toContainText('الأسبوعي: من 2026-11-01 إلى 2026-11-07');
    await expect(modal).toContainText('24,500.00');
    await expect(modal).toContainText('8,900.00');

    // Close modal
    await modal.locator('button:has-text("إغلاق")').click();

    // 3. Switch to Monthly filter on page
    await page.locator('button:has-text("الشهري (Monthly)")').click();
    await page.locator('#print-sales-history-report-btn').click();
    await expect(modal).toContainText('الشهري: نوفمبر 2026');
    await expect(modal).toContainText('98,000.00');
    await expect(modal).toContainText('35,400.00');

    // 4. Test in-modal refresh button
    const refreshBtn = modal.locator('button:has-text("🔄 تحديث")');
    await expect(refreshBtn).toBeVisible();
    await refreshBtn.click();
    await expect(modal).toContainText('98,000.00');
  });

  test('Scenario 6: Triggers A4 print action, sets print isolation class, and targets isolated container', async ({ page }) => {
    await page.locator('#print-sales-history-report-btn').click();

    // Verify isolated print container exists in DOM with multi-page table rules
    const isolatedContainer = page.locator('#sales-history-report-isolated-container');
    await expect(isolatedContainer).toBeAttached();

    // Verify print container has store header and signatures
    await expect(isolatedContainer).toContainText('يونس للعطور ومستحضرات التجميل');
    await expect(isolatedContainer).toContainText('توقيع الكاشير / المسؤول');
    await expect(isolatedContainer).toContainText('اعتماد إدارة المتجر');

    // Spy on window.print
    let printCalled = false;
    await page.exposeFunction('onBeforePrintHook', () => {
      printCalled = true;
    });

    await page.evaluate(() => {
      window.print = () => {
        (window as any).onBeforePrintHook();
      };
    });

    // Click print report button
    const printA4Btn = page.locator('#confirm-print-sales-history-btn');
    await expect(printA4Btn).toBeVisible();
    await printA4Btn.click();

    // Wait for print trigger and class application
    await page.waitForTimeout(300);

    const hasPrintClass = await page.evaluate(() => {
      return document.body.classList.contains('printing-sales-history-report');
    });

    expect(hasPrintClass).toBe(true);
  });
});
