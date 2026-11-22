import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const screenshotDir = path.resolve('C:/Users/5g/.gemini/antigravity/brain/0c871245-a41d-4061-a4ac-0367ee51b497/screenshots');

const mockServices = [
  {
    code: 'POS',
    name: 'Point of Sale',
    nameAr: 'نقاط البيع السحابية (POS)',
    description: 'Cloud POS system for retail operations',
    descriptionAr: 'منظومة نقاط بيع سحابية متكاملة لإدارة الكاشير والمبيعات والمخزون والإيصالات الحرارية.',
    icon: 'monitor',
    isAvailable: true,
    statusBadge: 'Active'
  },
  {
    code: 'ECOMMERCE',
    name: 'E-Commerce Storefront',
    nameAr: 'المتجر الإلكتروني المتكامل',
    description: 'Online store and customer orders',
    descriptionAr: 'متجر إلكتروني متصل لمبيعات الأونلاين وربط الطلبات مع المخزون مباشرة.',
    icon: 'shopping-bag',
    isAvailable: false,
    statusBadge: 'ComingSoon'
  }
];

const mockIndustries = [
  {
    code: 'RETAIL_FOOD',
    name: 'Food & Grocery',
    nameAr: 'سوبرماركت ومواد غذائية',
    descriptionAr: 'سوبرماركت، بقالة، ومحلات الأغذية مع دعم الصلاحية والأوزان.',
    icon: 'shopping-cart',
    displayOrder: 1,
    subtypes: [
      {
        code: 'FOOD_SUPERMARKET',
        industryCode: 'RETAIL_FOOD',
        nameAr: 'سوبرماركت وميني ماركت',
        descriptionAr: 'إدارة المنتجات السريعة والموازين وتواريخ الصلاحية.',
        displayOrder: 1,
        defaultCapabilities: ['ExpiryTracking', 'WeightScale', 'BarcodeScanning'],
        defaultConfigurationsJson: '{}'
      }
    ]
  },
  {
    code: 'RETAIL_FASHION',
    name: 'Fashion & Apparel',
    nameAr: 'الملابس والأزياء والأحذية',
    descriptionAr: 'محلات الملابس والأحذية مع دعم المقاسات والألوان.',
    icon: 'tag',
    displayOrder: 2,
    subtypes: [
      {
        code: 'FASHION_CLOTHING',
        industryCode: 'RETAIL_FASHION',
        nameAr: 'متاجر الملابس الجاهزة',
        descriptionAr: 'مصفوفة المقاسات والألوان وإدارة الباركود.',
        displayOrder: 1,
        defaultCapabilities: ['ProductVariants', 'SizeColorMatrix', 'BarcodeScanning'],
        defaultConfigurationsJson: '{}'
      }
    ]
  },
  {
    code: 'RETAIL_ELECTRONICS',
    name: 'Electronics & Hardware',
    nameAr: 'الإلكترونيات والموبايل',
    descriptionAr: 'محلات الهواتف والإلكترونيات مع تتبع السيريال والضمان.',
    icon: 'smartphone',
    displayOrder: 3,
    subtypes: [
      {
        code: 'ELEC_PHONES',
        industryCode: 'RETAIL_ELECTRONICS',
        nameAr: 'متاجر الموبايل والأجهزة',
        descriptionAr: 'تتبع السيريال نمبر والـ IMEI والضمان.',
        displayOrder: 1,
        defaultCapabilities: ['SerialNumberTracking', 'WarrantyTracking', 'BarcodeScanning'],
        defaultConfigurationsJson: '{}'
      }
    ]
  }
];

const mockPlans = [
  {
    id: 'plan-1',
    code: 'Starter',
    name: 'Starter',
    nameAr: 'الخطة الأساسية',
    monthlyPrice: 199,
    annualPrice: 1990,
    maxProducts: 500,
    maxUsers: 2,
    maxBranches: 1,
    maxMonthlyAiScans: 0,
    trialDays: 14,
    features: ['PosSalesCheckout', 'BasicInventory'],
    isRecommended: false
  },
  {
    id: 'plan-2',
    code: 'Professional',
    name: 'Professional',
    nameAr: 'الخطة الاحترافية',
    monthlyPrice: 449,
    annualPrice: 4490,
    maxProducts: 3000,
    maxUsers: 5,
    maxBranches: 2,
    maxMonthlyAiScans: 50,
    trialDays: 14,
    features: ['PosSalesCheckout', 'AdvancedInventory', 'ProductVariants'],
    isRecommended: true
  },
  {
    id: 'plan-3',
    code: 'Enterprise',
    name: 'Enterprise',
    nameAr: 'الخطة المتقدمة',
    monthlyPrice: 899,
    annualPrice: 8990,
    maxProducts: 10000,
    maxUsers: 15,
    maxBranches: 5,
    maxMonthlyAiScans: 200,
    trialDays: 14,
    features: ['PosSalesCheckout', 'AdvancedInventory', 'MultiBranch', 'ProductVariants'],
    isRecommended: false
  }
];

async function setupOnboardingMocks(page: any) {
  await page.route('**/api/v1/onboarding/services', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(mockServices)
    });
  });

  await page.route('**/api/v1/onboarding/industries', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(mockIndustries)
    });
  });

  await page.route('**/api/v1/onboarding/plans', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(mockPlans)
    });
  });
}

test.beforeAll(() => {
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }
});

test.describe('FINZONE – Global Theme, Branding, Registration UI, Form Reset & Layout Audit', () => {

  test('1. Login Page - Visual Branding & Global Theme Toggle (Dark & Light)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // Set dark theme via localStorage
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    // Verify brand wordmark is lowercase 'finzone'
    const wordmark = page.locator('h1:has-text("finzone")');
    await expect(wordmark).toBeVisible();
    const wordmarkText = (await wordmark.textContent())?.trim();
    expect(wordmarkText).toBe('finzone');

    // Verify no logo image exists inside login card
    const logoImg = page.locator('main img');
    await expect(logoImg).toHaveCount(0);

    // Verify fixed global theme toggle exists at top-left
    const themeToggle = page.locator('[data-testid="global-theme-toggle"]');
    await expect(themeToggle).toBeVisible();

    // Dark Mode Screenshot
    await page.screenshot({
      path: path.join(screenshotDir, 'login-dark.png'),
      fullPage: false
    });

    // Toggle to Light Mode
    await themeToggle.click();
    await page.waitForTimeout(300);

    // Verify Light Mode applied on root
    const rootClassLight = await page.evaluate(() => document.documentElement.className);
    expect(rootClassLight).toContain('light');

    // Light Mode Screenshot
    await page.screenshot({
      path: path.join(screenshotDir, 'login-light.png'),
      fullPage: false
    });
  });

  test('2. Registration Step 1 & Step 2 - Viewport Height Fit & Branding (Dark & Light)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupOnboardingMocks(page);

    // Start in Dark Mode
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/register');
    await page.waitForLoadState('networkidle');

    // Verify brand name in header is lowercase 'finzone'
    const brandHeader = page.locator('header[role="banner"] span:has-text("finzone")');
    await expect(brandHeader).toBeVisible();
    const brandText = (await brandHeader.textContent())?.trim();
    expect(brandText).toBe('finzone');

    // Verify no logo image exists in header
    const headerLogo = page.locator('header[role="banner"] img');
    await expect(headerLogo).toHaveCount(0);

    // Verify fixed theme toggle exists outside header
    const globalToggle = page.locator('[data-testid="global-theme-toggle"]');
    await expect(globalToggle).toBeVisible();
    const headerToggle = page.locator('header[role="banner"] [data-testid="global-theme-toggle"]');
    await expect(headerToggle).toHaveCount(0);

    // Verify Step 1 fits inside 1280x800 viewport without vertical scrolling
    const scrollInfoStep1 = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight
    }));
    console.log(`Step 1 Viewport: clientHeight=${scrollInfoStep1.clientHeight}, scrollHeight=${scrollInfoStep1.scrollHeight}`);
    expect(scrollInfoStep1.scrollHeight).toBeLessThanOrEqual(scrollInfoStep1.clientHeight + 5);

    // Step 1 Dark Screenshot
    await page.screenshot({
      path: path.join(screenshotDir, 'registration-step1-dark.png'),
      fullPage: false
    });

    // Switch to Light Mode
    await globalToggle.click();
    await page.waitForTimeout(300);

    // Step 1 Light Screenshot
    await page.screenshot({
      path: path.join(screenshotDir, 'registration-step1-light.png'),
      fullPage: false
    });

    // Advance to Step 2
    const nextBtn = page.locator('footer button:has-text("متابعة الخطوة التالية")');
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Verify Step 2 is active
    await expect(page.locator('h1:has-text("قطاع النشاط التجاري")')).toBeVisible();

    // Verify Step 2 fits inside 1280x800 viewport without vertical scrolling
    const scrollInfoStep2 = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight
    }));
    console.log(`Step 2 Viewport: clientHeight=${scrollInfoStep2.clientHeight}, scrollHeight=${scrollInfoStep2.scrollHeight}`);
    expect(scrollInfoStep2.scrollHeight).toBeLessThanOrEqual(scrollInfoStep2.clientHeight + 5);

    // Step 2 Light Screenshot
    await page.screenshot({
      path: path.join(screenshotDir, 'registration-step2-light.png'),
      fullPage: false
    });

    // Switch to Dark Mode
    await globalToggle.click();
    await page.waitForTimeout(300);

    // Step 2 Dark Screenshot
    await page.screenshot({
      path: path.join(screenshotDir, 'registration-step2-dark.png'),
      fullPage: false
    });
  });

  test('3. Registration Step 5 - Account Fields Fresh Reset & Preservation', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupOnboardingMocks(page);

    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/register');
    await page.waitForLoadState('networkidle');

    // Advance: Step 1 -> Step 2
    await page.locator('footer button:has-text("متابعة الخطوة التالية")').click();
    await page.waitForTimeout(200);

    // Advance: Step 2 -> Step 3
    await page.locator('footer button:has-text("متابعة الخطوة التالية")').click();
    await page.waitForTimeout(200);

    // Advance: Step 3 -> Step 4
    await page.locator('footer button:has-text("متابعة الخطوة التالية")').click();
    await page.waitForTimeout(200);

    // Advance: Step 4 -> Step 5
    await page.locator('footer button:has-text("متابعة الخطوة التالية")').click();
    await page.waitForTimeout(200);

    // Verify Step 5 is active
    await expect(page.locator('h1:has-text("بيانات الحساب")')).toBeVisible();

    // Verify sensitive fields are initially completely EMPTY on fresh entry
    const fullNameInput = page.locator('input[formControlName="fullName"]');
    const phoneInput = page.locator('input[formControlName="phoneNumber"]');
    const passwordInput = page.locator('input[formControlName="password"]');

    expect(await fullNameInput.inputValue()).toBe('');
    expect(await phoneInput.inputValue()).toBe('');
    expect(await passwordInput.inputValue()).toBe('');

    // Verify autocomplete attributes
    expect(await phoneInput.getAttribute('autocomplete')).toBe('tel');
    expect(await passwordInput.getAttribute('autocomplete')).toBe('new-password');

    // Capture Fresh Account Fields screenshot
    await page.screenshot({
      path: path.join(screenshotDir, 'registration-step5-account-fresh.png'),
      fullPage: false
    });

    // Enter values to test in-session preservation
    await fullNameInput.fill('أحمد محمود');
    await phoneInput.fill('01012345678');
    await passwordInput.fill('SecurePass123');

    // Step back to Step 4
    await page.locator('footer button:has-text("الرجوع للخلف")').click();
    await page.waitForTimeout(200);
    await expect(page.locator('h1:has-text("خطة الاشتراك")')).toBeVisible();

    // Step forward back to Step 5
    await page.locator('footer button:has-text("متابعة الخطوة التالية")').click();
    await page.waitForTimeout(200);
    await expect(page.locator('h1:has-text("بيانات الحساب")')).toBeVisible();

    // Verify values are preserved during active session navigation
    expect(await fullNameInput.inputValue()).toBe('أحمد محمود');
    expect(await phoneInput.inputValue()).toBe('01012345678');
    expect(await passwordInput.inputValue()).toBe('SecurePass123');
  });

  test('4. Sidebar Branding - Expanded & Collapsed (Dark & Light)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // Mock API responses for fast standalone rendering
    await page.route('**/api/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([])
      });
    });

    // Mock authentication session to enter authenticated shell
    await page.addInitScript(() => {
      const token = 'mock-valid-jwt-token-theme-audit';
      const userInfo = {
        userId: 1,
        role: 'TenantOwner',
        username: 'admin',
        fullName: 'مدير النظام',
        phoneNumber: '01004799796',
        assignedSections: ['Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings', 'Dashboard'],
        expiresAtUtc: '2099-12-31T23:59:59Z',
        tenantId: 'tenant-audit-001',
        sessionId: 'session-audit-001',
        requiresPinEnrollment: false,
        availableStores: [{ tenantId: 'tenant-audit-001', storeName: 'فرع القاهرة الرئيسي', isCurrent: true }]
      };
      const lockStatus = { isLocked: false };
      localStorage.setItem('finzone_pos_jwt_token', token);
      sessionStorage.setItem('finzone_pos_jwt_token', token);
      localStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
      sessionStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
      localStorage.setItem('finzone_pos_lock_status', JSON.stringify(lockStatus));
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/pos');
    await page.waitForLoadState('networkidle');

    // 1. Sidebar starts in Collapsed Dark state by default on desktop
    const expandBtn = page.locator('aside button[title*="توسيع القائمة الجانبية"]');
    await expect(expandBtn).toBeVisible();

    // Verify no logo image exists in collapsed sidebar
    await expect(page.locator('aside .h-16 img')).toHaveCount(0);

    // Capture Sidebar Collapsed Dark
    await page.screenshot({
      path: path.join(screenshotDir, 'sidebar-collapsed-dark.png'),
      fullPage: false
    });

    // 2. Expand Sidebar to verify lowercase 'finzone' branding
    await expandBtn.click();
    await page.waitForTimeout(300);

    // Verify Sidebar header displays lowercase 'finzone'
    const sidebarBrand = page.locator('aside h1:has-text("finzone")');
    await expect(sidebarBrand).toBeVisible();
    const brandText = (await sidebarBrand.textContent())?.trim();
    expect(brandText).toBe('finzone');

    // Verify no logo image exists in expanded sidebar header
    await expect(page.locator('aside .h-16 img')).toHaveCount(0);

    // Capture Sidebar Expanded Dark
    await page.screenshot({
      path: path.join(screenshotDir, 'sidebar-expanded-dark.png'),
      fullPage: false
    });

    // 3. Toggle to Light Mode via AppHeader
    const headerThemeToggle = page.locator('[data-testid="theme-toggle-button"]');
    await headerThemeToggle.click();
    await page.waitForTimeout(300);

    // Capture Sidebar Expanded Light
    await page.screenshot({
      path: path.join(screenshotDir, 'sidebar-expanded-light.png'),
      fullPage: false
    });

    // 4. Collapse Sidebar in Light Mode
    const collapseBtn = page.locator('aside button[title*="طي القائمة الجانبية"]');
    await collapseBtn.click();
    await page.waitForTimeout(300);

    // Capture Sidebar Collapsed Light
    await page.screenshot({
      path: path.join(screenshotDir, 'sidebar-collapsed-light.png'),
      fullPage: false
    });
  });
});
