import { test, expect } from '@playwright/test';
import * as path from 'path';

test.describe('MONO — Automatic Terminal Lock & PIN Unlock Lifecycle Suite', () => {
  test.setTimeout(180000);

  const screenshotDir = path.resolve(__dirname, '../../QA-Reports/Auto-Lock-PIN-Lifecycle');

  test('Complete Lifecycle: Auto-Lock, Manual Lock, Incorrect PIN, Explicit Logout & Responsive', async ({ page }) => {
    // -------------------------------------------------------------
    // PHASE 1: Initial Login (Phone + Password)
    // -------------------------------------------------------------
    await page.goto('http://localhost:4200/login');
    await page.waitForLoadState('networkidle');

    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('finzone_pos_auto_lock_duration', '1');
    });

    await page.goto('http://localhost:4200/login');
    await page.waitForLoadState('networkidle');

    await page.locator('#phoneInput').fill('01090000003');
    await page.locator('input[type="password"]').fill('Password123!');
    await page.locator('button[type="submit"]').click();

    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
    expect(page.url()).toContain('/dashboard');

    // -------------------------------------------------------------
    // PHASE 2: Automatic Inactivity Lock
    // -------------------------------------------------------------
    console.log('[E2E]: Waiting 63 seconds for automatic inactivity lock...');
    await page.waitForTimeout(63000);

    // Verify redirected to /login?locked=auto
    await page.waitForURL((url) => url.pathname.includes('/login') && url.search.includes('locked=auto'), { timeout: 10000 });

    const unlockSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(unlockSection).toBeVisible();

    const phoneInput = page.locator('#phoneInput');
    await expect(phoneInput).not.toBeVisible();

    // Verify Operator details in Mode A
    await expect(unlockSection).toContainText('E2E_TEST_2026_Cashier_A1');
    await expect(unlockSection).toContainText('E2E_TEST_2026_STORE_A');
    await expect(unlockSection).toContainText('كاشير');

    // Capture Screenshot 01: Auto-Lock PIN Screen
    await page.screenshot({ path: path.join(screenshotDir, '01-autolock-pin-screen.png'), fullPage: true });
    console.log('[E2E]: Captured 01-autolock-pin-screen.png');

    // -------------------------------------------------------------
    // PHASE 3: Incorrect PIN Feedback (Security Verification)
    // -------------------------------------------------------------
    const keypad = page.locator('[data-testid="terminal-pin-keypad"]');
    for (const d of '9999') {
      await keypad.locator('button', { hasText: d }).click();
      await page.waitForTimeout(60);
    }

    // Wait for error feedback
    const errorMessage = page.locator('text=/رمز PIN غير صحيح/i');
    await expect(errorMessage).toBeVisible({ timeout: 5000 });

    // Capture Screenshot 04: Incorrect PIN Feedback
    await page.screenshot({ path: path.join(screenshotDir, '04-incorrect-pin-feedback.png'), fullPage: true });
    console.log('[E2E]: Captured 04-incorrect-pin-feedback.png');

    // -------------------------------------------------------------
    // PHASE 4: Successful PIN Unlock from Auto-Lock
    // -------------------------------------------------------------
    // Clear any remaining digits
    await keypad.locator('button[title="مسح"]').click();
    await page.waitForTimeout(100);

    // Enter correct PIN: 0825
    for (const d of '0825') {
      await keypad.locator('button', { hasText: d }).click();
      await page.waitForTimeout(60);
    }

    // Wait for session restoration and return to /dashboard
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
    expect(page.url()).toContain('/dashboard');

    // Capture Screenshot 03: Session Restored Destination
    await page.screenshot({ path: path.join(screenshotDir, '03-session-restored-destination.png'), fullPage: true });
    console.log('[E2E]: Captured 03-session-restored-destination.png');

    // -------------------------------------------------------------
    // PHASE 5: Manual Terminal Lock ("قفل الطرفية")
    // -------------------------------------------------------------
    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(adminTrigger).toBeVisible();
    await adminTrigger.click();
    await page.waitForTimeout(300);

    const lockTerminalItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockTerminalItem).toBeVisible();
    await lockTerminalItem.click();

    // Verify immediate transition to Mode A PIN unlock screen with locked=manual
    await page.waitForURL((url) => url.pathname.includes('/login') && url.search.includes('locked=manual'), { timeout: 10000 });
    await expect(unlockSection).toBeVisible();
    await expect(phoneInput).not.toBeVisible();

    // Capture Screenshot 02: Manual Lock PIN Screen
    await page.screenshot({ path: path.join(screenshotDir, '02-manual-lock-pin-screen.png'), fullPage: true });
    console.log('[E2E]: Captured 02-manual-lock-pin-screen.png');

    // -------------------------------------------------------------
    // PHASE 6: Responsive Viewports Verification
    // -------------------------------------------------------------
    // 600 x 800 (Small Touch Register / Tablet)
    await page.setViewportSize({ width: 600, height: 800 });
    await page.waitForTimeout(300);
    await expect(unlockSection).toBeVisible();
    await page.screenshot({ path: path.join(screenshotDir, '06-responsive-600x800.png'), fullPage: true });
    console.log('[E2E]: Captured 06-responsive-600x800.png');

    // 1024 x 768 (Standard POS Terminal Touch Screen)
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(300);
    await expect(unlockSection).toBeVisible();
    await page.screenshot({ path: path.join(screenshotDir, '07-responsive-1024x768.png'), fullPage: true });
    console.log('[E2E]: Captured 07-responsive-1024x768.png');

    // Reset viewport to standard 1280 x 800
    await page.setViewportSize({ width: 1280, height: 800 });

    // Unlock again to return to application for Logout test
    for (const d of '0825') {
      await keypad.locator('button', { hasText: d }).click();
      await page.waitForTimeout(60);
    }
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });

    // -------------------------------------------------------------
    // PHASE 7: Explicit Logout ("تسجيل الخروج")
    // -------------------------------------------------------------
    await adminTrigger.click();
    await page.waitForTimeout(300);

    const logoutItem = page.locator('[data-testid="logout-item"]');
    await expect(logoutItem).toBeVisible();
    await logoutItem.click();

    // Verify explicit logout navigates to /login WITHOUT locked param, displaying Mode B
    await page.waitForURL((url) => url.pathname.includes('/login') && !url.search.includes('locked'), { timeout: 10000 });
    await expect(phoneInput).toBeVisible();
    await expect(unlockSection).not.toBeVisible();

    // Capture Screenshot 05: Explicit Logout Screen
    await page.screenshot({ path: path.join(screenshotDir, '05-explicit-logout-screen.png'), fullPage: true });
    console.log('[E2E]: Captured 05-explicit-logout-screen.png');

    // Reopen application root to verify unauthenticated state requires Phone + Password
    await page.goto('http://localhost:4200/dashboard');
    await page.waitForURL((url) => url.pathname.includes('/login'), { timeout: 10000 });
    await expect(phoneInput).toBeVisible();
    await expect(unlockSection).not.toBeVisible();
    console.log('[E2E]: Explicit Logout verification completed successfully.');
  });
});
