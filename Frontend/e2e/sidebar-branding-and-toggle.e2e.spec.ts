import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const SCREENSHOT_DIR = path.resolve('..', 'QA-Reports', 'Sidebar-Refinement');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function setupSession(page: any, theme: 'light' | 'dark') {
  await page.addInitScript(({ themeVal }: { themeVal: string }) => {
    localStorage.setItem('finzone_pos_theme', themeVal);
    localStorage.setItem('finzone_pos_jwt_token', 'mock-valid-jwt-token-audit');
    localStorage.setItem('finzone_pos_user_info', JSON.stringify({
      userId: 1,
      role: 'TenantOwner',
      fullName: 'مدير المتجر',
      username: 'admin',
      phoneNumber: '01004799796',
      assignedSections: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories'],
      expiresAtUtc: '2099-12-31T23:59:59Z',
      tenantId: 'tenant-audit-001',
      availableStores: [{
        tenantId: 'tenant-audit-001',
        storeName: 'متجر تجريبي',
        role: 'TenantOwner',
        isActive: true,
        isCurrent: true
      }]
    }));
    sessionStorage.setItem('finzone_pos_user_info', localStorage.getItem('finzone_pos_user_info')!);
    sessionStorage.setItem('finzone_pos_jwt_token', 'mock-valid-jwt-token-audit');
    sessionStorage.setItem('finzone_pos_theme', themeVal);
  }, { themeVal: theme });

  // Universal API mocking
  await page.route('**/api/**', async (route: any) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': '*'
        }
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({})
      });
    }
  });

  await page.route('**/api/v1/auth/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        id: 1,
        fullName: 'مدير المتجر',
        phoneNumber: '01004799796',
        role: 'TenantOwner',
        isActive: true,
        assignedSections: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories']
      })
    });
  });

  await page.route('**/api/v1/dashboard/summary**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        todaySales: 15420.50,
        todayProfit: 3850.25,
        totalInvoicesToday: 42,
        lowStockCount: 3,
        salesVelocity: [],
        lowStockItems: []
      })
    });
  });
}

test.describe('MONO — Sidebar Branding, Rounded Corners & Toggle Visibility Audit', () => {

  test('Scenario 1: Light Mode — Expanded Sidebar', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupSession(page, 'light');
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    // Verify Light Mode is active on root
    const root = page.locator('html');
    await expect(root).toHaveClass(/light/);

    const sidebar = page.locator('app-sidebar aside');
    await expect(sidebar).toBeVisible();

    // Since sidebar defaults to collapsed on desktop, click the restored expand button
    const expandBtn = sidebar.locator('button[aria-label="توسيع القائمة الجانبية"]');
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
      await page.waitForTimeout(300);
    }

    // Verify sidebar is expanded
    const sidebarBox = await sidebar.boundingBox();
    expect(sidebarBox?.width).toBeGreaterThan(150);

    // 1. Logo area must have permanent black background (#000000 / rgb(0, 0, 0))
    const logoHeader = sidebar.locator('div.h-16');
    const headerBg = await logoHeader.evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(headerBg).toBe('rgb(0, 0, 0)');

    // 2. Logo must always be fluorescent variant (#E9FF78)
    const logoImg = logoHeader.locator('img');
    await expect(logoImg).toBeVisible();
    const logoSrc = await logoImg.getAttribute('src');
    expect(logoSrc).toContain('mono-logo-fluorescent');

    // 3. Sidebar outer corners must be rounded (24px)
    const sidebarBorderRadius = await sidebar.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderRadius);
    expect(sidebarBorderRadius).toBe('24px');

    // 4. Verify outer wrapper & app-sidebar host have transparent background (NO square container behind sidebar)
    const appSidebarBg = await page.locator('app-sidebar').evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(appSidebarBg).toBe('rgba(0, 0, 0, 0)');

    const wrapperBg = await page.locator('app-sidebar').evaluate((el: HTMLElement) => window.getComputedStyle(el.parentElement!).backgroundColor);
    expect(wrapperBg).toBe('rgba(0, 0, 0, 0)');

    // 5. In expanded mode, the collapse button must be visible
    const collapseBtn = logoHeader.locator('button[aria-label="طي القائمة الجانبية"]');
    await expect(collapseBtn).toBeVisible();

    // 6. Header area must NOT contain "متجر تجريبي"
    const topNavbar = page.locator('app-header header');
    const navbarText = await topNavbar.innerText();
    expect(navbarText).not.toContain('متجر تجريبي');

    // Capture Scenario 1 Screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-Light-Mode-Expanded-Sidebar.png'),
      fullPage: false
    });
  });

  test('Scenario 2: Dark Mode — Expanded Sidebar', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupSession(page, 'dark');
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    const root = page.locator('html');
    await expect(root).toHaveClass(/dark/);

    const sidebar = page.locator('app-sidebar aside');
    await expect(sidebar).toBeVisible();

    // Expand sidebar if collapsed
    const expandBtn = sidebar.locator('button[aria-label="توسيع القائمة الجانبية"]');
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
      await page.waitForTimeout(300);
    }

    // Verify sidebar is expanded
    const sidebarBox = await sidebar.boundingBox();
    expect(sidebarBox?.width).toBeGreaterThan(150);

    // 1. Logo area must have permanent black background
    const logoHeader = sidebar.locator('div.h-16');
    const headerBg = await logoHeader.evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(headerBg).toBe('rgb(0, 0, 0)');

    // 2. Logo must be fluorescent variant
    const logoImg = logoHeader.locator('img');
    await expect(logoImg).toBeVisible();
    const logoSrc = await logoImg.getAttribute('src');
    expect(logoSrc).toContain('mono-logo-fluorescent');

    // 3. Sidebar outer corners must be rounded (24px)
    const sidebarBorderRadius = await sidebar.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderRadius);
    expect(sidebarBorderRadius).toBe('24px');

    // 4. Verify outer wrapper & app-sidebar host have transparent background (NO square container behind sidebar)
    const appSidebarBg = await page.locator('app-sidebar').evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(appSidebarBg).toBe('rgba(0, 0, 0, 0)');

    const wrapperBg = await page.locator('app-sidebar').evaluate((el: HTMLElement) => window.getComputedStyle(el.parentElement!).backgroundColor);
    expect(wrapperBg).toBe('rgba(0, 0, 0, 0)');

    // 5. In expanded mode, the collapse button must be visible
    const collapseBtn = logoHeader.locator('button[aria-label="طي القائمة الجانبية"]');
    await expect(collapseBtn).toBeVisible();

    // 6. Header area must NOT contain "متجر تجريبي"
    const topNavbar = page.locator('app-header header');
    const navbarText = await topNavbar.innerText();
    expect(navbarText).not.toContain('متجر تجريبي');

    // Capture Scenario 2 Screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-Dark-Mode-Expanded-Sidebar.png'),
      fullPage: false
    });
  });

  test('Scenario 3: Light Mode — Collapsed Sidebar', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupSession(page, 'light');
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    const sidebar = page.locator('app-sidebar aside');
    await expect(sidebar).toBeVisible();

    // Ensure it is collapsed
    const collapseBtn = sidebar.locator('button[aria-label="طي القائمة الجانبية"]');
    if (await collapseBtn.isVisible()) {
      await collapseBtn.click();
      await page.waitForTimeout(300);
    }

    // Verify sidebar is collapsed (width <= 75px)
    const sidebarBox = await sidebar.boundingBox();
    expect(sidebarBox?.width).toBeLessThanOrEqual(75);

    // 1. Logo area must be permanently pure black (#000000 / rgb(0, 0, 0))
    const logoHeader = sidebar.locator('div.h-16');
    const headerBg = await logoHeader.evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(headerBg).toBe('rgb(0, 0, 0)');

    // 2. Small MONO logo MUST BE COMPLETELY REMOVED in collapsed mode!
    const brandLogoCount = await sidebar.locator('app-brand-logo').count();
    expect(brandLogoCount).toBe(0);

    // 3. Restored expand arrow button MUST BE VISIBLE in collapsed mode!
    const expandBtn = sidebar.locator('button[aria-label="توسيع القائمة الجانبية"]');
    await expect(expandBtn).toBeVisible();

    // Verify arrow direction points left (expanding in RTL)
    const expandSvg = expandBtn.locator('svg path');
    const svgPath = await expandSvg.getAttribute('d');
    expect(svgPath).toBe('M15 19l-7-7 7-7');

    // 4. Outer corners must remain rounded (24px)
    const sidebarBorderRadius = await sidebar.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderRadius);
    expect(sidebarBorderRadius).toBe('24px');

    // 5. Outer wrapper and app-sidebar host must be transparent
    const appSidebarBg = await page.locator('app-sidebar').evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(appSidebarBg).toBe('rgba(0, 0, 0, 0)');

    // 6. Header area must NOT contain "متجر تجريبي"
    const topNavbar = page.locator('app-header header');
    const navbarText = await topNavbar.innerText();
    expect(navbarText).not.toContain('متجر تجريبي');

    // Capture Scenario 3 Screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03-Light-Mode-Collapsed-Sidebar.png'),
      fullPage: false
    });

    // Test expanding interaction by clicking the restored expand button
    await expandBtn.click();
    await page.waitForTimeout(300);
    const expandedBox = await sidebar.boundingBox();
    expect(expandedBox?.width).toBeGreaterThan(150);
  });

  test('Scenario 4: Dark Mode — Collapsed Sidebar', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupSession(page, 'dark');
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    const sidebar = page.locator('app-sidebar aside');
    await expect(sidebar).toBeVisible();

    // Ensure it is collapsed
    const collapseBtn = sidebar.locator('button[aria-label="طي القائمة الجانبية"]');
    if (await collapseBtn.isVisible()) {
      await collapseBtn.click();
      await page.waitForTimeout(300);
    }

    // Verify sidebar is collapsed
    const sidebarBox = await sidebar.boundingBox();
    expect(sidebarBox?.width).toBeLessThanOrEqual(75);

    // 1. Logo area must be permanently pure black
    const logoHeader = sidebar.locator('div.h-16');
    const headerBg = await logoHeader.evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(headerBg).toBe('rgb(0, 0, 0)');

    // 2. Small MONO logo MUST BE COMPLETELY REMOVED in collapsed mode!
    const brandLogoCount = await sidebar.locator('app-brand-logo').count();
    expect(brandLogoCount).toBe(0);

    // 3. Restored expand arrow button MUST BE VISIBLE
    const expandBtn = sidebar.locator('button[aria-label="توسيع القائمة الجانبية"]');
    await expect(expandBtn).toBeVisible();

    // Verify arrow direction points left (expanding in RTL)
    const expandSvg = expandBtn.locator('svg path');
    const svgPath = await expandSvg.getAttribute('d');
    expect(svgPath).toBe('M15 19l-7-7 7-7');

    // 4. Outer corners must remain rounded (24px)
    const sidebarBorderRadius = await sidebar.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderRadius);
    expect(sidebarBorderRadius).toBe('24px');

    // 5. Outer wrapper and app-sidebar host must be transparent
    const appSidebarBg = await page.locator('app-sidebar').evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
    expect(appSidebarBg).toBe('rgba(0, 0, 0, 0)');

    // 6. Header area must NOT contain "متجر تجريبي"
    const topNavbar = page.locator('app-header header');
    const navbarText = await topNavbar.innerText();
    expect(navbarText).not.toContain('متجر تجريبي');

    // Capture Scenario 4 Screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04-Dark-Mode-Collapsed-Sidebar.png'),
      fullPage: false
    });

    // Test expanding interaction by clicking the restored expand button
    await expandBtn.click();
    await page.waitForTimeout(300);
    const expandedBox = await sidebar.boundingBox();
    expect(expandedBox?.width).toBeGreaterThan(150);

    // Test collapsing back by clicking the collapse button
    const collapseBtnAgain = sidebar.locator('button[aria-label="طي القائمة الجانبية"]');
    await expect(collapseBtnAgain).toBeVisible();
    await collapseBtnAgain.click();
    await page.waitForTimeout(300);
    const collapsedAgainBox = await sidebar.boundingBox();
    expect(collapsedAgainBox?.width).toBeLessThanOrEqual(75);
  });

});
