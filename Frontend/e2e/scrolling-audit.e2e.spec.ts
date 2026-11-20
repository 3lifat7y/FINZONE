import { test, expect } from '@playwright/test';

test.describe('Scrolling Global Audit Across All Younes POS Pages', () => {
  test.beforeEach(async ({ page }) => {
    // Inject valid token into storage so all routes remain authenticated
    await page.addInitScript(() => {
      const mockToken = 'mock-valid-jwt-token-for-operator-session';
      try {
        localStorage.setItem('younes_pos_jwt_token', mockToken);
        sessionStorage.setItem('younes_pos_jwt_token', mockToken);
      } catch (e) {}
    });

    // Mock API routes
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'mock-valid-jwt-token-for-operator-session', expiresInMinutes: 480, role: 'Admin' })
      });
    });

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 1, username: 'admin', role: 'Admin' })
      });
    });

    await page.route('**/api/v1/dashboard/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dateLocal: '2026-11-06',
          totalSalesAmount: 15400,
          totalPaidAmount: 14400,
          totalRemainingAmount: 1000,
          totalInvoicesCount: 22,
          cashPaymentsTotal: 10000,
          electronicWalletPaymentsTotal: 4400,
          todayInvoices: Array.from({ length: 15 }, (_, i) => ({
            id: i + 1,
            invoiceNumber: `INV-${1000 + i}`,
            time: '14:30',
            customerName: 'عميل نقدي',
            totalAmount: 500 + i * 50,
            status: 'Completed'
          })),
          lowStockAlerts: Array.from({ length: 10 }, (_, i) => ({
            productId: i + 1,
            productName: `عطر مسك ${i + 1}`,
            currentStock: 2,
            minimumStockAlert: 5
          }))
        })
      });
    });

    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });
    await page.route('**/api/v1/pos/invoices/today', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.route(/\/api\/v1\/products(\?.*)?$/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: Array.from({ length: 30 }, (_, i) => ({
            id: i + 1,
            name: `عطر يونس الفاخر رقم ${i + 1}`,
            barcodeNumber: `62212345600${i}`,
            sellingPrice: 450 + i * 10,
            defaultPurchasePrice: 300 + i * 10,
            currentStock: 15,
            categoryName: 'عطور شرقية',
            supplierName: 'المورد الرئيسي'
          })),
          totalCount: 30,
          page: 1,
          pageSize: 50
        })
      });
    });

    await page.route(/\/api\/v1\/products\/\d+$/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 1,
          name: 'عطر يونس الفاخر رقم 1',
          barcodeNumber: '622123456001',
          sellingPrice: 450,
          defaultPurchasePrice: 300,
          categoryId: 1,
          categoryName: 'عطور شرقية',
          supplierId: 1,
          supplierName: 'مورد العطور الملكية'
        })
      });
    });

    await page.route(/\/api\/v1\/categories/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, name: 'عطور رجالية' },
          { id: 2, name: 'عطور نسائية' }
        ])
      });
    });

    await page.route(/\/api\/v1\/suppliers/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, name: 'مورد العطور الملكية', phone: '01012345678' }
        ])
      });
    });

    await page.route(/\/api\/v1\/inventory/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: Array.from({ length: 25 }, (_, i) => ({
            productId: i + 1,
            productName: `عطر رقم ${i + 1}`,
            barcodeNumber: `62212345600${i}`,
            currentStock: 20,
            minimumStockAlert: 5
          })),
          totalCount: 25
        })
      });
    });

    await page.route(/\/api\/v1\/purchases/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: Array.from({ length: 20 }, (_, i) => ({
            id: i + 1,
            invoiceNumber: `PUR-2026-${1000 + i}`,
            supplierName: 'مورد العطور الملكية',
            invoiceDate: '2026-11-06T10:00:00',
            totalAmount: 12500,
            status: 'Received'
          })),
          totalCount: 20
        })
      });
    });

    await page.route(/\/api\/v1\/customers/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(Array.from({ length: 20 }, (_, i) => ({
          id: i + 1,
          name: `العميل رقم ${i + 1}`,
          phone: `010000000${i}`,
          outstandingBalance: 500
        })))
      });
    });

    await page.route(/\/api\/v1\/sales/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: Array.from({ length: 25 }, (_, i) => ({
            id: i + 1,
            invoiceNumber: `INV-2026-${2000 + i}`,
            customerName: 'عميل نقدي',
            createdAt: '2026-11-06T12:00:00',
            totalAmount: 850,
            paidAmount: 850,
            remainingAmount: 0,
            status: 'Completed'
          })),
          totalCount: 25
        })
      });
    });

    await page.route(/\/api\/v1\/settings/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          autoLockTimeoutMinutes: 15,
          storeName: 'يونس للعطور ومستحضرات التجميل'
        })
      });
    });
  });

  test('1. Layout & Root audit: app-root block styling, main viewport scrollability, desktop scrollbar', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForSelector('app-dashboard-overview');

    const layout = await page.evaluate(() => {
      const appRoot = document.querySelector('app-root') as HTMLElement;
      const main = document.querySelector('main') as HTMLElement;
      const csRoot = window.getComputedStyle(appRoot);
      const csMain = window.getComputedStyle(main);

      return {
        appRootDisplay: csRoot.display,
        mainOverflowY: csMain.overflowY,
        mainHasScroll: main.scrollHeight > main.clientHeight,
        mainScrollHeight: main.scrollHeight,
        mainClientHeight: main.clientHeight,
        desktopScrollbarWidth: csMain.scrollbarWidth
      };
    });

    console.log('Layout audit:', layout);
    expect(layout.appRootDisplay).toBe('block');
    expect(layout.mainOverflowY).toBe('auto');
    expect(layout.mainHasScroll).toBe(true);
    // On desktop, scrollbar-width should NOT be 'none' on main
    expect(layout.desktopScrollbarWidth).not.toBe('none');
  });

  test('2. Fixed Headers and Sidebars must not block page scrolling (Desktop Wheel & Trackpad)', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForSelector('app-dashboard-overview');

    // Ensure started at top
    await page.evaluate(() => {
      const main = document.querySelector('main');
      if (main) main.scrollTop = 0;
    });

    // Hover mouse over the FIXED HEADER and scroll mouse wheel down
    const header = page.locator('app-header');
    const headerBox = await header.boundingBox();
    expect(headerBox).not.toBeNull();

    await page.mouse.move(headerBox!.x + headerBox!.width / 2, headerBox!.y + headerBox!.height / 2);
    await page.mouse.wheel(0, 150);
    await page.waitForTimeout(300);

    const afterHeaderScroll = await page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0);
    console.log('ScrollTop after wheel over fixed header:', afterHeaderScroll);
    expect(afterHeaderScroll).toBeGreaterThan(0);

    // Reset to top to test sidebar separately
    await page.evaluate(() => {
      const main = document.querySelector('main');
      if (main) main.scrollTop = 0;
    });

    // Hover mouse over the SIDEBAR HEADER / BRAND and scroll mouse wheel down
    const sidebar = page.locator('app-sidebar');
    const sidebarBox = await sidebar.boundingBox();
    console.log('Sidebar bounding box:', sidebarBox);

    const pointInfo = await page.evaluate(({ box }) => {
      const el = document.elementFromPoint(box.x + box.width / 2, box.y + 30);
      return {
        tag: el?.tagName,
        className: el?.className,
        isInsideSidebar: !!el?.closest('app-sidebar')
      };
    }, { box: sidebarBox! });
    console.log('Sidebar hover target element info:', pointInfo);

    await page.mouse.move(sidebarBox!.x + sidebarBox!.width / 2, sidebarBox!.y + 30);
    await page.mouse.wheel(0, 150);
    await page.waitForTimeout(300);

    const afterSidebarScroll = await page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0);
    console.log('ScrollTop after wheel over sidebar:', afterSidebarScroll);
    expect(afterSidebarScroll).toBeGreaterThan(0);
  });

  test('3. Fixed Header Touch: dragging vertically on header scrolls page on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard');
    await page.waitForSelector('app-dashboard-overview');

    const header = page.locator('app-header');
    const headerBox = await header.boundingBox();
    expect(headerBox).not.toBeNull();

    const startX = headerBox!.x + headerBox!.width / 2;
    const startY = headerBox!.y + headerBox!.height / 2;

    // Touch drag up on header to scroll page down
    await page.evaluate(({ sx, sy }) => {
      const headerEl = document.querySelector('app-header');
      if (!headerEl) return;
      const t1 = new Touch({ identifier: 10, target: headerEl, clientX: sx, clientY: sy, pageX: sx, pageY: sy });
      headerEl.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true }));

      const t2 = new Touch({ identifier: 10, target: headerEl, clientX: sx, clientY: sy - 150, pageX: sx, pageY: sy - 150 });
      headerEl.dispatchEvent(new TouchEvent('touchmove', { touches: [t2], targetTouches: [t2], changedTouches: [t2], bubbles: true }));

      headerEl.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [t2], bubbles: true }));
    }, { sx: startX, sy: startY });

    await page.waitForTimeout(300);
    const afterScrollTop = await page.evaluate(() => document.querySelector('main')?.scrollTop ?? 0);
    console.log('Mobile header touch drag scroll top:', afterScrollTop);
    expect(afterScrollTop).toBeGreaterThan(0);
  });

  test('4. Dashboard: scrolls smoothly to the very bottom', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForSelector('app-dashboard-overview');

    const scrollResult = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return {
        scrollTop: main.scrollTop,
        scrollHeight: main.scrollHeight,
        clientHeight: main.clientHeight,
        atBottom: (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20)
      };
    });

    console.log('Dashboard scroll result:', scrollResult);
    expect(scrollResult?.atBottom).toBe(true);
  });

  test('5. POS Cashier Register: scrolls naturally on desktop and mobile viewports', async ({ page }) => {
    // Test on desktop with constrained height (1024x600)
    await page.setViewportSize({ width: 1024, height: 600 });
    await page.goto('/pos');
    await page.waitForSelector('app-pos-cashier-register');

    // Switch to Invoice Mode
    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    await startInvoiceBtn.click();
    await page.waitForTimeout(300);

    const posScrollInfo = await page.evaluate(() => {
      const main = document.querySelector('main') as HTMLElement;
      main.scrollTop = main.scrollHeight;
      return {
        mainScrollTop: main.scrollTop,
        mainScrollHeight: main.scrollHeight,
        mainClientHeight: main.clientHeight,
        atBottom: (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20)
      };
    });

    console.log('POS Invoice Scroll Info (height 600):', posScrollInfo);
    expect(posScrollInfo.atBottom).toBe(true);
    expect(posScrollInfo.mainScrollTop).toBeGreaterThan(0);
  });

  test('6. Products & Product Create: form scrolls completely to bottom submit button', async ({ page }) => {
    await page.goto('/products/create');
    await page.waitForSelector('app-product-create');

    const submitBtn = page.locator('button:has-text("حفظ المنتج في الدليل")');
    await expect(submitBtn).toBeAttached();

    const scrollResult = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return {
        scrollTop: main.scrollTop,
        scrollHeight: main.scrollHeight,
        clientHeight: main.clientHeight,
        atBottom: (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20)
      };
    });

    console.log('Product Create scroll result:', scrollResult);
    expect(scrollResult?.atBottom).toBe(true);
    await expect(submitBtn).toBeInViewport();
  });

  test('7. Product Edit: form scrolls to bottom action buttons', async ({ page }) => {
    await page.goto('/products/1/edit');
    await page.waitForSelector('app-product-edit');

    const submitBtn = page.locator('button:has-text("حفظ التعديلات")');
    await expect(submitBtn).toBeAttached();

    const scrollResult = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return {
        scrollTop: main.scrollTop,
        scrollHeight: main.scrollHeight,
        clientHeight: main.clientHeight,
        atBottom: (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20)
      };
    });

    console.log('Product Edit scroll result:', scrollResult);
    expect(scrollResult?.atBottom).toBe(true);
    await expect(submitBtn).toBeInViewport();
  });

  test('8. Purchases: purchase draft form scrolls completely to bottom action buttons', async ({ page }) => {
    await page.goto('/purchases/create');
    await page.waitForSelector('app-purchase-create-edit-draft');

    const saveDraftBtn = page.locator('button:has-text("حفظ كمسودة")');
    await expect(saveDraftBtn).toBeAttached();

    const scrollResult = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return {
        scrollTop: main.scrollTop,
        scrollHeight: main.scrollHeight,
        clientHeight: main.clientHeight,
        atBottom: (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20)
      };
    });

    console.log('Purchase Create scroll result:', scrollResult);
    expect(scrollResult?.atBottom).toBe(true);
    await expect(saveDraftBtn).toBeInViewport();
  });

  test('9. Inventory & Stock: list scrolls to bottom pagination', async ({ page }) => {
    await page.goto('/inventory');
    await page.waitForSelector('app-inventory-list');

    const scrollResult = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return {
        scrollTop: main.scrollTop,
        scrollHeight: main.scrollHeight,
        clientHeight: main.clientHeight,
        atBottom: (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20)
      };
    });

    console.log('Inventory scroll result:', scrollResult);
    expect(scrollResult?.atBottom).toBe(true);
  });

  test('10. Customers & Suppliers: lists scroll smoothly', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForSelector('app-customers-list');

    const scrollCustomers = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20);
    });
    expect(scrollCustomers).toBe(true);

    await page.goto('/suppliers');
    await page.waitForSelector('app-suppliers-list');

    const scrollSuppliers = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20);
    });
    expect(scrollSuppliers).toBe(true);
  });

  test('11. Sales History & Returns: lists scroll smoothly to bottom', async ({ page }) => {
    await page.goto('/sales');
    await page.waitForSelector('app-sales-history-list');

    const scrollSales = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20);
    });
    expect(scrollSales).toBe(true);

    await page.goto('/returns');
    await page.waitForSelector('app-returns-workflow');

    const scrollReturns = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20);
    });
    expect(scrollReturns).toBe(true);
  });

  test('12. Settings & Change PIN: scroll to bottom without clipping', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForSelector('app-settings-overview');

    const scrollSettings = await page.evaluate(() => {
      const main = document.querySelector('main');
      if (!main) return null;
      main.scrollTop = main.scrollHeight;
      return (main.scrollTop + main.clientHeight) >= (main.scrollHeight - 20);
    });
    expect(scrollSettings).toBe(true);

    await page.goto('/settings/pin');
    await page.waitForSelector('app-change-system-pin');

    const pinBtn = page.locator('button:has-text("حفظ وتحديث رمز PIN المشترك")');
    await expect(pinBtn).toBeAttached();
  });

  test('13. Login: scrolls vertically when screen height is short (Desktop & Mobile)', async ({ page }) => {
    // Clear tokens to test unauthenticated login
    await page.addInitScript(() => {
      localStorage.removeItem('younes_pos_jwt_token');
      sessionStorage.removeItem('younes_pos_jwt_token');
    });

    // Test on short desktop viewport (1024x500)
    await page.setViewportSize({ width: 1024, height: 500 });
    await page.goto('/login');
    await page.waitForSelector('#loginContainer');

    const scrollLogin = await page.evaluate(() => {
      const container = document.querySelector('#loginContainer') as HTMLElement;
      if (!container) return null;
      container.scrollTop = container.scrollHeight;
      return {
        scrollTop: container.scrollTop,
        scrollHeight: container.scrollHeight,
        clientHeight: container.clientHeight,
        canScroll: container.scrollHeight > container.clientHeight,
        atBottom: (container.scrollTop + container.clientHeight) >= (container.scrollHeight - 20)
      };
    });

    console.log('Login short screen scroll result:', scrollLogin);
    expect(scrollLogin?.canScroll).toBe(true);
    expect(scrollLogin?.atBottom).toBe(true);
  });

  test('14. Wide Tables: horizontal scroll exists and functions without breaking vertical scrolling', async ({ page }) => {
    // Narrow viewport (600px) where min-w-[580px] table forces horizontal scroll
    await page.setViewportSize({ width: 600, height: 700 });
    await page.goto('/products');
    await page.waitForSelector('app-products-list');

    const tableScrollInfo = await page.evaluate(() => {
      const tableWrapper = document.querySelector('.overflow-x-auto') as HTMLElement;
      const main = document.querySelector('main') as HTMLElement;
      if (!tableWrapper || !main) return null;

      return {
        tableExists: !!tableWrapper,
        overflowX: window.getComputedStyle(tableWrapper).overflowX,
        mainOverflowY: window.getComputedStyle(main).overflowY
      };
    });

    console.log('Table scroll info:', tableScrollInfo);
    expect(tableScrollInfo?.tableExists).toBe(true);
    expect(tableScrollInfo?.overflowX).toBe('auto');
    expect(tableScrollInfo?.mainOverflowY).toBe('auto');
  });

  test('15. Modals: scroll internally when content exceeds viewport', async ({ page }) => {
    await page.goto('/customers');
    await page.waitForSelector('app-customers-list');

    // Open Add Customer Modal
    const addCustomerBtn = page.locator('button:has-text("تسجيل عميل جديد")').first();
    await addCustomerBtn.click();
    await page.waitForSelector('[role="dialog"]');

    // Verify modal is visible
    const modal = page.locator('[role="dialog"]');
    await expect(modal).toBeVisible();

    // Verify modal panel allows vertical scrolling
    const modalScrollInfo = await page.evaluate(() => {
      const modalPanel = document.querySelector('[role="dialog"] [class*="overflow-y-auto"]') as HTMLElement;
      if (!modalPanel) return null;
      return {
        maxHeight: window.getComputedStyle(modalPanel).maxHeight,
        overflowY: window.getComputedStyle(modalPanel).overflowY
      };
    });

    console.log('Customer Modal scroll info:', modalScrollInfo);
    expect(modalScrollInfo?.overflowY).toBe('auto');
  });
});
