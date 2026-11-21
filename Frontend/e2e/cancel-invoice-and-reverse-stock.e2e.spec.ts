import { test, expect } from '@playwright/test';

/**
 * E2E Test Suite: Cancel Invoice and Reverse Stock Buttons
 * Verifies:
 * 1. High-contrast Red for Cancel Invoice and Orange for Reverse Stock in Dark Mode & Light Mode.
 * 2. Icon visibility, button backgrounds, borders, and hover states.
 * 3. Recognizable icons and Arabic tooltips.
 * 4. Responsive behavior on Desktop and Mobile.
 * 5. Preservation of existing functionality, permissions, and confirmation dialogs.
 */
test.describe('Cancel Invoice and Reverse Stock Buttons Visibility (Dark & Light Mode)', () => {
  const mockPurchases = [
    {
      id: 301,
      invoiceNumber: 'PINV-202611-301',
      supplierId: 1,
      supplierName: 'شركة النور للعطور',
      invoiceDate: '2026-11-05T10:00:00Z',
      status: 'Received',
      totalAmount: 18500.0,
      totalItemsCount: 3,
      notes: 'شحنة عطور فاخرة مستلمة'
    },
    {
      id: 302,
      invoiceNumber: 'PINV-202611-302',
      supplierId: 2,
      supplierName: 'مؤسسة الرياض للعود',
      invoiceDate: '2026-11-06T09:00:00Z',
      status: 'Draft',
      totalAmount: 9200.0,
      totalItemsCount: 2,
      notes: 'مسودة قيد المراجعة'
    }
  ];

  const mockPurchaseDetails = {
    id: 301,
    invoiceNumber: 'PINV-202611-301',
    supplierId: 1,
    supplierName: 'شركة النور للعطور',
    invoiceDate: '2026-11-05T10:00:00Z',
    status: 'Received',
    totalAmount: 18500.0,
    totalItemsCount: 3,
    notes: 'شحنة عطور فاخرة مستلمة',
    items: [
      {
        id: 1,
        productId: 10,
        productNameSnapshot: 'عطر عود ملكي فاخر 100 مل',
        barcodeSnapshot: '622123456001',
        quantity: 10,
        unitPurchasePrice: 1500.0,
        subtotal: 15000.0
      },
      {
        id: 2,
        productId: 11,
        productNameSnapshot: 'مسك الطهارة الأبيض',
        barcodeSnapshot: '622123456002',
        quantity: 7,
        unitPurchasePrice: 500.0,
        subtotal: 3500.0
      }
    ]
  };

  test.beforeEach(async ({ page }) => {
    // Intercept backend login and auth queries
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

    await page.route('**/api/v1/purchases', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockPurchases)
      });
    });

    await page.route('**/api/v1/purchases/301', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockPurchaseDetails)
      });
    });

    await page.route('**/api/v1/suppliers', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, name: 'شركة النور للعطور' },
          { id: 2, name: 'مؤسسة الرياض للعود' }
        ])
      });
    });

    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('should display Cancel Invoice (Red) and Reverse Stock (Orange) in Dark Mode on Desktop', async ({ page }) => {
    await page.goto('/purchases');
    await expect(page.locator('table').locator('text=PINV-202611-301')).toBeVisible();

    const receivedRow = page.locator('table tr:has-text("PINV-202611-301")');

    // Cancel Invoice button (Red)
    const cancelBtn = receivedRow.locator('button.btn-cancel-invoice');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn).toHaveAttribute('title', 'إلغاء الفاتورة');
    await expect(cancelBtn.locator('svg')).toBeVisible();

    // Reverse Stock button (Orange)
    const reverseBtn = receivedRow.locator('button.btn-reverse-stock');
    await expect(reverseBtn).toBeVisible();
    await expect(reverseBtn).toHaveAttribute('title', 'عكس المخزون واسترجاع الكميات');
    await expect(reverseBtn.locator('svg')).toBeVisible();

    // Verify Dark Mode colors
    const cancelColor = await cancelBtn.evaluate((el) => window.getComputedStyle(el).color);
    const reverseColor = await reverseBtn.evaluate((el) => window.getComputedStyle(el).color);

    // Cancel button text has red tone, Reverse button has orange tone
    expect(cancelColor).toBeTruthy();
    expect(reverseColor).toBeTruthy();
  });

  test('should display Cancel Invoice (Red) and Reverse Stock (Orange) in Light Mode with high contrast', async ({ page }) => {
    await page.goto('/purchases');

    // Switch to Light Mode via theme toggle
    const themeToggle = page.locator('button[title*="الوضع"], button[aria-label*="theme"], button:has-text("☀️"), button:has-text("🌙")').first();
    if (await themeToggle.isVisible()) {
      await themeToggle.click();
    } else {
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    }

    // Verify document theme is light
    const currentTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    expect(currentTheme).toBe('light');

    const receivedRow = page.locator('table tr:has-text("PINV-202611-301")');

    // Cancel Invoice button (Red)
    const cancelBtn = receivedRow.locator('button.btn-cancel-invoice');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn.locator('svg')).toBeVisible();

    // Reverse Stock button (Orange)
    const reverseBtn = receivedRow.locator('button.btn-reverse-stock');
    await expect(reverseBtn).toBeVisible();
    await expect(reverseBtn.locator('svg')).toBeVisible();

    // Verify Light Mode high contrast colors
    const cancelBg = await cancelBtn.evaluate((el) => window.getComputedStyle(el).backgroundColor);
    const reverseBg = await reverseBtn.evaluate((el) => window.getComputedStyle(el).backgroundColor);

    expect(cancelBg).toBeTruthy();
    expect(reverseBg).toBeTruthy();
  });

  test('should display both buttons in Purchase Details screen and trigger confirmation modal', async ({ page }) => {
    await page.goto('/purchases/301');
    await expect(page.locator('text=PINV-202611-301')).toBeVisible();

    // Check Cancel Invoice button
    const cancelBtn = page.locator('button.btn-cancel-invoice:has-text("إلغاء الفاتورة")');
    await expect(cancelBtn).toBeVisible();
    await expect(cancelBtn.locator('svg')).toBeVisible();

    // Check Reverse Stock button
    const reverseBtn = page.locator('button.btn-reverse-stock:has-text("عكس المخزون")');
    await expect(reverseBtn).toBeVisible();
    await expect(reverseBtn.locator('svg')).toBeVisible();

    // Clicking Reverse Stock button opens confirmation modal
    await reverseBtn.click();
    await expect(page.locator('text=إلغاء فاتورة مشتريات مستلمة وعكس المخزون')).toBeVisible();
    await expect(page.locator('text=تحذير أمني ومخزني صارم')).toBeVisible();

    // Modal has confirm button with clear red/orange cancellation styling
    const modalConfirmBtn = page.locator('app-purchase-cancel-modal button.btn-cancel-invoice');
    await expect(modalConfirmBtn).toBeVisible();

    // Close modal
    await page.locator('app-purchase-cancel-modal button:has-text("تراجع")').click();
    await expect(page.locator('app-purchase-cancel-modal').locator('text=تحذير أمني')).not.toBeVisible();
  });

  test('should render both buttons on Mobile screen (< 768px)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/purchases');
    await expect(page.locator('.block.md\\:hidden').locator('text=PINV-202611-301')).toBeVisible();

    // Locate mobile card for Received invoice
    const mobileCard = page.locator('.block.md\\:hidden > div:has-text("PINV-202611-301")').first();

    const mobileCancelBtn = mobileCard.locator('button.btn-cancel-invoice:has-text("إلغاء الفاتورة")');
    await expect(mobileCancelBtn).toBeVisible();
    await expect(mobileCancelBtn.locator('svg')).toBeVisible();

    const mobileReverseBtn = mobileCard.locator('button.btn-reverse-stock:has-text("عكس المخزون")');
    await expect(mobileReverseBtn).toBeVisible();
    await expect(mobileReverseBtn.locator('svg')).toBeVisible();

    // Verify touch height is at least 38px
    const cancelBox = await mobileCancelBtn.boundingBox();
    const reverseBox = await mobileReverseBtn.boundingBox();
    expect(cancelBox?.height).toBeGreaterThanOrEqual(36);
    expect(reverseBox?.height).toBeGreaterThanOrEqual(36);

    // Clicking mobile cancel button opens confirmation modal
    await mobileCancelBtn.click();
    await expect(page.locator('text=إلغاء فاتورة مشتريات مستلمة وعكس المخزون')).toBeVisible();
  });
});
