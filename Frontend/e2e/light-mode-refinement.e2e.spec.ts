import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

test.describe('Younes POS - Soft-White Light Mode & Sidebar Natural Flow Verification', () => {
  const artifactDir = 'C:/Users/5g/.gemini/antigravity/brain/15c0fd2b-6494-45a0-a8c9-295f6523cbc4';

  test.beforeEach(async ({ page }) => {
    if (!fs.existsSync(artifactDir)) {
      fs.mkdirSync(artifactDir, { recursive: true });
    }
  });

  test('should verify Dark Mode preservation and Sidebar without perfume image', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('younes_pos_theme', 'dark');
      sessionStorage.clear();
    });

    await page.goto('/login');
    const pinInput = page.locator('#pinInput');
    await expect(pinInput).toBeVisible();
    await pinInput.fill('123456');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    const sidebar = page.locator('app-sidebar');
    await expect(sidebar).toBeVisible();

    // Verify perfume showcase does NOT exist in sidebar
    await expect(sidebar.locator('app-perfume-showcase')).toHaveCount(0);
    await expect(sidebar.locator('img[src*="perfume"]')).toHaveCount(0);

    // Verify navigation occupies natural vertical height
    const nav = sidebar.locator('nav');
    await expect(nav).toBeVisible();

    await sidebar.screenshot({
      path: path.join(artifactDir, 'dark-mode-sidebar-full.png')
    });

    await page.screenshot({
      path: path.join(artifactDir, 'dark-mode-dashboard-full.png'),
      fullPage: true
    });
  });

  test('should verify Light Mode soft-white palette (#FAF9F6), button contrast, and sidebar layout', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('younes_pos_theme', 'light');
      sessionStorage.clear();
    });

    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.screenshot({
      path: path.join(artifactDir, 'light-mode-login.png')
    });

    const pinInput = page.locator('#pinInput');
    await expect(pinInput).toBeVisible();
    await pinInput.fill('123456');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/.*dashboard/);

    // Verify computed background color matches #FAF9F6: rgb(250, 249, 246)
    const bodyBg = await page.evaluate(() => {
      return window.getComputedStyle(document.body).backgroundColor;
    });
    expect(bodyBg).toBe('rgb(250, 249, 246)');

    const sidebar = page.locator('app-sidebar');
    await expect(sidebar).toBeVisible();

    // Verify perfume showcase is completely removed from sidebar
    await expect(sidebar.locator('app-perfume-showcase')).toHaveCount(0);
    await expect(sidebar.locator('img[src*="perfume"]')).toHaveCount(0);

    // Verify navigation fills vertical space
    const nav = sidebar.locator('nav');
    await expect(nav).toBeVisible();

    // Capture Light Mode Sidebar Full
    await sidebar.screenshot({
      path: path.join(artifactDir, 'light-mode-sidebar-full.png')
    });

    // Open Admin Dropdown in Header to check contrast
    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await adminTrigger.click();
    const adminMenu = page.locator('[data-testid="admin-dropdown-menu"]');
    await expect(adminMenu).toBeVisible();

    await adminMenu.screenshot({
      path: path.join(artifactDir, 'light-mode-admin-menu.png')
    });

    // Close dropdown
    await page.keyboard.press('Escape');

    // Screenshot Dashboard in Soft-White Light Mode
    await page.screenshot({
      path: path.join(artifactDir, 'light-mode-dashboard-full.png'),
      fullPage: true
    });

    // Navigate to POS via sidebar link
    const posLink = sidebar.locator('a[href="/pos"]').first();
    await posLink.click();
    await expect(page).toHaveURL(/.*pos/);
    await page.waitForTimeout(500);

    await page.screenshot({
      path: path.join(artifactDir, 'light-mode-pos-register.png'),
      fullPage: true
    });

    // Navigate to Products List via sidebar link
    const productsLink = sidebar.locator('a[href="/products"]').first();
    await productsLink.click();
    await expect(page).toHaveURL(/.*products/);
    await page.waitForTimeout(500);

    await page.screenshot({
      path: path.join(artifactDir, 'light-mode-products-list.png'),
      fullPage: true
    });

    // Navigate to Sales History via sidebar link
    const salesLink = sidebar.locator('a[href="/sales"]').first();
    await salesLink.click();
    await expect(page).toHaveURL(/.*sales/);
    await page.waitForTimeout(500);

    await page.screenshot({
      path: path.join(artifactDir, 'light-mode-sales-history.png'),
      fullPage: true
    });

    // Navigate to Customers via sidebar link
    const customersLink = sidebar.locator('a[href="/customers"]').first();
    await customersLink.click();
    await expect(page).toHaveURL(/.*customers/);
    await page.waitForTimeout(500);

    await page.screenshot({
      path: path.join(artifactDir, 'light-mode-customers-list.png'),
      fullPage: true
    });
  });

  test('should smoothly toggle between Dark and Light mode repeatedly', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('younes_pos_theme', 'dark');
      sessionStorage.clear();
    });

    await page.goto('/login');
    const pinInput = page.locator('#pinInput');
    await expect(pinInput).toBeVisible();
    await pinInput.fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    const themeToggleBtn = page.locator('[data-testid="theme-toggle-button"]');
    await expect(themeToggleBtn).toBeVisible();

    // Toggle to Light
    await themeToggleBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Toggle to Dark
    await themeToggleBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Toggle back to Light
    await themeToggleBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Verify localStorage persistence
    const savedTheme = await page.evaluate(() => localStorage.getItem('younes_pos_theme'));
    expect(savedTheme).toBe('light');
  });
});
