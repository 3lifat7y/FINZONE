import { test, expect } from '@playwright/test';

test.describe('Sales Table Optimization & Invoice Actions Visibility (MONO)', () => {
  const sampleInvoices = [
    {
      id: 101,
      invoiceNumber: 'INV-20261122-000101',
      invoiceDateTimeLocal: '22/11/2026 10:15 ص',
      recordedByUserName: 'أحمد محمود',
      customerName: 'شركة النور للتجارة والتوزيع',
      totalAmount: 3850.00,
      paidAmount: 3850.00,
      remainingAmount: 0.00,
      profit: 950.00,
      hasUndeterminedCost: false,
      paymentStatus: 'Paid'
    },
    {
      id: 102,
      invoiceNumber: 'INV-20261122-000102',
      invoiceDateTimeLocal: '22/11/2026 11:20 ص',
      recordedByUserName: 'سارة إبراهيم',
      customerName: 'محمود عبد الرازق',
      totalAmount: 1800.00,
      paidAmount: 1000.00,
      remainingAmount: 800.00,
      profit: 420.00,
      hasUndeterminedCost: false,
      paymentStatus: 'PartiallyPaid'
    }
  ];

  const sampleReceipt = {
    storeName: 'فرع القاهرة الرئيسي',
    invoiceNumber: 'INV-20261122-000101',
    dateTimeLocal: '22/11/2026 10:15 ص',
    items: [
      {
        productName: 'Royal Oud Parfum 100ml',
        quantity: 2,
        unitSellingPrice: 1925.00
      }
    ],
    totalAmount: 3850.00,
    paidAmount: 3850.00,
    remainingAmount: 0.00
  };

  test.beforeEach(async ({ page }) => {
    // Inject auth & session
    await page.addInitScript(() => {
      sessionStorage.setItem('finzone_pos_jwt_token', 'mock-valid-jwt-token-audit');
      localStorage.setItem('finzone_pos_jwt_token', 'mock-valid-jwt-token-audit');
      sessionStorage.setItem('finzone_pos_theme', 'light');
      localStorage.setItem('finzone_pos_theme', 'light');
      const userInfo = {
        userId: 1,
        fullName: 'مدير النظام',
        username: 'admin',
        role: 'TenantOwner',
        assignedSections: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories'],
        tenantId: 'tenant-audit-001',
        availableStores: [{ id: 1, name: 'فرع القاهرة الرئيسي' }]
      };
      sessionStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
      localStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
    });

    // Handle all api routes in a single unified route handler
    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (method === 'OPTIONS') {
        return route.fulfill({
          status: 200,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': '*'
          }
        });
      }

      if (url.includes('/api/v1/auth/me')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({
            id: 1,
            fullName: 'مدير النظام',
            role: 'TenantOwner',
            permissions: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories']
          })
        });
      }

      if (url.includes('/receipt')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify(sampleReceipt)
        });
      }

      if (url.includes('/api/v1/sales')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({
            totalCount: 2,
            periodTotalAmount: 5650.00,
            periodTotalProfit: 1370.00,
            invoicesWithMissingCostCount: 0,
            hasAnyUndeterminedCost: false,
            invoices: sampleInvoices
          })
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({})
      });
    });
  });

  test('Verification 1 & 2: Remaining Amount and Paid Amount are removed from the desktop table', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');

    const headers = await page.locator('table thead th').allTextContents();

    // Verify Remaining and Paid columns are absent
    expect(headers.some(h => h.includes('المتبقي'))).toBeFalsy();
    expect(headers.some(h => h.includes('المدفوع'))).toBeFalsy();
    expect(headers.some(h => h.includes('ربح الفاتورة'))).toBeFalsy();
  });

  test('Verification 4, 5, 6: Essential invoice info is displayed (Invoice #, Date/Time, Customer, Total, Recorded By)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');

    const headers = await page.locator('table thead th').allTextContents();

    expect(headers.some(h => h.includes('رقم الفاتورة'))).toBeTruthy();
    expect(headers.some(h => h.includes('التاريخ والوقت'))).toBeTruthy();
    expect(headers.some(h => h.includes('سجلت بواسطة'))).toBeTruthy();
    expect(headers.some(h => h.includes('العميل'))).toBeTruthy();
    expect(headers.some(h => h.includes('الإجمالي'))).toBeTruthy();
    expect(headers.some(h => h.includes('الإجراءات'))).toBeTruthy();

    // Verify row contents
    const firstRowText = await page.locator('table tbody tr').first().textContent();
    expect(firstRowText).toContain('INV-20261122-000101');
    expect(firstRowText).toContain('22/11/2026 10:15 ص');
    expect(firstRowText).toContain('أحمد محمود');
    expect(firstRowText).toContain('شركة النور للتجارة والتوزيع');
    expect(firstRowText).toContain('3,850.00');
  });

  test('Verification 7, 8, 9, 10: View Invoice and Print Receipt buttons are visible, accessible, and functional', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');

    // Both buttons exist in the first row
    const viewBtn = page.locator('#view-invoice-btn-101');
    const printBtn = page.locator('#print-receipt-btn-101');

    await expect(viewBtn).toBeVisible();
    await expect(printBtn).toBeVisible();

    // Verify labels
    await expect(viewBtn).toContainText('عرض');
    await expect(printBtn).toContainText('طباعة');

    // Test View Invoice navigation link
    await expect(viewBtn).toHaveAttribute('href', '/sales/101');

    // Test Print Receipt button opens receipt modal
    await printBtn.click();
    await expect(page.locator('text=معاينة إيصال المبيعات (80مم)')).toBeVisible();
    await expect(page.locator('text=INV-20261122-000101').first()).toBeVisible();
  });

  test('Responsive Tablet 1024x768: Essential columns and action buttons remain visible and unclipped', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');

    const viewBtn = page.locator('#view-invoice-btn-101');
    const printBtn = page.locator('#print-receipt-btn-101');

    await expect(viewBtn).toBeVisible();
    await expect(printBtn).toBeVisible();

    // Verify neither is clipped or outside the viewport
    const viewBoundingBox = await viewBtn.boundingBox();
    const printBoundingBox = await printBtn.boundingBox();

    expect(viewBoundingBox).not.toBeNull();
    expect(printBoundingBox).not.toBeNull();
    expect(viewBoundingBox!.x).toBeGreaterThan(0);
    expect(printBoundingBox!.x).toBeGreaterThan(0);
  });

  test('Responsive Mobile 375x812: Compact card view with fully visible action buttons', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');

    // Mobile card view is active
    const mobileCards = page.locator('.block.md\\:hidden .p-4.rounded-xl');
    await expect(mobileCards.first()).toBeVisible();

    // Action buttons inside mobile card
    const detailsBtn = mobileCards.first().locator('a:has-text("عرض التفاصيل")');
    const receiptBtn = mobileCards.first().locator('button:has-text("طباعة الإيصال")');

    await expect(detailsBtn).toBeVisible();
    await expect(receiptBtn).toBeVisible();
  });
});
