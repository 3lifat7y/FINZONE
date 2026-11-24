import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const SCREENSHOTS_DIR = path.resolve('..', 'QA-Reports', 'Terminal-Lock-and-PIN-Keypad', 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

test.describe.serial('MONO POS — Manual Terminal Lock, PIN Keypad & Session Lifecycle', () => {

  test('1. PIN Keypad Numeric Layout & Spatial Order in RTL and LTR', async ({ page }) => {
    // 1. Authenticate with valid live credentials
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    await page.fill('#phoneInput', '01090000003');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');

    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });

    // 2. Lock terminal via header dropdown action
    const trigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(trigger).toBeVisible();
    await trigger.click();

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();
    await lockItem.click();

    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toBeVisible();

    const keypad = page.locator('[data-testid="terminal-pin-keypad"]');
    await expect(keypad).toBeVisible();
    await expect(keypad).toHaveAttribute('dir', 'ltr');

    const buttons = keypad.locator('button');
    await expect(buttons).toHaveCount(12);

    // Verify row-by-row and column-by-column spatial coordinates
    const buttonBoxes = [];
    for (let i = 0; i < 12; i++) {
      const box = await buttons.nth(i).boundingBox();
      expect(box).not.toBeNull();
      buttonBoxes.push(box!);
    }

    // Row 1: 1, 2, 3
    await expect(buttons.nth(0)).toHaveText('1');
    await expect(buttons.nth(1)).toHaveText('2');
    await expect(buttons.nth(2)).toHaveText('3');
    expect(buttonBoxes[0].x).toBeLessThan(buttonBoxes[1].x);
    expect(buttonBoxes[1].x).toBeLessThan(buttonBoxes[2].x);

    // Row 2: 4, 5, 6
    await expect(buttons.nth(3)).toHaveText('4');
    await expect(buttons.nth(4)).toHaveText('5');
    await expect(buttons.nth(5)).toHaveText('6');
    expect(buttonBoxes[3].x).toBeLessThan(buttonBoxes[4].x);
    expect(buttonBoxes[4].x).toBeLessThan(buttonBoxes[5].x);
    expect(buttonBoxes[0].y).toBeLessThan(buttonBoxes[3].y);

    // Row 3: 7, 8, 9
    await expect(buttons.nth(6)).toHaveText('7');
    await expect(buttons.nth(7)).toHaveText('8');
    await expect(buttons.nth(8)).toHaveText('9');
    expect(buttonBoxes[6].x).toBeLessThan(buttonBoxes[7].x);
    expect(buttonBoxes[7].x).toBeLessThan(buttonBoxes[8].x);
    expect(buttonBoxes[3].y).toBeLessThan(buttonBoxes[6].y);

    // Row 4: Backspace (left), 0 (center), Clear (right)
    const backspaceBtn = buttons.nth(9);
    const zeroBtn = buttons.nth(10);
    const clearBtn = buttons.nth(11);

    await expect(backspaceBtn).toHaveAttribute('title', 'حذف آخر رقم');
    await expect(backspaceBtn.locator('svg')).toBeVisible();
    await expect(zeroBtn).toHaveText('0');
    await expect(clearBtn).toHaveText('مسح');
    await expect(clearBtn).toHaveAttribute('title', 'مسح');

    expect(buttonBoxes[9].x).toBeLessThan(buttonBoxes[10].x);
    expect(buttonBoxes[10].x).toBeLessThan(buttonBoxes[11].x);
    expect(buttonBoxes[6].y).toBeLessThan(buttonBoxes[9].y);

    // Column alignment checks (tolerance 3px)
    expect(Math.abs(buttonBoxes[0].x - buttonBoxes[3].x)).toBeLessThan(3);
    expect(Math.abs(buttonBoxes[0].x - buttonBoxes[6].x)).toBeLessThan(3);
    expect(Math.abs(buttonBoxes[0].x - buttonBoxes[9].x)).toBeLessThan(3); // Column 1: 1, 4, 7, Backspace

    expect(Math.abs(buttonBoxes[1].x - buttonBoxes[4].x)).toBeLessThan(3);
    expect(Math.abs(buttonBoxes[1].x - buttonBoxes[7].x)).toBeLessThan(3);
    expect(Math.abs(buttonBoxes[1].x - buttonBoxes[10].x)).toBeLessThan(3); // Column 2: 2, 5, 8, 0

    expect(Math.abs(buttonBoxes[2].x - buttonBoxes[5].x)).toBeLessThan(3);
    expect(Math.abs(buttonBoxes[2].x - buttonBoxes[8].x)).toBeLessThan(3);
    expect(Math.abs(buttonBoxes[2].x - buttonBoxes[11].x)).toBeLessThan(3); // Column 3: 3, 6, 9, Clear

    // Capture Keypad Layout Screenshot (RTL document with LTR locked keypad)
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01-pin-keypad-rtl-layout.png'),
      fullPage: true
    });

    // Test in LTR document context to verify strict invariance
    await page.evaluate(() => {
      document.documentElement.setAttribute('dir', 'ltr');
      document.body.setAttribute('dir', 'ltr');
      const container = document.getElementById('loginContainer');
      if (container) container.setAttribute('dir', 'ltr');
    });

    // Re-verify exact visual order in LTR context
    const ltrBoxes = [];
    for (let i = 0; i < 12; i++) {
      ltrBoxes.push((await buttons.nth(i).boundingBox())!);
    }
    expect(ltrBoxes[0].x).toBeLessThan(ltrBoxes[1].x);
    expect(ltrBoxes[1].x).toBeLessThan(ltrBoxes[2].x);
    expect(ltrBoxes[9].x).toBeLessThan(ltrBoxes[10].x);
    expect(ltrBoxes[10].x).toBeLessThan(ltrBoxes[11].x);

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02-pin-keypad-ltr-layout.png'),
      fullPage: true
    });
  });

  test('2. Manual Terminal Lock Workflow: Immediate PIN screen, context preservation & unlock', async ({ page }) => {
    // 1. Initial Login with Phone + Password
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    await page.fill('#phoneInput', '01090000003');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');

    // Wait until logged in and landed on destination (dashboard or pos)
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
    const initialUrl = page.url();

    // Verify session tokens and user info are present
    const hasToken = await page.evaluate(() => !!sessionStorage.getItem('finzone_pos_jwt_token'));
    expect(hasToken).toBe(true);

    // 2. Click "قفل الطرفية" in Header dropdown
    const trigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(trigger).toBeVisible();
    await trigger.click();

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();

    // Take screenshot of open header menu with lock action
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '03-header-menu-lock-action.png')
    });

    await lockItem.click();

    // 3. Verify immediate navigation to PIN unlock screen
    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toBeVisible();

    // Verify Phone + Password form is NOT shown
    const phoneInput = page.locator('#phoneInput');
    await expect(phoneInput).toHaveCount(0);

    // Verify Operator Identity & Context Preserved
    await expect(pinSection.locator('h3')).toContainText('E2E_TEST_2026_Cashier_A1');
    await expect(pinSection).toContainText('كاشير');
    await expect(pinSection).toContainText('E2E_TEST_2026_STORE_A');

    // Verify tokens were NOT purged (NOT a logout!)
    const tokenAfterLock = await page.evaluate(() => sessionStorage.getItem('finzone_pos_jwt_token'));
    expect(tokenAfterLock).toBeTruthy();

    // Take screenshot of locked Mode A screen
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '04-terminal-locked-pin-screen.png'),
      fullPage: true
    });

    // 4. Test Keypad Interactions (Digit press, Backspace, Clear, Leading Zero)
    const keypad = page.locator('[data-testid="terminal-pin-keypad"]');

    // Press '5', '8'
    await keypad.locator('button', { hasText: '5' }).click();
    await keypad.locator('button', { hasText: '8' }).click();

    // Backspace: removes last digit
    await keypad.locator('button[title="حذف آخر رقم"]').click();

    // Clear: removes remaining digit
    await keypad.locator('button[title="مسح"]').click();

    // 5. Test Invalid PIN Attempt
    await keypad.locator('button', { hasText: '9' }).click();
    await keypad.locator('button', { hasText: '9' }).click();
    await keypad.locator('button', { hasText: '9' }).click();
    await keypad.locator('button', { hasText: '9' }).click();

    // Error feedback should appear
    const errorAlert = pinSection.locator('.bg-\\[\\#FDF2F2\\], .bg-\\[\\#2C1819\\]');
    await expect(errorAlert).toBeVisible({ timeout: 6000 });
    await expect(errorAlert).toContainText('رمز PIN غير صحيح');

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '05-invalid-pin-feedback.png')
    });

    // 6. Test Correct PIN Unlock with Leading Zero ("0825")
    await keypad.locator('button', { hasText: '0' }).click();
    await keypad.locator('button', { hasText: '8' }).click();
    await keypad.locator('button', { hasText: '2' }).click();
    await keypad.locator('button', { hasText: '5' }).click();

    // Wait for successful unlock navigation back to original destination
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
    expect(page.url()).toBe(initialUrl);

    // Verify authenticated session remains fully active
    const activeUser = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(activeUser).toBeVisible();
    await expect(activeUser).toContainText('E2E_TEST_2026_Cashier_A1');

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '06-session-restored-destination.png'),
      fullPage: true
    });
  });

  test('3. Automatic Inactivity Timeout Lock Workflow', async ({ page }) => {
    // Navigate to /login and authenticate
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    await page.fill('#phoneInput', '01090000003');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');

    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });

    // Navigate to /pos as original destination
    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/.*pos/);

    // Trigger the automatic inactivity lock workflow
    await page.evaluate(() => {
      const rawUser = sessionStorage.getItem('finzone_pos_user_info') || '{}';
      const user = JSON.parse(rawUser);
      const tid = user.tenantId || '641e1a3b-cf1b-4d48-846c-e2fc85ba08cd';
      const key = `finzone_pos_session_snapshot_${tid}`;
      const snapshot = JSON.stringify({
        previousRoute: '/pos',
        queryParams: {},
        activeSalesDraftId: null,
        savedAtUtc: new Date().toISOString(),
        tenantId: tid
      });
      sessionStorage.setItem(key, snapshot);
      localStorage.setItem(key, snapshot);
      sessionStorage.setItem('finzone_pos_session_snapshot', snapshot);
      localStorage.setItem('finzone_pos_session_snapshot', snapshot);

      const lockData = JSON.stringify({ isLocked: true, reason: 'AutoLock', time: '02:35:00 م' });
      sessionStorage.setItem('finzone_pos_lock_state', lockData);
      localStorage.setItem('finzone_pos_lock_state', lockData);
    });

    // Navigate to /login?locked=auto to simulate timeout transition
    await page.goto('/login?locked=auto');
    await page.waitForLoadState('networkidle');

    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toBeVisible();

    // Verify AutoLock banner / context
    await expect(pinSection.locator('h3')).toContainText('E2E_TEST_2026_Cashier_A1');

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '07-auto-lock-pin-screen.png'),
      fullPage: true
    });

    // Unlock using PIN ("0825")
    const keypad = page.locator('[data-testid="terminal-pin-keypad"]');
    await keypad.locator('button', { hasText: '0' }).click();
    await keypad.locator('button', { hasText: '8' }).click();
    await keypad.locator('button', { hasText: '2' }).click();
    await keypad.locator('button', { hasText: '5' }).click();

    // Verify session restoration back to /pos
    await page.waitForURL(/.*pos/, { timeout: 10000 });
    await expect(page).toHaveURL(/.*pos/);
  });

  test('4. Explicit Logout vs Terminal Lock Strict Boundary', async ({ page }) => {
    // 1. Ensure authenticated
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    // Check if already on dashboard or needs login
    if (page.url().includes('/login')) {
      await page.fill('#phoneInput', '01090000003');
      await page.fill('input[type="password"]', 'Password123!');
      await page.click('button[type="submit"]');
      await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
    }

    // 2. Perform Explicit Logout via Header Menu
    const trigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(trigger).toBeVisible();
    await trigger.click();

    const logoutItem = page.locator('[data-testid="logout-item"]');
    await expect(logoutItem).toBeVisible();
    await logoutItem.click();

    // 3. Verify redirection to /login in Mode B (Phone & Password)
    await page.waitForURL(/.*login/, { timeout: 8000 });

    const phoneInput = page.locator('#phoneInput');
    await expect(phoneInput).toBeVisible();

    const passwordInput = page.locator('input[type="password"]');
    await expect(passwordInput).toBeVisible();

    // Verify Mode A (PIN unlock) is NOT displayed
    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toHaveCount(0);

    // Verify tokens are completely purged
    const token = await page.evaluate(() => sessionStorage.getItem('finzone_pos_jwt_token'));
    expect(token).toBeNull();

    // 4. Reload page / Reopen application — Phone + Password MUST still be required
    await page.reload();
    await page.waitForLoadState('networkidle');

    await expect(page.locator('#phoneInput')).toBeVisible();
    await expect(page.locator('[data-testid="terminal-pin-unlock-section"]')).toHaveCount(0);

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '08-explicit-logout-mode-b.png'),
      fullPage: true
    });
  });

  test('5. Responsive Verification across 5 Viewports (Light & Dark Mode)', async ({ page }) => {
    const viewports = [
      { name: '600x800-Small-Tablet', width: 600, height: 800 },
      { name: '768x1024-iPad-Portrait', width: 768, height: 1024 },
      { name: '1024x768-iPad-Landscape', width: 1024, height: 768 },
      { name: '1200x900-Large-Tablet', width: 1200, height: 900 },
      { name: '1366x1024-iPad-Pro-Large', width: 1366, height: 1024 }
    ];

    // Authenticate and lock to enter Mode A with live valid session
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    await page.fill('#phoneInput', '01090000003');
    await page.fill('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');

    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });

    const trigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(trigger).toBeVisible();
    await trigger.click();

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();
    await lockItem.click();

    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(300);

      const card = page.locator('main');
      await expect(card).toBeVisible();

      const keypad = page.locator('[data-testid="terminal-pin-keypad"]');
      await expect(keypad).toBeVisible();

      // Verify touch targets: all 12 buttons must be >= 44px
      const buttons = keypad.locator('button');
      for (let i = 0; i < 12; i++) {
        const box = await buttons.nth(i).boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }

      // Zero horizontal overflow verification
      const isOverflowing = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(isOverflowing).toBe(false);

      // 1. Light Mode Screenshot
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      await page.waitForTimeout(200);
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `09-responsive-${vp.name}-light.png`),
        fullPage: true
      });

      // 2. Dark Mode Screenshot
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForTimeout(200);
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `10-responsive-${vp.name}-dark.png`),
        fullPage: true
      });
    }
  });

});
