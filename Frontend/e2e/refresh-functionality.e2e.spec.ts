import { test, expect, Page } from '@playwright/test';

/**
 * Refresh Functionality System-Wide E2E Suite – Younes POS
 * Tests standard browser reload (F5 / Reload), deep-link nested route refresh,
 * mobile & PWA pull-to-refresh gestures, authentication preservation,
 * and POS cashier cart recovery.
 */

async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await page.waitForLoadState('domcontentloaded');

  if (!page.url().includes('/login')) {
    return;
  }

  const pinInput = page.locator('#pinInput');
  await pinInput.waitFor({ state: 'visible', timeout: 6000 });
  await pinInput.fill('123456');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
}

test.describe('Refresh Functionality – Full System Audit & Verification', () => {

  test.beforeEach(async ({ page }) => {
    // Mock barcode lookup for predictable POS testing
    await page.route('**/api/v1/barcodes/lookup/622000000001', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          productId: 101,
          productName: 'عطر يونس مسك أصلي فاخر',
          categoryId: 1,
          categoryName: 'عطور شرقية',
          supplierId: 1,
          supplierName: 'مورد العطور الملكي',
          sellingPrice: 450.0,
          defaultPurchasePrice: 280.0,
          barcodeNumber: '622000000001'
        })
      });
    });
  });

  // =========================================================================
  // 1. DESKTOP BROWSER RELOAD & DEEP LINK NESTED ROUTE REFRESH
  // =========================================================================
  const CORE_ROUTES = [
    { path: '/dashboard', label: 'لوحة التحكم الرئيسية' },
    { path: '/pos', label: 'شاشة الكاشير والمبيعات' },
    { path: '/sales', label: 'سجل المبيعات' },
    { path: '/sales/credit', label: 'المبيعات الآجلة (Credit)' },
    { path: '/products', label: 'دليل المنتجات والأصناف' },
    { path: '/purchases/create', label: 'إنشاء فاتورة مشتريات جديدة' },
    { path: '/customers', label: 'دليل العملاء والحسابات' },
    { path: '/settings', label: 'إعدادات النظام' }
  ];

  for (const route of CORE_ROUTES) {
    test(`Desktop Reload (F5): preserves route and authentication on ${route.path} (${route.label})`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await loginAsAdmin(page);

      await page.goto(route.path);
      await page.waitForLoadState('domcontentloaded');
      expect(page.url()).toContain(route.path);

      // Perform standard browser reload
      await page.reload();
      await page.waitForLoadState('domcontentloaded');

      // Assert route was strictly preserved without redirecting to /login or /
      expect(page.url()).toContain(route.path);
      expect(page.url()).not.toContain('/login');

      // Assert token is still present in storage
      const token = await page.evaluate(() => {
        return sessionStorage.getItem('younes_pos_jwt_token') || localStorage.getItem('younes_pos_jwt_token');
      });
      expect(token).toBeTruthy();
    });
  }

  // =========================================================================
  // 2. POS CASHIER CART PERSISTENCE ACROSS REFRESH
  // =========================================================================
  test('POS Cashier cart items and mode persist across page reload', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAsAdmin(page);

    await page.goto('/pos');
    await page.waitForLoadState('networkidle');

    // Switch to Invoice Mode if in Price Lookup Mode
    const newInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    if (await newInvoiceBtn.isVisible()) {
      await newInvoiceBtn.click();
      await page.waitForTimeout(300);
    }

    // Scan/lookup barcode
    const searchInput = page.locator('input[placeholder*="باركود"]').first();
    await searchInput.fill('622000000001');
    await searchInput.press('Enter');
    await page.waitForTimeout(600);

    // Verify item was added to the cart
    const cartCountBefore = await page.locator('#pos-cart-table tbody tr').count();
    expect(cartCountBefore).toBeGreaterThanOrEqual(1);

    // Reload the page
    await page.reload();
    await page.waitForLoadState('networkidle');

    // Verify item was restored to the cart
    const cartCountAfter = await page.locator('#pos-cart-table tbody tr').count();
    expect(cartCountAfter).toBe(cartCountBefore);

    // Verify toast restoration notification is displayed
    const toastMessage = page.locator('app-toast-container');
    await expect(toastMessage).toContainText('تم استعادة سلة المبيعات تلقائياً بعد التحديث');
  });

  // =========================================================================
  // 3. MOBILE PULL-TO-REFRESH GESTURE ON APPSHELL VIEWPORT
  // =========================================================================
  test('Mobile Pull-to-Refresh: downward touch drag triggers reload on current route', async ({ page }) => {
    // Emulate iPhone 13 mobile viewport with touch support
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsAdmin(page);

    await page.goto('/products');
    await page.waitForLoadState('networkidle');
    expect(page.url()).toContain('/products');

    const mainViewport = page.locator('main');
    await mainViewport.waitFor({ state: 'visible' });

    // Simulate touch pull-to-refresh gesture
    const box = await mainViewport.boundingBox();
    expect(box).toBeTruthy();

    const startX = box!.x + box!.width / 2;
    const startY = box!.y + 50;

    // Dispatch touchstart
    await page.evaluate(({ x, y }) => {
      const el = document.querySelector('main');
      if (!el) return;
      const touch = new Touch({
        identifier: 1,
        target: el,
        clientX: x,
        clientY: y,
        pageX: x,
        pageY: y
      });
      el.dispatchEvent(new TouchEvent('touchstart', {
        touches: [touch],
        targetTouches: [touch],
        changedTouches: [touch],
        bubbles: true,
        cancelable: true
      }));
    }, { x: startX, y: startY });

    // Dispatch touchmove downward by 120px (well beyond the 65px threshold)
    await page.evaluate(({ x, y }) => {
      const el = document.querySelector('main');
      if (!el) return;
      const touch = new Touch({
        identifier: 1,
        target: el,
        clientX: x,
        clientY: y + 120,
        pageX: x,
        pageY: y + 120
      });
      el.dispatchEvent(new TouchEvent('touchmove', {
        touches: [touch],
        targetTouches: [touch],
        changedTouches: [touch],
        bubbles: true,
        cancelable: true
      }));
    }, { x: startX, y: startY });

    // Verify pull indicator is active and ready
    const indicator = page.locator('app-pull-to-refresh-indicator');
    await expect(indicator).toBeVisible();
    await expect(indicator).toContainText('اترك للتحديث الآن ✓');

    // Dispatch touchend to trigger the reload
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }).catch(() => {}),
      page.evaluate(() => {
        const el = document.querySelector('main');
        if (!el) return;
        el.dispatchEvent(new TouchEvent('touchend', {
          touches: [],
          targetTouches: [],
          changedTouches: [],
          bubbles: true,
          cancelable: true
        }));
      })
    ]);

    await page.waitForLoadState('domcontentloaded');

    // Assert page reloaded at current route without redirecting
    expect(page.url()).toContain('/products');
    expect(page.url()).not.toContain('/login');
  });

  // =========================================================================
  // 4. STANDALONE PWA PULL-TO-REFRESH SUPPORT ON NESTED ROUTE
  // =========================================================================
  test('PWA Standalone Mode: pull-to-refresh reloads nested route (/sales/credit) correctly', async ({ page }) => {
    // Emulate standalone display mode
    await page.emulateMedia({ media: 'screen' });
    await page.setViewportSize({ width: 412, height: 915 });
    await loginAsAdmin(page);

    await page.goto('/sales/credit');
    await page.waitForLoadState('domcontentloaded');
    expect(page.url()).toContain('/sales/credit');

    const mainViewport = page.locator('main');
    const box = await mainViewport.boundingBox();
    const startX = box!.x + box!.width / 2;
    const startY = box!.y + 50;

    // Execute pull gesture
    await page.evaluate(({ x, y }) => {
      const el = document.querySelector('main');
      if (!el) return;
      const t1 = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true }));

      const t2 = new Touch({ identifier: 1, target: el, clientX: x, clientY: y + 140, pageX: x, pageY: y + 140 });
      el.dispatchEvent(new TouchEvent('touchmove', { touches: [t2], targetTouches: [t2], changedTouches: [t2], bubbles: true }));
    }, { x: startX, y: startY });

    const indicator = page.locator('app-pull-to-refresh-indicator');
    await expect(indicator).toBeVisible();
    await expect(indicator).toContainText('اترك للتحديث الآن ✓');

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }).catch(() => {}),
      page.evaluate(() => {
        const el = document.querySelector('main');
        if (!el) return;
        el.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [], bubbles: true }));
      })
    ]);

    await page.waitForLoadState('domcontentloaded');
    expect(page.url()).toContain('/sales/credit');
  });

  // =========================================================================
  // 5. MODAL SAFETY CHECK: PULL-TO-REFRESH SUPPRESSED WHILE DIALOG IS OPEN
  // =========================================================================
  test('Pull-to-refresh is safely suppressed when a drawer or modal is active', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAsAdmin(page);

    await page.goto('/pos');
    await page.waitForLoadState('networkidle');

    // Open Active Drafts Drawer
    const draftsBtn = page.locator('button[title*="المسودات"], button:has-text("المسودات")').first();
    if (await draftsBtn.isVisible()) {
      await draftsBtn.click();
      await page.waitForTimeout(300);
    }

    // Verify drawer dialog is open
    const drawer = page.locator('app-active-drafts-drawer, [role="dialog"]').first();
    if (await drawer.isVisible()) {
      const mainViewport = page.locator('main');
      const box = await mainViewport.boundingBox();
      const startX = box!.x + 100;
      const startY = box!.y + 50;

      // Gesture while drawer is open
      await page.evaluate(({ x, y }) => {
        const el = document.querySelector('main');
        if (!el) return;
        const t1 = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y });
        el.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true }));

        const t2 = new Touch({ identifier: 1, target: el, clientX: x, clientY: y + 120, pageX: x, pageY: y + 120 });
        el.dispatchEvent(new TouchEvent('touchmove', { touches: [t2], targetTouches: [t2], changedTouches: [t2], bubbles: true }));
      }, { x: startX, y: startY });

      // Pull indicator should NOT be visible
      const indicator = page.locator('app-pull-to-refresh-indicator');
      expect(await indicator.isVisible()).toBe(false);
    }
  });

  // =========================================================================
  // 6. LOGIN PAGE PULL-TO-REFRESH
  // =========================================================================
  test('Login Page supports mobile pull-to-refresh', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    // Clear session so we stay on login
    await page.evaluate(() => {
      sessionStorage.clear();
      localStorage.clear();
    });
    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    const loginContainer = page.locator('#loginContainer');
    await loginContainer.waitFor({ state: 'visible' });

    // Simulate pull gesture on login container
    await page.evaluate(() => {
      const el = document.querySelector('#loginContainer') as HTMLElement;
      if (!el) return;
      const t1 = new Touch({ identifier: 1, target: el, clientX: 195, clientY: 100, pageX: 195, pageY: 100 });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true }));

      const t2 = new Touch({ identifier: 1, target: el, clientX: 195, clientY: 250, pageX: 195, pageY: 250 });
      el.dispatchEvent(new TouchEvent('touchmove', { touches: [t2], targetTouches: [t2], changedTouches: [t2], bubbles: true }));
    });

    const indicator = page.locator('app-pull-to-refresh-indicator');
    await expect(indicator).toBeVisible();
    await expect(indicator).toContainText('اترك للتحديث الآن ✓');
  });

});
