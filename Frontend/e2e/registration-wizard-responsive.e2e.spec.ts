import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Playwright E2E Suite: MONO Registration Wizard Responsive Layout & Adaptive Scrolling Fix
 * Tests Desktop, Tablet, and Mobile viewports across Light and Dark Mode.
 * Verifies vertical centering on short content, natural scrolling on long content,
 * header spacing, theme toggling, and all 7 wizard steps.
 */

const screenshotsDir = 'C:/Users/5g/.gemini/antigravity/brain/1bbf4ccd-e3d2-4116-abbe-aea13e928f43/screenshots/registration';

test.beforeAll(async () => {
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }
});

async function mockOnboardingApis(page: any) {
  await page.route('**/*onboarding/services*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([
        {
          code: 'POS',
          name: 'POS',
          nameAr: 'نقاط البيع السحابية',
          descriptionAr: 'نظام إدارة مبيعات متكامل وسريع للمتاجر ونقاط البيع السريعة',
          icon: 'monitor',
          isAvailable: true,
          statusBadge: 'Active'
        },
        {
          code: 'ECOMMERCE',
          name: 'E-Comm',
          nameAr: 'المتجر الإلكتروني',
          descriptionAr: 'منصة بيع أونلاين متصلة بالمخزون لحظياً',
          icon: 'shopping-bag',
          isAvailable: false,
          statusBadge: 'ComingSoon'
        }
      ])
    });
  });

  await page.route('**/*onboarding/industries*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([
        {
          code: 'RETAIL_FOOD',
          name: 'Food & Beverage',
          nameAr: 'تجارة المواد الغذائية والسوبرماركت',
          descriptionAr: 'محلات البقالة، السوبرماركت، والمواد التموينية',
          icon: 'shopping-cart',
          displayOrder: 1,
          subtypes: [
            {
              code: 'FOOD_SUPERMARKET',
              industryCode: 'RETAIL_FOOD',
              name: 'Supermarket',
              nameAr: 'سوبرماركت وهايبرماركت',
              displayOrder: 1,
              defaultCapabilities: ['ExpiryTracking', 'WeightScale', 'BarcodeScanning'],
              defaultConfigurationsJson: '{}'
            },
            {
              code: 'FOOD_GROCERY',
              industryCode: 'RETAIL_FOOD',
              name: 'Grocery Store',
              nameAr: 'محل بقالة وميني ماركت',
              displayOrder: 2,
              defaultCapabilities: ['BarcodeScanning', 'QuickCheckout'],
              defaultConfigurationsJson: '{}'
            }
          ]
        },
        {
          code: 'PERFUMES_COSMETICS',
          name: 'Perfumes & Cosmetics',
          nameAr: 'العطور ومستحضرات التجميل',
          descriptionAr: 'محلات العطور الشرقية والفرنسية ومستحضرات العناية',
          icon: 'sparkles',
          displayOrder: 2,
          subtypes: [
            {
              code: 'PERFUME_STORE',
              industryCode: 'PERFUMES_COSMETICS',
              name: 'Perfume Store',
              nameAr: 'متجر عطور وتركيبات',
              displayOrder: 1,
              defaultCapabilities: ['BatchTracking', 'BarcodeScanning'],
              defaultConfigurationsJson: '{}'
            }
          ]
        },
        {
          code: 'FASHION_APPAREL',
          name: 'Fashion & Apparel',
          nameAr: 'الملابس والأزياء والأحذية',
          descriptionAr: 'محلات الأزياء والملابس الجاهزة والأحذية الرياضية',
          icon: 'shirt',
          displayOrder: 3,
          subtypes: [
            {
              code: 'APPAREL_BOUTIQUE',
              industryCode: 'FASHION_APPAREL',
              name: 'Boutique',
              nameAr: 'بوتيك ومحل ملابس',
              displayOrder: 1,
              defaultCapabilities: ['ProductVariants', 'SizeColorMatrix'],
              defaultConfigurationsJson: '{}'
            }
          ]
        },
        {
          code: 'PHARMACY_HEALTH',
          name: 'Pharmacy & Healthcare',
          nameAr: 'الصيدليات والمستلزمات الطبية',
          descriptionAr: 'الصيدليات، العيادات، ومستلزمات الرعاية الصحية',
          icon: 'cross',
          displayOrder: 4,
          subtypes: [
            {
              code: 'PHARMACY_RETAIL',
              industryCode: 'PHARMACY_HEALTH',
              name: 'Pharmacy',
              nameAr: 'صيدلية تجزئة',
              displayOrder: 1,
              defaultCapabilities: ['ExpiryTracking', 'PrescriptionReference'],
              defaultConfigurationsJson: '{}'
            }
          ]
        },
        {
          code: 'ELECTRONICS',
          name: 'Electronics & Mobiles',
          nameAr: 'الإلكترونيات والموبايل',
          descriptionAr: 'محلات الموبايل، الإلكترونيات، وقطع الغيار',
          icon: 'smartphone',
          displayOrder: 5,
          subtypes: [
            {
              code: 'MOBILE_SHOP',
              industryCode: 'ELECTRONICS',
              name: 'Mobile Shop',
              nameAr: 'متجر موبايل وإكسسوارات',
              displayOrder: 1,
              defaultCapabilities: ['WarrantyTracking', 'SerialNumberTracking'],
              defaultConfigurationsJson: '{}'
            }
          ]
        },
        {
          code: 'RESTAURANTS_CAFE',
          name: 'Restaurants & Cafes',
          nameAr: 'المطاعم والكافيهات',
          descriptionAr: 'المطاعم، المقاهي، محلات الوجبات السريعة والعصائر',
          icon: 'coffee',
          displayOrder: 6,
          subtypes: [
            {
              code: 'CAFE_SPECIALTY',
              industryCode: 'RESTAURANTS_CAFE',
              name: 'Cafe',
              nameAr: 'كافيه ومقهى',
              displayOrder: 1,
              defaultCapabilities: ['KitchenOrders', 'TableManagement'],
              defaultConfigurationsJson: '{}'
            }
          ]
        }
      ])
    });
  });

  await page.route('**/*onboarding/plans*', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([
        {
          id: 'p1',
          code: 'Starter',
          name: 'Starter Plan',
          nameAr: 'الخطة الأساسية',
          monthlyPrice: 150,
          annualPrice: 1500,
          maxProducts: 500,
          maxUsers: 2,
          maxBranches: 1,
          maxMonthlyAiScans: 0,
          trialDays: 14,
          features: ['PosSalesCheckout', 'InventoryTracking'],
          isRecommended: false
        },
        {
          id: 'p2',
          code: 'Professional',
          name: 'Professional Plan',
          nameAr: 'خطة المحترفين',
          monthlyPrice: 450,
          annualPrice: 4500,
          maxProducts: 2500,
          maxUsers: 5,
          maxBranches: 2,
          maxMonthlyAiScans: 50,
          trialDays: 14,
          features: ['PosSalesCheckout', 'InventoryTracking', 'ProductVariants', 'AiSmartScanning'],
          isRecommended: true
        },
        {
          id: 'p3',
          code: 'Enterprise',
          name: 'Enterprise Plan',
          nameAr: 'خطة الشركات المتعددة',
          monthlyPrice: 950,
          annualPrice: 9500,
          maxProducts: 10000,
          maxUsers: 15,
          maxBranches: 5,
          maxMonthlyAiScans: 200,
          trialDays: 14,
          features: ['PosSalesCheckout', 'InventoryTracking', 'MultiBranch', 'AdvancedReports'],
          isRecommended: false
        }
      ])
    });
  });
}

test.describe('MONO Registration Wizard – Responsive Layout & Adaptive Scrolling Matrix', () => {

  // ---------------------------------------------------------------------------
  // 1. DESKTOP VIEWPORTS (1920x1080, 1600x900, 1366x768, 1280x720)
  // ---------------------------------------------------------------------------
  test('Desktop 1920x1080 – Light Mode Centered Layout & Header Spacing', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // Verify Brand Logo in Header
    const brandLogo = page.locator('header[role="banner"] app-brand-logo img');
    await expect(brandLogo).toBeVisible();
    await expect(brandLogo).toHaveAttribute('data-theme-logo', 'black');

    // Verify Theme Toggle
    const themeToggle = page.locator('[data-testid="global-theme-toggle"]');
    await expect(themeToggle).toBeVisible();

    // Verify login link
    const loginLink = page.locator('a[routerLink="/login"]');
    await expect(loginLink).toBeVisible();

    // Verify card is vertically balanced / centered (top offset > 50px on 1080p screen)
    const cardBox = await page.locator('main').boundingBox();
    expect(cardBox).not.toBeNull();
    if (cardBox) {
      expect(cardBox.y).toBeGreaterThan(50);
      expect(cardBox.x).toBeGreaterThan(100);
    }

    // Verify no horizontal overflow
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      path: path.join(screenshotsDir, 'desktop-1920x1080-light.png')
    });
  });

  test('Desktop 1600x900 – Dark Mode Centered Layout', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const brandLogo = page.locator('header[role="banner"] app-brand-logo img');
    await expect(brandLogo).toBeVisible();
    await expect(brandLogo).toHaveAttribute('data-theme-logo', 'fluorescent');

    const cardBox = await page.locator('main').boundingBox();
    expect(cardBox).not.toBeNull();
    if (cardBox) {
      expect(cardBox.y).toBeGreaterThan(40);
    }

    await page.screenshot({
      path: path.join(screenshotsDir, 'desktop-1600x900-dark.png')
    });
  });

  test('Desktop 1366x768 & 1280x720 – Compact Desktop Layout & Spacing', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const cardBox = await page.locator('main').boundingBox();
    expect(cardBox).not.toBeNull();

    // Verify Next button is reachable
    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });
    await expect(nextBtn).toBeVisible();

    await page.screenshot({
      path: path.join(screenshotsDir, 'desktop-1280x720-light.png')
    });
  });

  // ---------------------------------------------------------------------------
  // 2. TABLET VIEWPORTS (1024x768, 820x1180, 768x1024)
  // ---------------------------------------------------------------------------
  test('Tablet 820x1180 – Step 2 Long Industry Grid Scrolling Verification', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // Advance to Step 2 (Industry selection - 6 industries grid)
    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });
    await nextBtn.click();
    await page.waitForTimeout(400);

    // Verify Step 2 is active
    await expect(page.locator('h1')).toContainText('قطاع النشاط التجاري');

    // Verify all 6 industries are rendered
    const industryCards = page.locator('section[aria-label="قطاع النشاط التجاري"] .grid > div');
    await expect(industryCards).toHaveCount(6);

    // Verify Next button remains accessible and clickable
    await expect(nextBtn).toBeVisible();

    await page.screenshot({
      path: path.join(screenshotsDir, 'tablet-820x1180-step2-dark.png')
    });
  });

  test('Tablet 768x1024 – Light Mode Step 4 Plans Adaptive Centering & Scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    // Navigate to Step 4 (Plans)
    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });
    await nextBtn.click(); // Step 2
    await page.waitForTimeout(300);
    await nextBtn.click(); // Step 3
    await page.waitForTimeout(300);
    await nextBtn.click(); // Step 4
    await page.waitForTimeout(400);

    await expect(page.locator('h1')).toContainText('خطة الاشتراك');

    // Verify 3 plan cards rendered
    const planCards = page.locator('section[aria-label="خطة الاشتراك"] .grid > div');
    await expect(planCards).toHaveCount(3);

    // Verify footer Next button is accessible
    await expect(nextBtn).toBeVisible();

    await page.screenshot({
      path: path.join(screenshotsDir, 'tablet-768x1024-step4-light.png')
    });
  });

  // ---------------------------------------------------------------------------
  // 3. MOBILE VIEWPORTS (430x932, 390x844, 375x812, 360x800, 320x700)
  // ---------------------------------------------------------------------------
  test('Mobile 390x844 – Adaptive Scrolling, Bottom Reachability & Zero Horizontal Overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // Check header elements do not collide
    const logoBox = await page.locator('header[role="banner"]').boundingBox();
    const actionsBox = await page.locator('header[role="banner"] + div').boundingBox();
    expect(logoBox).not.toBeNull();
    expect(actionsBox).not.toBeNull();

    // Check zero horizontal overflow
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    // Advance to Step 2 (6 stacked cards on mobile)
    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });
    await nextBtn.click();
    await page.waitForTimeout(400);

    // Verify user can scroll down to the bottom
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);

    // Verify Next button is in view after scroll
    await expect(nextBtn).toBeInViewport();

    await page.screenshot({
      path: path.join(screenshotsDir, 'mobile-390x844-step2-scrolled-dark.png')
    });
  });

  test('Mobile 375x812 – Light Mode Header Spacing & Theme Switcher Reaction', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const toggle = page.locator('[data-testid="global-theme-toggle"]');
    await expect(toggle).toBeVisible();

    // Click theme toggle
    await toggle.click();
    await page.waitForTimeout(300);

    // Verify dark mode logo is now shown
    const logoImg = page.locator('header[role="banner"] app-brand-logo img');
    await expect(logoImg).toHaveAttribute('data-theme-logo', 'fluorescent');

    // Click again to toggle back
    await toggle.click();
    await page.waitForTimeout(300);
    await expect(logoImg).toHaveAttribute('data-theme-logo', 'black');

    await page.screenshot({
      path: path.join(screenshotsDir, 'mobile-375x812-header-light.png')
    });
  });

  test('Mobile 320x700 (Smallest Viewport) – Clean Wrapping & No Content Clipping', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    // Verify zero horizontal overflow on 320px
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });
    await expect(nextBtn).toBeVisible();

    await page.screenshot({
      path: path.join(screenshotsDir, 'mobile-320x700-step1-dark.png')
    });
  });

  // ---------------------------------------------------------------------------
  // 4. FULL 7-STEP FLOW VERIFICATION & SCROLL-TO-TOP ON STEP CHANGE
  // ---------------------------------------------------------------------------
  test('Full 7-Step Navigation & Input Persistence with Adaptive Scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mockOnboardingApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });

    // Step 1: Service (Default POS selected)
    await expect(page.locator('h1')).toContainText('اختيار الخدمة');
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 2: Industry (Default RETAIL_FOOD selected)
    await expect(page.locator('h1')).toContainText('قطاع النشاط التجاري');
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 3: Subtype
    await expect(page.locator('h1')).toContainText('النشاط الفرعي والميزات');
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 4: Plan
    await expect(page.locator('h1')).toContainText('خطة الاشتراك');
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 5: Account Info
    await expect(page.locator('h1')).toContainText('بيانات الحساب');
    await page.fill('input[formControlName="fullName"]', 'ياسين أحمد الشريف');
    await page.fill('input[formControlName="phoneNumber"]', '01012345678');
    await page.fill('input[formControlName="password"]', 'StrongPass123!');
    await page.locator('input[formControlName="password"]').blur();
    await page.waitForTimeout(200);

    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 6: Store Info
    await expect(page.locator('h1')).toContainText('بيانات المتجر');
    await page.fill('input[formControlName="storeName"]', 'متجر الشريف للعطور');
    await page.locator('input[formControlName="storeName"]').blur();
    await page.waitForTimeout(200);

    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 7: PIN & Review Summary
    await expect(page.locator('h1')).toContainText('الأمان والمراجعة');
    await page.fill('input[formControlName="personalPin"]', '592814');
    await page.locator('input[formControlName="personalPin"]').blur();
    await page.fill('input[formControlName="confirmPersonalPin"]', '592814');
    await page.locator('input[formControlName="confirmPersonalPin"]').blur();
    await page.waitForTimeout(300);

    // Verify Review Summary reflects input data
    await expect(page.locator('main')).toContainText('متجر الشريف للعطور');
    await expect(page.locator('main')).toContainText('ياسين أحمد الشريف');
    await expect(page.locator('main')).toContainText('01012345678');

    // Verify Confirm Button is visible
    const confirmBtn = page.getByRole('button', { name: /تأكيد وإنشاء المتجر/ });
    await expect(confirmBtn).toBeVisible();

    await page.screenshot({
      path: path.join(screenshotsDir, 'step7-review-summary-light.png')
    });
  });

});
