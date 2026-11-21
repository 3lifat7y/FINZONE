import { test, expect } from '@playwright/test';
import * as path from 'path';

test.describe('Sidebar Visual & Responsive Verification', () => {
  const artifactDir = 'C:/Users/5g/.gemini/antigravity/brain/bc3e3ef9-8b01-4c07-b2d7-86990a1a1c13';

  test.beforeEach(async ({ page }) => {
    // Mock login endpoint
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

    // Mock dashboard APIs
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

    await page.route('**/api/v1/pos/invoices/today', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.route('**/api/v1/inventory', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.goto('/login');
    const pinInput = page.locator('input[type="password"], input[name="pin"]').first();
    await pinInput.fill('123456');

    const submitBtn = page.locator('button[type="submit"]');
    await submitBtn.click();

    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('app-dashboard-overview h1').first()).toContainText('لوحة العمليات اليومية');
  });

  test('should completely omit perfume image and let navigation use available vertical space', async ({ page }) => {
    const sidebar = page.locator('app-sidebar');
    await expect(sidebar).toBeVisible();

    // Verify brand heading "FINZONE" is visible and readable
    const brandHeading = sidebar.locator('h1').first();
    await expect(brandHeading).toBeVisible();
    await expect(brandHeading).toContainText('FINZONE');

    // Verify collapse button is present
    const collapseBtn = sidebar.locator('button[aria-label="طي القائمة الجانبية"]');
    await expect(collapseBtn).toBeVisible();

    // Verify perfume showcase does NOT exist
    const showcase = sidebar.locator('app-perfume-showcase');
    await expect(showcase).toHaveCount(0);

    const perfumeImg = sidebar.locator('img[src*="perfume"]');
    await expect(perfumeImg).toHaveCount(0);

    // Verify navigation fills available vertical space
    const nav = sidebar.locator('nav');
    await expect(nav).toBeVisible();
    const navBox = await nav.boundingBox();
    const sidebarBox = await sidebar.boundingBox();
    expect(navBox).not.toBeNull();
    expect(sidebarBox).not.toBeNull();
    // Nav height should occupy majority of sidebar height (>75%)
    expect(navBox!.height).toBeGreaterThan(sidebarBox!.height * 0.75);

    // Save screenshots to artifact directory
    await sidebar.screenshot({ path: path.join(artifactDir, 'sidebar_expanded.png') });
    await page.screenshot({ path: path.join(artifactDir, 'dashboard_with_expanded_sidebar.png') });
  });

  test('should center expand button and hide brand text when sidebar is collapsed', async ({ page }) => {
    const sidebar = page.locator('app-sidebar');
    await expect(sidebar).toBeVisible();

    // Click collapse button
    const collapseBtn = sidebar.locator('button[aria-label="طي القائمة الجانبية"]');
    await collapseBtn.click();
    await page.waitForTimeout(600);

    // In collapsed mode:
    // 1. Sidebar width should be ~80px (w-20)
    const collapsedBox = await sidebar.boundingBox();
    console.log(`Collapsed Sidebar Width: ${collapsedBox?.width}px`);
    expect(collapsedBox?.width).toBeLessThanOrEqual(85);

    // 2. Perfume showcase is hidden
    const showcase = sidebar.locator('app-perfume-showcase');
    await expect(showcase).toHaveCount(0);

    // 3. Brand heading text is hidden so it doesn't squeeze or clip
    const brandHeading = sidebar.locator('h1');
    await expect(brandHeading).toHaveCount(0);

    // 4. Centered expand button is visible with aria-label
    const expandBtn = sidebar.locator('button[aria-label="توسيع القائمة الجانبية"]');
    await expect(expandBtn).toBeVisible();

    // Verify button is centered within collapsed sidebar
    const expandBtnBox = await expandBtn.boundingBox();
    if (collapsedBox && expandBtnBox) {
      const sidebarCenterX = collapsedBox.x + collapsedBox.width / 2;
      const btnCenterX = expandBtnBox.x + expandBtnBox.width / 2;
      const delta = Math.abs(sidebarCenterX - btnCenterX);
      console.log(`Expand Button center delta: ${delta}px`);
      expect(delta).toBeLessThanOrEqual(5); // Centered within 5px
    }

    // Save screenshots
    await sidebar.screenshot({ path: path.join(artifactDir, 'sidebar_collapsed.png') });
    await page.screenshot({ path: path.join(artifactDir, 'dashboard_with_collapsed_sidebar.png') });

    // 5. Click expand button to restore
    await expandBtn.click();
    await page.waitForTimeout(600);
    const reExpandedBox = await sidebar.boundingBox();
    console.log(`Re-expanded Sidebar Width: ${reExpandedBox?.width}px`);
    expect(reExpandedBox?.width).toBeGreaterThanOrEqual(250);
  });

  test('should render properly in mobile drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);

    const openMenuBtn = page.locator('button[aria-label="فتح القائمة الجانبية"], header button').first();
    if (await openMenuBtn.isVisible()) {
      await openMenuBtn.click();
      await page.waitForTimeout(400);
    }

    await page.screenshot({ path: path.join(artifactDir, 'sidebar_mobile.png') });
  });
});
