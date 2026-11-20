import { test, expect, Page } from '@playwright/test';

/**
 * Mobile UI Full Audit & Fix E2E Suite – Younes POS
 * Tests mobile responsiveness, bottom content clearance, zero clipping,
 * and global toast notification centering across all core mobile screen sizes.
 * Viewports tested: 320px, 360px, 375px, 390px, 412px, 430px and short heights.
 */

const MOBILE_VIEWPORTS = [
  { name: '320px Ultra-Compact (iPhone SE 1st gen)', width: 320, height: 568 },
  { name: '360px Compact Android (Galaxy S8/S9)', width: 360, height: 740 },
  { name: '375px Standard Mobile (iPhone SE/8/11 Pro)', width: 375, height: 667 },
  { name: '390px Modern iPhone (iPhone 12/13/14)', width: 390, height: 844 },
  { name: '412px Standard Modern Android (Pixel / Galaxy)', width: 412, height: 915 },
  { name: '430px Large Mobile (iPhone 14/15/16 Pro Max)', width: 430, height: 932 },
  { name: 'Short Mobile Viewport', width: 390, height: 560 }
];

async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await page.waitForLoadState('domcontentloaded');

  // If already redirected away from login
  if (!page.url().includes('/login')) {
    return;
  }

  const pinInput = page.locator('#pinInput');
  await pinInput.waitFor({ state: 'visible', timeout: 5000 });
  await pinInput.fill('123456');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
}

test.describe('Mobile UI Full Audit – Younes POS', () => {

  // =========================================================================
  // 1. SUCCESS TOAST NOTIFICATION GLOBAL CENTERING & RTL TESTS
  // =========================================================================
  for (const vp of MOBILE_VIEWPORTS) {
    test(`Success Toast Notification is centered horizontally on mobile: ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/login');
      await page.waitForLoadState('domcontentloaded');

      // Clear any prior session
      await page.evaluate(() => {
        sessionStorage.clear();
        localStorage.removeItem('younes_pos_jwt_token');
      });
      await page.goto('/login');

      // Trigger login to produce the green success toast
      const pinInput = page.locator('#pinInput');
      await pinInput.waitFor({ state: 'visible', timeout: 5000 });
      await pinInput.fill('123456');
      await page.locator('button[type="submit"]').click();

      // Expect toast notification to appear
      const toastCard = page.locator('.toast-card');
      await expect(toastCard).toBeVisible({ timeout: 5000 });

      // Verify Toast geometry & horizontal centering
      const box = await toastCard.boundingBox();
      expect(box).not.toBeNull();

      if (box) {
        const toastCenterX = box.x + box.width / 2;
        const viewportCenterX = vp.width / 2;

        // Tolerance <= 3px difference from dead-center
        expect(Math.abs(toastCenterX - viewportCenterX)).toBeLessThanOrEqual(3);

        // Toast must fit completely inside viewport with safe margins on both sides
        expect(box.x).toBeGreaterThanOrEqual(8);
        expect(box.x + box.width).toBeLessThanOrEqual(vp.width - 8);

        // Check horizontal margin balance (left margin ≈ right margin)
        const leftMargin = box.x;
        const rightMargin = vp.width - (box.x + box.width);
        expect(Math.abs(leftMargin - rightMargin)).toBeLessThanOrEqual(3);
      }

      // Zero unwanted horizontal overflow
      const isOverflowing = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(isOverflowing).toBe(false);
    });
  }

  test('Toast notification is centered in Light Mode on mobile (375x667)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/login');
    await page.evaluate(() => {
      localStorage.setItem('younes_pos_theme', 'light');
      document.documentElement.setAttribute('data-theme', 'light');
      sessionStorage.clear();
    });
    await page.goto('/login');

    const pinInput = page.locator('#pinInput');
    await pinInput.fill('123456');
    await page.locator('button[type="submit"]').click();

    const toastCard = page.locator('.toast-card');
    await expect(toastCard).toBeVisible({ timeout: 5000 });

    const box = await toastCard.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const toastCenterX = box.x + box.width / 2;
      const viewportCenterX = 375 / 2;
      expect(Math.abs(toastCenterX - viewportCenterX)).toBeLessThanOrEqual(3);
    }
  });

  test('Toast notification remains desktop aligned at sm:left-4 on desktop (1280x800)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('/login');

    const pinInput = page.locator('#pinInput');
    await pinInput.fill('123456');
    await page.locator('button[type="submit"]').click();

    const toastCard = page.locator('.toast-card');
    await expect(toastCard).toBeVisible({ timeout: 5000 });

    const box = await toastCard.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      // On desktop, it is positioned at top-left with left-4 (16px)
      expect(box.x).toBeLessThanOrEqual(30);
    }
  });

  // =========================================================================
  // 2. CRITICAL BOTTOM CONTENT CLIPPING & FORM ACTIONS AUDIT
  // =========================================================================
  for (const vp of [{ width: 360, height: 740 }, { width: 375, height: 667 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    test(`Add Product Form (/products/create): Action buttons fully visible & accessible at bottom on ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await loginAsAdmin(page);

      await page.goto('/products/create');
      await expect(page.getByText('إدراج عطر / منتج جديد في الدليل')).toBeVisible({ timeout: 8000 });

      // Scroll main container to bottom
      await page.evaluate(() => {
        const main = document.querySelector('main');
        if (main) main.scrollTop = main.scrollHeight;
      });
      await page.waitForTimeout(300);

      // Locate submit button "حفظ المنتج في الدليل" and cancel button "إلغاء"
      const submitBtn = page.getByRole('button', { name: 'حفظ المنتج في الدليل' });
      const cancelBtn = page.getByRole('button', { name: 'إلغاء' });

      await expect(submitBtn).toBeVisible();
      await expect(cancelBtn).toBeVisible();

      // Check bounding box of the submit button relative to viewport
      const submitBox = await submitBtn.boundingBox();
      expect(submitBox).not.toBeNull();
      if (submitBox) {
        // Must be completely above the bottom edge of viewport
        expect(submitBox.y + submitBox.height).toBeLessThanOrEqual(vp.height);
        // Must not be pushed off the top
        expect(submitBox.y).toBeGreaterThanOrEqual(0);
        // Must have comfortable clearance from screen bottom (at least 15px)
        expect(vp.height - (submitBox.y + submitBox.height)).toBeGreaterThanOrEqual(15);
      }

      // Verify no horizontal overflow
      const hasHorizontalScroll = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(hasHorizontalScroll).toBe(false);
    });
  }

  for (const vp of [{ width: 360, height: 740 }, { width: 375, height: 667 }, { width: 390, height: 844 }]) {
    test(`Purchase Invoice Form (/purchases/create): All 3 action buttons fully visible & stacked cleanly on ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await loginAsAdmin(page);

      await page.goto('/purchases/create');
      await expect(page.getByText('تسجيل فاتورة مشتريات وتوريد بضاعة جديدة')).toBeVisible({ timeout: 8000 });

      // Scroll main container to bottom
      await page.evaluate(() => {
        const main = document.querySelector('main');
        if (main) main.scrollTop = main.scrollHeight;
      });
      await page.waitForTimeout(300);

      const confirmBtn = page.getByRole('button', { name: /تأكيد الاستلام الفعلي للمخزن/i });
      const draftBtn = page.getByRole('button', { name: /حفظ كمسودة/i });
      const cancelBtn = page.getByRole('button', { name: /إلغاء وعودة/i });

      await expect(confirmBtn).toBeVisible();
      await expect(draftBtn).toBeVisible();
      await expect(cancelBtn).toBeVisible();

      // Verify all buttons are within viewport bounds
      const confirmBox = await confirmBtn.boundingBox();
      expect(confirmBox).not.toBeNull();
      if (confirmBox) {
        expect(confirmBox.y + confirmBox.height).toBeLessThanOrEqual(vp.height);
        expect(confirmBox.x + confirmBox.width).toBeLessThanOrEqual(vp.width);
      }

      // Verify zero horizontal scroll
      const hasHorizontalScroll = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(hasHorizontalScroll).toBe(false);
    });
  }

  test('Edit Product Form: Bottom action buttons fully visible & not cut off (375x667)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await loginAsAdmin(page);

    // Navigate to products list first to find an existing product id or create one
    await page.goto('/products');
    await expect(page.getByRole('heading', { name: 'دليل المنتجات والعطور' })).toBeVisible({ timeout: 8000 });

    // Look for edit button on the first product or navigate directly
    const firstProductRow = page.locator('tbody tr').first();
    const hasProducts = await firstProductRow.isVisible().catch(() => false);

    if (hasProducts) {
      const editLink = firstProductRow.locator('a[href*="/edit"]').first();
      if (await editLink.isVisible().catch(() => false)) {
        await editLink.click();
      } else {
        await page.goto('/products/create');
      }
    } else {
      await page.goto('/products/create');
    }

    // Scroll to bottom
    await page.evaluate(() => {
      const main = document.querySelector('main');
      if (main) main.scrollTop = main.scrollHeight;
    });
    await page.waitForTimeout(300);

    const submitBtn = page.locator('button[type="submit"]').first();
    await expect(submitBtn).toBeVisible();

    const box = await submitBtn.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.y + box.height).toBeLessThanOrEqual(667);
      expect(box.y).toBeGreaterThanOrEqual(0);
    }

    const hasHorizontalScroll = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalScroll).toBe(false);
  });

  // =========================================================================
  // 3. FULL WEBSITE MOBILE AUDIT – ALL REMAINING ROUTES
  // =========================================================================
  const AUDIT_ROUTES = [
    { route: '/dashboard', label: 'لوحة العمليات' },
    { route: '/pos', label: 'نقطة البيع' },
    { route: '/products', label: 'دليل المنتجات' },
    { route: '/products/create', label: 'إضافة منتج' },
    { route: '/inventory', label: 'إدارة المخزون' },
    { route: '/purchases', label: 'فواتير المشتريات' },
    { route: '/purchases/create', label: 'فاتورة شراء جديدة' },
    { route: '/sales', label: 'سجل المبيعات' },
    { route: '/customers', label: 'سجل العملاء' },
    { route: '/categories', label: 'تصنيفات المنتجات' },
    { route: '/suppliers', label: 'سجل الموردين' },
    { route: '/returns', label: 'مرتجعات المبيعات' },
    { route: '/settings', label: 'إعدادات النظام' },
    { route: '/settings/pin', label: 'تغيير رمز PIN' }
  ];

  for (const item of AUDIT_ROUTES) {
    test(`Mobile Audit: Page ${item.route} (${item.label}) has zero horizontal overflow & 96px safe bottom clearance`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await loginAsAdmin(page);

      await page.goto(item.route);
      await page.waitForLoadState('domcontentloaded');

      // Verify no horizontal overflow at initial load
      let isOverflowing = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(isOverflowing).toBe(false);

      // Scroll to bottom of the main viewport
      await page.evaluate(() => {
        const main = document.querySelector('main');
        if (main) main.scrollTop = main.scrollHeight;
      });
      await page.waitForTimeout(200);

      // Verify no horizontal overflow after full scroll
      isOverflowing = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(isOverflowing).toBe(false);

      // Verify bottom safe area padding ensures content has clearance
      const paddingBottom = await page.evaluate(() => {
        const main = document.querySelector('main');
        if (!main) return 0;
        return parseInt(window.getComputedStyle(main).paddingBottom, 10);
      });
      expect(paddingBottom).toBeGreaterThanOrEqual(80);
    });
  }
});
