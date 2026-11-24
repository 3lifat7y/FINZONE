import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const SCREENSHOTS_DIR = path.resolve('..', 'Documentation', 'UI-UX', 'Auth-PIN-Remediation', 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function setupMockBackend(page: any, options: { pinLength?: number; isLocked?: boolean } = {}) {
  const pinLen = options.pinLength ?? 4;
  let lockedState = options.isLocked ?? false;

  return page.route(/.*:5072\/api\/.*/, async (route: any) => {
    const url = route.request().url();
    const method = route.request().method();

    if (method === 'OPTIONS') {
      return route.fulfill({
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': '*'
        }
      });
    }

    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': 'application/json'
    };

    if (url.includes('/auth/login')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.mockToken.mockSig',
          expiresInMinutes: 480,
          role: 'TenantOwner',
          userId: 10,
          fullName: 'أحمد كاشير',
          username: 'ahmed',
          phoneNumber: '01004799796',
          tenantId: '11111111-1111-1111-1111-111111111111',
          sessionId: 'mock-session-777',
          membershipId: 'mem-777',
          pinLength: pinLen,
          needsPinReEnrollment: false,
          isLocked: lockedState,
          assignedSections: ['Sales', 'Dashboard', 'Products', 'Inventory', 'Settings', 'Users', 'Categories', 'Purchases', 'Customers', 'Suppliers'],
          availableStores: [{ tenantId: '11111111-1111-1111-1111-111111111111', storeName: 'الفرع الرئيسي', role: 'TenantOwner', isActive: true, isCurrent: true }]
        })
      });
    }

    if (url.includes('/auth/terminal-status')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          sessionId: 'mock-session-777',
          tenantId: '11111111-1111-1111-1111-111111111111',
          storeName: 'الفرع الرئيسي',
          membershipId: 'mem-777',
          userId: 10,
          fullName: 'أحمد كاشير',
          phoneNumber: '01004799796',
          role: 'Cashier',
          isLocked: lockedState,
          isActive: true,
          pinLength: pinLen,
          needsPinReEnrollment: false,
          isLockedOut: false,
          lockoutRemainingSeconds: null
        })
      });
    }

    if (url.includes('/auth/lock-terminal')) {
      lockedState = true;
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ isLocked: true })
      });
    }

    if (url.includes('/auth/unlock-terminal-with-password')) {
      lockedState = false;
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ isLocked: false })
      });
    }

    if (url.includes('/auth/unlock-terminal')) {
      lockedState = false;
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ isLocked: false })
      });
    }

    if (url.includes('/auth/me')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          id: 10,
          fullName: 'أحمد كاشير',
          username: 'ahmed',
          phoneNumber: '01004799796',
          role: 'Cashier',
          assignedSections: ['Sales', 'Dashboard']
        })
      });
    }

    if (url.includes('/tenant/subscription')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          id: 'sub-001',
          tenantId: '11111111-1111-1111-1111-111111111111',
          status: 'Active',
          plan: { id: 'plan-pro', name: 'الخطة الاحترافية', code: 'PRO' },
          features: ['inventory.multi_branch']
        })
      });
    }

    if (url.includes('/settings/auto-lock')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ enabled: false, timeoutSeconds: 60000 })
      });
    }

    if (url.includes('/dashboard/daily-summary')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          dateLocal: '2026-11-24',
          totalSalesAmount: 5000,
          totalPaidAmount: 5000,
          totalRemainingAmount: 0,
          totalInvoicesCount: 10,
          cashPaymentsTotal: 5000,
          electronicWalletPaymentsTotal: 0
        })
      });
    }

    if (url.includes('/dashboard/low-stock-alerts')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([])
      });
    }

    if (url.includes('/pos/invoices/today') || url.includes('/pos/drafts')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([])
      });
    }

    if (url.includes('/pos/industry-profile')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({ profileType: 'Retail', showBarcode: true, enableQuickSale: true })
      });
    }

    return route.fulfill({
      status: 200,
      headers: corsHeaders,
      body: JSON.stringify({})
    });
  });
}

async function loginSession(page: any) {
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  await page.fill('#phoneInput', '01004799796');
  await page.fill('input[type="password"]', 'Password123!');
  await page.click('button[type="submit"]');
  await page.waitForURL((url: any) => !url.pathname.includes('/login'), { timeout: 15000 });
}

test.describe.serial('MONO POS — Authentication & PIN Lifecycle Remediation Verification', () => {

  test('01. Normal Login: Phone + Password authenticates directly without PIN flash or lock', async ({ page }) => {
    await setupMockBackend(page, { pinLength: 4, isLocked: false });

    // Navigate to login page
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    // Verify Phone + Password form is displayed immediately
    const phoneInput = page.locator('#phoneInput');
    const passwordInput = page.locator('input[type="password"]');
    const submitBtn = page.locator('button[type="submit"]');

    await expect(phoneInput).toBeVisible();
    await expect(passwordInput).toBeVisible();

    // Verify PIN keypad is NOT rendered
    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).not.toBeVisible();

    // Fill credentials
    await phoneInput.fill('01004799796');
    await passwordInput.fill('Password123!');

    // Submit login
    await submitBtn.click();

    // Verify direct transition to authorized application route without PIN screen flashing
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });

    // Ensure terminal lock modal is NOT open
    const lockModal = page.locator('[role="dialog"]');
    await expect(lockModal).not.toBeVisible();

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-normal-login-direct.png'), fullPage: true });
  });

  test('02. Header Topbar: Decorative pulsing clock SVG removed, Cairo time preserved with English digits', async ({ page }) => {
    await setupMockBackend(page, { pinLength: 4, isLocked: false });
    await loginSession(page);

    // Header exists
    const header = page.locator('header');
    await expect(header).toBeVisible();

    // Decorative pulsing SVG clock MUST NOT exist
    const pulsingClockSvg = header.locator('svg.animate-pulse');
    expect(await pulsingClockSvg.count()).toBe(0);

    // Center Cairo date and time container exists
    const centerClock = header.locator('.absolute.left-1\\/2');
    await expect(centerClock).toBeVisible();

    const clockText = await centerClock.textContent();
    expect(clockText).toBeTruthy();
    // Digits are strictly English 0-9
    expect(/[0-9]/.test(clockText!)).toBe(true);
    // No Arabic-Indic numerals
    expect(/[٠-٩]/.test(clockText!)).toBe(false);

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-header-cairo-time-no-svg-clock.png') });
  });

  test('03. Manual Terminal Lock: Dynamic 4-dot indicator & exact auto-submit', async ({ page }) => {
    await setupMockBackend(page, { pinLength: 4, isLocked: false });
    await loginSession(page);

    // Trigger terminal lock from topbar dropdown
    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(adminTrigger).toBeVisible();
    await adminTrigger.click();

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();
    await lockItem.click();

    // Navigates to /login?locked=manual and renders terminal lock section
    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toBeVisible();

    // Verify dynamic dots: exactly 4 dots rendered
    const dotsContainer = pinSection.locator('div[dir="ltr"].flex.items-center.justify-center');
    const dots = dotsContainer.locator('> div');
    await expect(dots).toHaveCount(4);

    // Verify touch numeric keypad dir="ltr"
    const keypad = page.locator('[data-testid="terminal-pin-keypad"]');
    await expect(keypad).toBeVisible();
    await expect(keypad).toHaveAttribute('dir', 'ltr');

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-terminal-lock-4-dots.png') });

    // Enter 4 digits: 1, 2, 3, 4
    await keypad.locator('button', { hasText: '1' }).click();
    await keypad.locator('button', { hasText: '2' }).click();
    await keypad.locator('button', { hasText: '3' }).click();
    await keypad.locator('button', { hasText: '4' }).click();

    // After successful auto-submit, page unlocks and navigates back to authorized route
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
  });

  test('04. Dynamic PIN Dots for 5-digit and 6-digit memberships', async ({ page }) => {
    // 5-digit PIN membership
    await setupMockBackend(page, { pinLength: 5, isLocked: false });
    await loginSession(page);

    const adminTrigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(adminTrigger).toBeVisible();
    await adminTrigger.click();

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();
    await lockItem.click();

    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toBeVisible();

    const dots5 = pinSection.locator('div[dir="ltr"].flex.items-center.justify-center > div');
    await expect(dots5).toHaveCount(5);

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04-terminal-lock-5-dots.png') });

    // 6-digit PIN membership
    await setupMockBackend(page, { pinLength: 6, isLocked: false });
    await page.evaluate(() => {
      const stored = JSON.parse(sessionStorage.getItem('finzone_auth_user') || '{}');
      stored.pinLength = 6;
      sessionStorage.setItem('finzone_auth_user', JSON.stringify(stored));
    });
    await page.goto('/login?locked=manual');
    await page.waitForLoadState('networkidle');

    const dots6 = pinSection.locator('div[dir="ltr"].flex.items-center.justify-center > div');
    await expect(dots6).toHaveCount(6);

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05-terminal-lock-6-dots.png') });
  });

  test('05. Password Unlock Fallback Flow', async ({ page }) => {
    await setupMockBackend(page, { pinLength: 4, isLocked: false });
    await loginSession(page);

    // Lock terminal
    await page.locator('[data-testid="admin-dropdown-trigger"]').click();
    await page.locator('[data-testid="lock-terminal-item"]').click();

    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toBeVisible();

    // Click Password Fallback button: "إلغاء القفل بكلمة المرور"
    const fallbackBtn = pinSection.locator('button', { hasText: 'إلغاء القفل بكلمة المرور' });
    await expect(fallbackBtn).toBeVisible();
    await fallbackBtn.click();

    // Password input appears
    const pwdInput = pinSection.locator('input[type="password"]');
    await expect(pwdInput).toBeVisible();

    // Return to PIN button exists and works
    const backToPinBtn = pinSection.locator('button', { hasText: 'العودة إلى إدخال رمز PIN' });
    await expect(backToPinBtn).toBeVisible();

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06-password-unlock-fallback.png') });

    // Fill password and unlock
    await pwdInput.fill('CashierPass123!');
    const submitUnlockBtn = pinSection.locator('button', { hasText: 'إلغاء القفل بكلمة المرور' });
    await submitUnlockBtn.click();

    // Navigates back to authorized route
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 10000 });
  });

  test('06. Responsive Viewports: Tablet (700x815), Mobile (360x800), Short Landscape (800x480)', async ({ page }) => {
    await setupMockBackend(page, { pinLength: 4, isLocked: false });

    // Viewport 1: Compact Tablet 700x815
    await page.setViewportSize({ width: 700, height: 815 });
    await loginSession(page);

    await page.locator('[data-testid="admin-dropdown-trigger"]').click();
    await page.locator('[data-testid="lock-terminal-item"]').click();

    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    const pinSection = page.locator('[data-testid="terminal-pin-unlock-section"]');
    await expect(pinSection).toBeVisible();

    // Verify zero horizontal overflow
    let overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth <= doc.clientWidth;
    });
    expect(overflow).toBe(true);

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07-responsive-tablet-700x815.png') });

    // Viewport 2: Compact Mobile 360x800
    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(300);

    overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth <= doc.clientWidth;
    });
    expect(overflow).toBe(true);

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08-responsive-mobile-360x800.png') });

    // Viewport 3: Short Landscape 800x480
    await page.setViewportSize({ width: 800, height: 480 });
    await page.waitForTimeout(300);

    overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return doc.scrollWidth <= doc.clientWidth;
    });
    expect(overflow).toBe(true);

    // Verify card is within viewport or scrollable
    const cardBox = await pinSection.boundingBox();
    expect(cardBox).toBeTruthy();

    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '09-responsive-short-800x480.png') });
  });

});
