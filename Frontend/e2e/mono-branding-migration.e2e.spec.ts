import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

test.describe('MONO Frontend Branding Migration – Verification & Screenshot Suite', () => {
  const screenshotsDir = 'C:/Users/5g/.gemini/antigravity/brain/1bbf4ccd-e3d2-4116-abbe-aea13e928f43/screenshots/branding';

  test.beforeAll(async () => {
    if (!fs.existsSync(screenshotsDir)) {
      fs.mkdirSync(screenshotsDir, { recursive: true });
    }
  });

  async function setupMockApis(page: any) {
    // Universal API Fallback Mock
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

    // Mock Subscription
    await page.route('**/api/tenant/subscription', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          id: 'sub-audit-001',
          tenantId: 'tenant-audit-001',
          status: 'Active',
          billingCycle: 'Monthly',
          startDateUtc: '2026-01-01T00:00:00Z',
          endDateUtc: '2099-12-31T23:59:59Z',
          autoRenew: true,
          plan: {
            id: 'plan-pro',
            name: 'الخطة الاحترافية',
            code: 'PRO',
            monthlyPrice: 500,
            annualPrice: 5000,
            maxProducts: 10000,
            maxUsers: 10,
            maxMonthlyAiScans: 100,
            maxBranches: 5,
            isActive: true,
            featuresJson: '[]'
          }
        })
      });
    });

    // Mock Dashboard Metrics
    await page.route('**/api/dashboard/metrics**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          todaySales: 125480.00,
          totalRevenue: 852940.50,
          totalTransactions: 342,
          totalItemsSold: 1280,
          lowStockCount: 4,
          outOfStockCount: 1,
          totalCustomers: 580,
          todayCollectedAmount: 95400.00,
          todayRemainingAmount: 30080.00,
          grossProfit: 43918.00,
          averageTransactionValue: 366.90
        })
      });
    });

    // Mock Sales History
    await page.route(/\/api\/v1\/sales(\?.*)?$/, async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          periodTotalAmount: 24580.00,
          periodTotalProfit: 8640.00,
          invoicesCount: 1,
          invoices: [
            {
              id: 'inv-101',
              invoiceNumber: 'INV-20261122-000000001',
              createdAtUtc: '2026-11-22T10:00:00Z',
              createdByName: 'كاشير رئيسي',
              customerName: 'أحمد محمود',
              customerPhone: '01012345678',
              totalAmount: 1850.00,
              paidAmount: 1850.00,
              remainingAmount: 0.00,
              profitAmount: 620.00,
              status: 'Completed',
              paymentStatus: 'Completed',
              paymentMethod: 'Cash',
              itemsCount: 2
            }
          ]
        })
      });
    });

    // Mock Service Catalog for Registration Wizard
    await page.route('**/api/onboarding/services**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          { code: 'POS', name: 'POS', nameAr: 'نقاط البيع', description: 'نظام نقاط البيع السحابي', descriptionAr: 'نظام نقاط البيع السحابي', icon: 'monitor', isAvailable: true, statusBadge: 'Active' },
          { code: 'ECOMMERCE', name: 'E-Comm', nameAr: 'المتجر الإلكتروني', description: '', descriptionAr: '', icon: 'shopping-bag', isAvailable: false, statusBadge: 'ComingSoon' }
        ])
      });
    });
  }

  async function injectAuth(page: any, theme: 'light' | 'dark' = 'light') {
    await page.addInitScript(({ activeTheme }) => {
      const token = 'mock-jwt-token-audit-2026';
      const userInfo = {
        userId: 'user-audit-001',
        phoneNumber: '01012345678',
        role: 'Admin',
        tenantId: 'tenant-audit-001',
        fullName: 'مدير النظام',
        availableStores: [
          { id: 'store-001', storeName: 'MONO الفرع الرئيسي', isDefault: true }
        ],
        permissions: ['*']
      };
      const lockStatus = { isLocked: false };

      localStorage.setItem('finzone_pos_jwt_token', token);
      sessionStorage.setItem('finzone_pos_jwt_token', token);
      localStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
      sessionStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
      localStorage.setItem('finzone_pos_lock_status', JSON.stringify(lockStatus));
      sessionStorage.setItem('finzone_pos_lock_status', JSON.stringify(lockStatus));
      localStorage.setItem('finzone_pos_theme', activeTheme);
      sessionStorage.setItem('finzone_pos_theme', activeTheme);
    }, { activeTheme: theme });
  }

  // ---------------------------------------------------------------------------
  // 1. LOGIN – LIGHT MODE & DARK MODE
  // ---------------------------------------------------------------------------
  test('1. Login Page – Light Mode (MONO Black Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const logo = page.locator('app-brand-logo img');
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('data-theme-logo', 'black');
    const src = await logo.getAttribute('src');
    expect(src).toContain('mono-logo-black.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'login-light.png'),
      fullPage: true
    });
  });

  test('2. Login Page – Dark Mode (MONO Fluorescent Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const logo = page.locator('app-brand-logo img');
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('data-theme-logo', 'fluorescent');
    const src = await logo.getAttribute('src');
    expect(src).toContain('mono-logo-fluorescent.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'login-dark.png'),
      fullPage: true
    });
  });

  // ---------------------------------------------------------------------------
  // 2. REGISTRATION WIZARD – LIGHT MODE & DARK MODE
  // ---------------------------------------------------------------------------
  test('3. Registration Page – Light Mode (MONO Black Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const headerLogo = page.locator('header[role="banner"] app-brand-logo img');
    await expect(headerLogo).toBeVisible();
    await expect(headerLogo).toHaveAttribute('data-theme-logo', 'black');
    const src = await headerLogo.getAttribute('src');
    expect(src).toContain('mono-logo-black.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'registration-light.png'),
      fullPage: true
    });
  });

  test('4. Registration Page – Dark Mode (MONO Fluorescent Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const headerLogo = page.locator('header[role="banner"] app-brand-logo img');
    await expect(headerLogo).toBeVisible();
    await expect(headerLogo).toHaveAttribute('data-theme-logo', 'fluorescent');
    const src = await headerLogo.getAttribute('src');
    expect(src).toContain('mono-logo-fluorescent.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'registration-dark.png'),
      fullPage: true
    });
  });

  // ---------------------------------------------------------------------------
  // 3. SIDEBAR EXPANDED – LIGHT MODE & DARK MODE
  // ---------------------------------------------------------------------------
  test('5. Sidebar Expanded – Light Mode (MONO Black Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await injectAuth(page, 'light');

    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // If sidebar is collapsed, click expand button
    const expandBtn = page.locator('aside button[title="توسيع القائمة الجانبية"]');
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
      await page.waitForTimeout(300);
    }

    const sidebarLogo = page.locator('aside app-brand-logo img');
    await expect(sidebarLogo).toBeVisible();
    await expect(sidebarLogo).toHaveAttribute('data-theme-logo', 'black');
    const src = await sidebarLogo.getAttribute('src');
    expect(src).toContain('mono-logo-black.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'sidebar-expanded-light.png'),
      fullPage: true
    });
  });

  test('6. Sidebar Expanded – Dark Mode (MONO Fluorescent Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await injectAuth(page, 'dark');

    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // If sidebar is collapsed, click expand button
    const expandBtn = page.locator('aside button[title="توسيع القائمة الجانبية"]');
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
      await page.waitForTimeout(300);
    }

    const sidebarLogo = page.locator('aside app-brand-logo img');
    await expect(sidebarLogo).toBeVisible();
    await expect(sidebarLogo).toHaveAttribute('data-theme-logo', 'fluorescent');
    const src = await sidebarLogo.getAttribute('src');
    expect(src).toContain('mono-logo-fluorescent.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'sidebar-expanded-dark.png'),
      fullPage: true
    });
  });

  // ---------------------------------------------------------------------------
  // 4. SIDEBAR COLLAPSED – LIGHT MODE & DARK MODE
  // ---------------------------------------------------------------------------
  test('7. Sidebar Collapsed – Light Mode (Compact MONO Black Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await injectAuth(page, 'light');

    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // If expanded, collapse it
    const collapseBtn = page.locator('aside button[title="طي القائمة الجانبية"]');
    if (await collapseBtn.isVisible()) {
      await collapseBtn.click();
      await page.waitForTimeout(300);
    }

    const compactLogo = page.locator('aside app-brand-logo img');
    await expect(compactLogo).toBeVisible();
    await expect(compactLogo).toHaveAttribute('data-theme-logo', 'black');
    await expect(compactLogo).toHaveAttribute('data-size', 'compact');
    const src = await compactLogo.getAttribute('src');
    expect(src).toContain('mono-logo-black.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'sidebar-collapsed-light.png'),
      fullPage: true
    });
  });

  test('8. Sidebar Collapsed – Dark Mode (Compact MONO Fluorescent Logo)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await injectAuth(page, 'dark');

    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // If expanded, collapse it
    const collapseBtn = page.locator('aside button[title="طي القائمة الجانبية"]');
    if (await collapseBtn.isVisible()) {
      await collapseBtn.click();
      await page.waitForTimeout(300);
    }

    const compactLogo = page.locator('aside app-brand-logo img');
    await expect(compactLogo).toBeVisible();
    await expect(compactLogo).toHaveAttribute('data-theme-logo', 'fluorescent');
    await expect(compactLogo).toHaveAttribute('data-size', 'compact');
    const src = await compactLogo.getAttribute('src');
    expect(src).toContain('mono-logo-fluorescent.png');

    await page.screenshot({
      path: path.join(screenshotsDir, 'sidebar-collapsed-dark.png'),
      fullPage: true
    });
  });

  // ---------------------------------------------------------------------------
  // 5. LIVE THEME SWITCHING & PERSISTENCE VERIFICATION
  // ---------------------------------------------------------------------------
  test('9. Live Theme Toggle & Navigation Persistence', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);

    await page.goto('/login', { waitUntil: 'networkidle' });
    // Explicitly set light theme in page
    await page.evaluate(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(300);

    const logo = page.locator('app-brand-logo img');
    await expect(logo).toHaveAttribute('data-theme-logo', 'black');

    // Click theme toggle to switch to dark mode
    const toggle = page.locator('[data-testid="global-theme-toggle"]');
    await toggle.click();
    await page.waitForTimeout(300);

    // Logo should instantly switch to fluorescent
    await expect(logo).toHaveAttribute('data-theme-logo', 'fluorescent');

    // Verify localStorage was updated to dark by the theme service
    const savedTheme = await page.evaluate(() => localStorage.getItem('finzone_pos_theme'));
    expect(savedTheme).toBe('dark');

    // Reload page -> Dark theme and fluorescent logo must be preserved!
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    const reloadedLogo = page.locator('app-brand-logo img');
    await expect(reloadedLogo).toHaveAttribute('data-theme-logo', 'fluorescent');
  });
});
