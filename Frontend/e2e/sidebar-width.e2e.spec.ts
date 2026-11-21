import { test, expect } from '@playwright/test';
import * as path from 'path';

test.describe('Sidebar Width Adjustment Verification', () => {
  const artifactDir = 'C:/Users/5g/.gemini/antigravity/brain/5db1cc28-9e6b-48ec-9d65-8a94c112a82d';

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'mock-valid-jwt-token-for-operator-session',
          expiresInMinutes: 480,
          role: 'Admin'
        })
      });
    });

    await page.route('**/api/v1/dashboard/daily-summary', async (route) => {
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
          electronicWalletPaymentsTotal: 4400
        })
      });
    });

    await page.route('**/api/v1/pos/invoices/today', async (route) => route.fulfill({ status: 200, body: '[]' }));
    await page.route('**/api/v1/pos/drafts', async (route) => route.fulfill({ status: 200, body: '[]' }));
    await page.route('**/api/v1/inventory', async (route) => route.fulfill({ status: 200, body: '[]' }));

    await page.goto('/login');
    const pinInput = page.locator('input[type="password"], input[name="pin"]').first();
    await pinInput.fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('app-dashboard-overview h1').first()).toContainText('لوحة العمليات اليومية');
  });

  test('Desktop XL (1280px): verify expanded sidebar width is 256px and all Arabic labels are fully visible', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const sidebar = page.locator('app-sidebar');
    await expect(sidebar).toBeVisible();

    const aside = sidebar.locator('aside');
    const box = await aside.boundingBox();
    console.log(`Desktop XL Sidebar Width: ${box?.width}px`);
    // Expected: 256px (w-64), reduced by 11.1% from 288px (w-72)
    expect(box?.width).toBe(256);

    // Verify all menu labels are readable, fully visible, not truncated
    const labels = await sidebar.locator('nav a span.truncate').all();
    expect(labels.length).toBeGreaterThan(0);

    for (const label of labels) {
      const text = (await label.textContent())?.trim();
      const metrics = await label.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        isTruncated: el.scrollWidth > el.clientWidth
      }));
      expect(metrics.isTruncated).toBe(false);
      console.log(`  XL Label OK: "${text}" (${metrics.scrollWidth}px / ${metrics.clientWidth}px)`);
    }

    // Verify aside has no horizontal overflow
    const asideOverflow = await aside.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(asideOverflow).toBe(false);

    // Save screenshots
    await sidebar.screenshot({ path: path.join(artifactDir, 'sidebar_desktop_xl_expanded.png') });
    await page.screenshot({ path: path.join(artifactDir, 'dashboard_desktop_xl_expanded.png') });
  });

  test('Desktop LG (1024px): verify expanded sidebar width is 224px and all Arabic labels are fully visible', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const sidebar = page.locator('app-sidebar');
    await expect(sidebar).toBeVisible();

    const aside = sidebar.locator('aside');
    const box = await aside.boundingBox();
    console.log(`Desktop LG Sidebar Width: ${box?.width}px`);
    // Expected: 224px (w-56), reduced by 12.5% from 256px (w-64)
    expect(box?.width).toBe(224);

    // Verify all menu labels are readable, fully visible, not truncated
    const labels = await sidebar.locator('nav a span.truncate').all();
    expect(labels.length).toBeGreaterThan(0);

    for (const label of labels) {
      const text = (await label.textContent())?.trim();
      const metrics = await label.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        isTruncated: el.scrollWidth > el.clientWidth
      }));
      expect(metrics.isTruncated).toBe(false);
      console.log(`  LG Label OK: "${text}" (${metrics.scrollWidth}px / ${metrics.clientWidth}px)`);
    }

    // Verify aside has no horizontal overflow
    const asideOverflow = await aside.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(asideOverflow).toBe(false);

    // Save screenshots
    await sidebar.screenshot({ path: path.join(artifactDir, 'sidebar_desktop_lg_expanded.png') });
    await page.screenshot({ path: path.join(artifactDir, 'dashboard_desktop_lg_expanded.png') });
  });

  test('Desktop: verify collapsed sidebar width is 80px and toggle behavior works properly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const sidebar = page.locator('app-sidebar');
    await expect(sidebar).toBeVisible();

    // Collapse sidebar
    const collapseBtn = sidebar.locator('button[aria-label="طي القائمة الجانبية"]');
    await collapseBtn.click();
    await page.waitForTimeout(500);

    const aside = sidebar.locator('aside');
    const collapsedBox = await aside.boundingBox();
    console.log(`Desktop Collapsed Sidebar Width: ${collapsedBox?.width}px`);
    expect(collapsedBox?.width).toBe(80);

    // Verify brand heading text is hidden
    await expect(sidebar.locator('h1')).toHaveCount(0);

    // Verify centered expand toggle button is visible
    const expandBtn = sidebar.locator('button[aria-label="توسيع القائمة الجانبية"]');
    await expect(expandBtn).toBeVisible();

    // Verify expand button is centered
    const expandBox = await expandBtn.boundingBox();
    if (collapsedBox && expandBox) {
      const asideCenter = collapsedBox.x + collapsedBox.width / 2;
      const btnCenter = expandBox.x + expandBox.width / 2;
      expect(Math.abs(asideCenter - btnCenter)).toBeLessThanOrEqual(5);
    }

    // Save screenshots
    await sidebar.screenshot({ path: path.join(artifactDir, 'sidebar_desktop_collapsed.png') });
    await page.screenshot({ path: path.join(artifactDir, 'dashboard_desktop_collapsed.png') });

    // Expand sidebar again
    await expandBtn.click();
    await page.waitForTimeout(500);

    const reExpandedBox = await aside.boundingBox();
    console.log(`Desktop Re-expanded Sidebar Width: ${reExpandedBox?.width}px`);
    expect(reExpandedBox?.width).toBe(256);
  });

  test('Mobile (390px): verify responsive drawer width and clean display', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);

    // Desktop sidebar hidden on mobile
    const desktopSidebar = page.locator('div.hidden.lg\\:flex app-sidebar');
    await expect(desktopSidebar).not.toBeVisible();

    // Open mobile navigation drawer via header hamburger
    const hamburgerBtn = page.locator('header button').first();
    await hamburgerBtn.click();
    await page.waitForTimeout(500);

    // Mobile drawer should be visible with reduced width (w-64 max-w-[85vw] = 256px)
    const mobileDrawerContainer = page.locator('div[role="dialog"] > div');
    await expect(mobileDrawerContainer).toBeVisible();
    const drawerBox = await mobileDrawerContainer.boundingBox();
    console.log(`Mobile Drawer Width: ${drawerBox?.width}px`);
    expect(drawerBox?.width).toBe(256);

    // Brand "FINZONE" is visible in mobile drawer
    await expect(mobileDrawerContainer.locator('h1')).toContainText('FINZONE');

    // Close button works
    const closeBtn = mobileDrawerContainer.locator('button[aria-label="إغلاق القائمة"]');
    await expect(closeBtn).toBeVisible();

    // Save screenshot
    await page.screenshot({ path: path.join(artifactDir, 'sidebar_mobile_drawer.png') });

    // Close drawer
    await closeBtn.click();
    await page.waitForTimeout(500);
    await expect(mobileDrawerContainer).not.toBeVisible();
  });
});
