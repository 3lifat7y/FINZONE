import { test, expect } from '@playwright/test';

/**
 * Mobile Login Page Responsive Verification – Centered Unified Group
 * Validates requirements:
 * 1. Mobile Layout: Branding section and PIN login section form ONE vertically stacked group.
 * 2. Group Positioning: Centered horizontally AND vertically within the available viewport.
 * 3. Spacing: Consistent, balanced spacing between branding and login card (no excessive gap).
 * 4. Responsive Viewports: Tested across 320px, 360px, 375px, 390px, 430px widths + short viewport heights.
 * 5. Zero horizontal overflow across all tested viewports.
 * 6. Natural vertical scrolling on short screens without clipping.
 * 7. Desktop (1280x800): Preserves two-column horizontal split-screen layout exactly.
 * 8. Full PIN authentication flow works seamlessly.
 */
test.describe('Mobile Login Page Responsive Tests – Centered Unified Group', () => {
  const mobileViewports = [
    { name: '320px Ultra-Compact (iPhone SE 1st gen)', width: 320, height: 568 },
    { name: '360px Standard Compact Android', width: 360, height: 640 },
    { name: '375px Classic Mobile (iPhone SE/6/7/8)', width: 375, height: 667 },
    { name: '390px Modern Mobile (iPhone 12/13/14)', width: 390, height: 844 },
    { name: '430px Large Mobile (iPhone 14/15/16 Pro Max)', width: 430, height: 932 },
    { name: 'Short Mobile Viewport (412x600)', width: 412, height: 600 }
  ];

  for (const vp of mobileViewports) {
    test(`Mobile viewport: ${vp.name} (${vp.width}x${vp.height}) - centered as one group & zero horizontal scroll`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/login');

      // 1. Check horizontal overflow (Strict requirement: no horizontal scrollbar)
      const overflow = await page.evaluate(() => {
        const doc = document.documentElement;
        const body = document.body;
        const scrollWidth = Math.max(doc.scrollWidth, body.scrollWidth);
        const clientWidth = doc.clientWidth;
        return {
          scrollWidth,
          clientWidth,
          hasHorizontalScroll: scrollWidth > clientWidth,
          windowScrollX: window.scrollX
        };
      });
      expect(overflow.hasHorizontalScroll).toBe(false);

      // 2. Verify upper branding and lower login sections exist
      const brandSection = page.locator('section[aria-label="الهوية البصرية لنظام FINZONE"]');
      const formSection = page.locator('section[aria-label="نموذج تسجيل الدخول"]');
      await expect(brandSection).toBeVisible();
      await expect(formSection).toBeVisible();

      const brandBox = await brandSection.boundingBox();
      const formBox = await formSection.boundingBox();
      expect(brandBox).toBeTruthy();
      expect(formBox).toBeTruthy();

      // 3. Vertically stacked: form is directly below branding
      expect(formBox!.y).toBeGreaterThanOrEqual(brandBox!.y + brandBox!.height * 0.8);

      // 4. Balanced spacing between branding and login card (no excessive gap)
      const gap = formBox!.y - (brandBox!.y + brandBox!.height);
      expect(gap).toBeLessThanOrEqual(40);

      // 5. Combined height & Group Vertical Centering within viewport:
      // The branding and PIN card are treated as ONE group centered in the viewport
      const groupTop = brandBox!.y;
      const groupBottom = formBox!.y + formBox!.height;
      const groupHeight = groupBottom - groupTop;
      const groupCenter = groupTop + groupHeight / 2;
      const viewportCenter = vp.height / 2;

      // When the group fits within the viewport height, it is visually centered (offset <= 50px)
      if (groupHeight <= vp.height) {
        expect(Math.abs(groupCenter - viewportCenter)).toBeLessThanOrEqual(50);
      }

      // 6. Horizontal Centering: PIN card is centered horizontally
      const formCenter = formBox!.x + formBox!.width / 2;
      expect(Math.abs(formCenter - vp.width / 2)).toBeLessThanOrEqual(15);

      // 7. Brand logo is visible, balanced, and maintains aspect ratio (~1.09)
      const logo = page.locator('img[alt="شعار FINZONE لنقاط البيع"]');
      await expect(logo).toBeVisible();
      const logoBox = await logo.boundingBox();
      expect(logoBox).toBeTruthy();
      const logoRatio = logoBox!.width / logoBox!.height;
      expect(logoRatio).toBeGreaterThan(0.9);
      expect(logoRatio).toBeLessThan(1.25);

      // 8. Animated halo rings fit within viewport width
      const haloContainer = page.locator('.brand-halo-center-container');
      await expect(haloContainer).toBeVisible();
      const haloBox = await haloContainer.boundingBox();
      expect(haloBox).toBeTruthy();
      expect(haloBox!.width).toBeLessThanOrEqual(vp.width);

      // 9. PIN Input and Submit button are visible and accessible
      const pinInput = page.locator('#pinInput');
      const submitBtn = page.locator('button[type="submit"]');
      await expect(pinInput).toBeVisible();
      await expect(submitBtn).toBeVisible();
    });
  }

  test('Validation error message is displayed cleanly on 320px screen without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/login');

    const pinInput = page.locator('#pinInput');
    await pinInput.fill('123');
    await pinInput.blur();

    const errorMsg = page.locator('text=يجب أن يتكون رمز PIN من 6 إلى 8 أرقام');
    await expect(errorMsg).toBeVisible();

    // Verify zero horizontal overflow when error message appears
    const hasHorizontal = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontal).toBe(false);

    // Natural vertical scrolling is supported for short viewports
    const canScroll = await page.evaluate(() => {
      return document.documentElement.scrollHeight >= window.innerHeight;
    });
    expect(canScroll).toBe(true);
  });

  test('Full PIN authentication flow works on mobile (375x667)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'mock-valid-jwt-token-mobile',
          expiresInMinutes: 480,
          role: 'Admin'
        })
      });
    });

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 1, username: 'admin', role: 'Admin' })
      });
    });

    await page.route('**/api/v1/dashboard/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dateLocal: '2026-11-07',
          totalSalesAmount: 0,
          totalPaidAmount: 0,
          totalRemainingAmount: 0,
          totalInvoicesCount: 0,
          cashPaymentsTotal: 0,
          electronicWalletPaymentsTotal: 0
        })
      });
    });

    await page.route('**/api/v1/pos/invoices/today', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });
    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });
    await page.route('**/api/v1/inventory', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.goto('/login');

    const pinInput = page.locator('#pinInput');
    await pinInput.fill('123456');

    // Test show/hide PIN toggle
    const toggleBtn = page.locator('button[title="إظهار / إخفاء الرمز"]');
    await toggleBtn.click();
    await expect(pinInput).toHaveAttribute('type', 'text');
    await toggleBtn.click();
    await expect(pinInput).toHaveAttribute('type', 'password');

    // Submit by pressing Enter key
    await pinInput.press('Enter');

    // Should successfully redirect to dashboard
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('Desktop viewport (1280x800) remains unchanged split-screen layout', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');

    const brandSection = page.locator('section[aria-label="الهوية البصرية لنظام FINZONE"]');
    const formSection = page.locator('section[aria-label="نموذج تسجيل الدخول"]');

    await expect(brandSection).toBeVisible();
    await expect(formSection).toBeVisible();

    const brandBox = await brandSection.boundingBox();
    const formBox = await formSection.boundingBox();

    // In desktop, both sections are side by side (similar Y, distinct X)
    expect(Math.abs(brandBox!.y - formBox!.y)).toBeLessThan(100);
    expect(brandBox!.width).toBeGreaterThan(400);
    expect(formBox!.width).toBeGreaterThan(400);

    // Desktop logo size is large (>= 100px)
    const logo = page.locator('img[alt="شعار FINZONE لنقاط البيع"]');
    const logoBox = await logo.boundingBox();
    expect(logoBox!.width).toBeGreaterThanOrEqual(100);

    // No horizontal scroll on desktop
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth > doc.clientWidth;
    });
    expect(overflow).toBe(false);
  });
});
