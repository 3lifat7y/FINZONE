import { test, expect } from '@playwright/test';

test.describe('Younes POS – Navbar Actions Dropdown Verification', () => {

  test.beforeEach(async ({ page }) => {
    // Authenticate with shared PIN 123456 to access application navbar
    await page.goto('/login');
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator('app-header')).toBeVisible();
  });

  test('1. Desktop: Admin dropdown opens, renders 3 actions, and closes on Escape and Outside Click', async ({ page }) => {
    // Verify Admin dropdown trigger is present with green status indicator
    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(adminTrigger).toBeVisible();
    await expect(adminTrigger).toContainText('Admin');

    // Theme toggle button must be separate and visible independently
    const themeToggle = page.locator('[data-testid="theme-toggle-button"]');
    await expect(themeToggle).toBeVisible();

    // Dropdown menu is initially closed
    const dropdownMenu = page.locator('[data-testid="admin-dropdown-menu"]');
    await expect(dropdownMenu).toHaveCount(0);

    // Click trigger to open dropdown
    await adminTrigger.click();
    await expect(dropdownMenu).toBeVisible();

    // Verify all 3 required actions are present with clear icons and labels
    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    const warehousesItem = page.locator('[data-testid="warehouses-drafts-item"]');
    const installItem = page.locator('[data-testid="install-app-item"]');

    await expect(lockItem).toBeVisible();
    await expect(lockItem).toContainText('قفل الطرفية');
    await expect(lockItem).toContainText('Ctrl+L');

    await expect(warehousesItem).toBeVisible();
    await expect(warehousesItem).toContainText('المستودعات (F7)');
    await expect(warehousesItem).toContainText('F7');

    await expect(installItem).toBeVisible();
    await expect(installItem).toContainText('تثبيت التطبيق');

    // Capture visual snapshot in Dark Mode
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'navbar_dropdown_dark.png' });

    // Capture visual snapshot in Light Mode
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'navbar_dropdown_light.png' });
    await page.screenshot({ path: 'navbar_dropdown_desktop.png' });

    // Test Escape key closes the dropdown
    await page.keyboard.press('Escape');
    await expect(dropdownMenu).toHaveCount(0);

    // Re-open and test clicking outside closes the dropdown
    await adminTrigger.click();
    await expect(dropdownMenu).toBeVisible();

    // Click on main content center area outside dropdown
    await page.mouse.click(600, 300);
    await expect(dropdownMenu).toHaveCount(0);
  });

  test('2. Independent Dark / Light Mode toggle preserves functionality without opening dropdown', async ({ page }) => {
    const html = page.locator('html');
    const initialTheme = await html.getAttribute('data-theme');

    const themeToggle = page.locator('[data-testid="theme-toggle-button"]');
    await expect(themeToggle).toBeVisible();

    // Click theme toggle
    await themeToggle.click();
    await page.waitForTimeout(300);

    const toggledTheme = await html.getAttribute('data-theme');
    expect(toggledTheme).not.toBe(initialTheme);

    // Verify dropdown remained closed during theme toggle
    await expect(page.locator('[data-testid="admin-dropdown-menu"]')).toHaveCount(0);

    // Revert back
    await themeToggle.click();
    await page.waitForTimeout(300);
    expect(await html.getAttribute('data-theme')).toBe(initialTheme);
  });

  test('3. Warehouses (F7) action opens active drafts drawer and F7 key retains shortcut', async ({ page }) => {
    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await adminTrigger.click();

    const warehousesItem = page.locator('[data-testid="warehouses-drafts-item"]');
    await expect(warehousesItem).toBeVisible();
    await warehousesItem.click();

    // Verify drafts drawer opened and dropdown closed
    await expect(page.locator('[data-testid="admin-dropdown-menu"]')).toHaveCount(0);
    const draftsDrawerHeader = page.locator('h2:has-text("المسودات النشطة المعلقة")');
    await expect(draftsDrawerHeader).toBeVisible();

    // Close with Escape
    await page.keyboard.press('Escape');
    await expect(draftsDrawerHeader).toHaveCount(0);

    // Verify global F7 key still works
    await page.keyboard.press('F7');
    await expect(draftsDrawerHeader).toBeVisible();
  });

  test('4. Terminal Lock action in dropdown executes lock mechanism', async ({ page }) => {
    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await adminTrigger.click();

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();
    await lockItem.click();

    // Verify redirected to lock screen
    await expect(page).toHaveURL(/.*login.*locked=manual.*/);
    await expect(page.locator('text=تم قفل نقطة البيع')).toBeVisible();
  });

  test('5. Mobile Navbar: Compact Admin trigger, responsive dropdown within screen bounds', async ({ page }) => {
    // Set mobile viewport (iPhone / Android dimensions)
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/dashboard');
    await expect(page.locator('app-header')).toBeVisible();

    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    const themeToggle = page.locator('[data-testid="theme-toggle-button"]');

    await expect(adminTrigger).toBeVisible();
    await expect(themeToggle).toBeVisible();

    // Verify horizontal scrolling does not occur on mobile header
    const headerBox = await page.locator('header').boundingBox();
    expect(headerBox?.width).toBeLessThanOrEqual(375);

    // Click trigger to open dropdown
    await adminTrigger.click();
    const dropdownMenu = page.locator('[data-testid="admin-dropdown-menu"]');
    await expect(dropdownMenu).toBeVisible();

    // Verify dropdown does not overflow viewport boundaries
    const menuBox = await dropdownMenu.boundingBox();
    expect(menuBox).not.toBeNull();
    if (menuBox) {
      expect(menuBox.x).toBeGreaterThanOrEqual(0);
      expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(380); // within screen width
    }

    // Capture visual snapshot of mobile dropdown
    await page.screenshot({ path: 'navbar_dropdown_mobile.png' });

    // Selecting an action works on mobile touch
    const warehousesItem = page.locator('[data-testid="warehouses-drafts-item"]');
    await warehousesItem.click();
    await expect(dropdownMenu).toHaveCount(0);
  });

});
