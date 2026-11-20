import { test, expect } from '@playwright/test';

test.describe.serial('Younes POS – System Settings & Configurable Auto Lock', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to Login and sign in
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);

    // Navigate to Settings
    await page.goto('/settings');
    await page.waitForLoadState('domcontentloaded');
    await expect(page).toHaveURL(/.*settings/);
  });

  test('1. Server Information Card is completely removed from System Settings', async ({ page }) => {
    // Check that "معلومات الخادم والنظام" card is not in the DOM
    const serverCardHeading = page.locator('h2', { hasText: 'معلومات الخادم والنظام' });
    await expect(serverCardHeading).toHaveCount(0);

    // Check that connection check button is not present
    const checkHealthBtn = page.locator('button', { hasText: 'فحص حالة الاتصال والخادم' });
    await expect(checkHealthBtn).toHaveCount(0);

    // Verify remaining cards are properly organized
    const pinCard = page.locator('h2', { hasText: 'الرمز السري المشترك (System PIN)' });
    await expect(pinCard).toBeVisible();

    const autoLockCard = page.locator('h2', { hasText: 'مدة القفل التلقائي بعد عدم النشاط' });
    await expect(autoLockCard).toBeVisible();
  });

  test('2. Configurable Auto Lock Duration card displays active duration and preset pills', async ({ page }) => {
    const autoLockCard = page.locator('.auto-lock-card');
    await expect(autoLockCard).toBeVisible();

    // Check active duration badge
    const activeBadge = autoLockCard.locator('.active-duration-badge');
    await expect(activeBadge).toBeVisible();
    await expect(activeBadge).toContainText('المدة النشطة:');

    // Check all predefined duration pills (5, 10, 15, 20, 25, 30)
    const pills = autoLockCard.locator('.duration-pill');
    await expect(pills).toHaveCount(6);

    for (const d of ['5', '10', '15', '20', '25', '30']) {
      await expect(autoLockCard.locator(`.duration-pill[data-duration="${d}"]`)).toBeVisible();
    }
  });

  test('3. Admin can select 15, 25, and 30 minutes, save, and persist across page reload', async ({ page }) => {
    const autoLockCard = page.locator('.auto-lock-card');
    const saveBtn = autoLockCard.locator('.btn-save-duration');
    const activeBadge = autoLockCard.locator('.active-duration-badge');

    // 1. Select 15 minutes
    await autoLockCard.locator('.duration-pill[data-duration="15"]').click();
    await saveBtn.click();

    // Toast notification check using last()
    const toast1 = page.locator('.toast-card').last();
    await expect(toast1).toContainText('15 دقيقة');

    // Verify active badge updated
    await expect(activeBadge).toContainText('15 دقيقة');

    // Reload page to verify persistence
    await page.reload();
    await page.waitForLoadState('domcontentloaded');

    const activeBadgeReloaded = page.locator('.active-duration-badge');
    await expect(activeBadgeReloaded).toContainText('15 دقيقة');

    // Verify localStorage persistence
    const storedDuration = await page.evaluate(() => localStorage.getItem('younes_pos_auto_lock_duration'));
    expect(storedDuration).toBe('15');
    await expect(page.locator('#customLockDuration')).toHaveValue('15');

    // 2. Select 25 minutes
    await page.locator('.duration-pill[data-duration="25"]').click();
    await expect(page.locator('#customLockDuration')).toHaveValue('25');
    await page.locator('.btn-save-duration').click();
    await expect(page.locator('.toast-card:has-text("25 دقيقة")')).toBeVisible();
    await expect(page.locator('.active-duration-badge')).toContainText('25 دقيقة');

    // 3. Select 30 minutes
    await page.locator('.duration-pill[data-duration="30"]').click();
    await expect(page.locator('#customLockDuration')).toHaveValue('30');
    await page.locator('.btn-save-duration').click();
    await expect(page.locator('.toast-card:has-text("30 دقيقة")')).toBeVisible();
    await expect(page.locator('.active-duration-badge')).toContainText('30 دقيقة');
  });

  test('4. Custom duration validation rejects invalid values (<1 or >180) and accepts valid values', async ({ page }) => {
    const customInput = page.locator('#customLockDuration');
    const saveBtn = page.locator('.btn-save-duration');

    // Value 0: below minimum limit
    await customInput.fill('0');
    const errorMsg = page.locator('.validation-error-msg');
    await expect(errorMsg).toBeVisible();
    await expect(errorMsg).toContainText('بين 1 و 180 دقيقة');
    await expect(saveBtn).toBeDisabled();

    // Value 200: above maximum limit
    await customInput.fill('200');
    await expect(errorMsg).toBeVisible();
    await expect(errorMsg).toContainText('بين 1 و 180 دقيقة');
    await expect(saveBtn).toBeDisabled();

    // Valid custom value: 45 minutes
    await customInput.fill('45');
    await expect(errorMsg).toHaveCount(0);
    await expect(saveBtn).toBeEnabled();

    await saveBtn.click();
    await expect(page.locator('.toast-card').last()).toContainText('45 دقيقة');
    await expect(page.locator('.active-duration-badge')).toContainText('45 دقيقة');

    // Verify localStorage has 45
    const stored = await page.evaluate(() => localStorage.getItem('younes_pos_auto_lock_duration'));
    expect(stored).toBe('45');
  });

  test('5. Manual Lock still works cleanly and restores previous route upon reauthentication', async ({ page }) => {
    // Current route is /settings
    // Test manual lock via header dropdown action
    const dropdownTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await dropdownTrigger.click();

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();
    await lockItem.click();

    // Should redirect to /login?locked=manual
    await expect(page).toHaveURL(/.*login\?locked=manual/);

    // Banner indicates manual lock
    const banner = page.locator('section[aria-label="نموذج تسجيل الدخول"]');
    await expect(banner).toContainText('تم قفل نقطة البيع يدوياً (Ctrl + L)');

    // Unlock with PIN
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();

    // Route restoration: returns cleanly to /settings
    await expect(page).toHaveURL(/.*settings/);
  });
});
