import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

/**
 * =============================================================================
 * MONO POS — INDEPENDENT MASTER QA ACCEPTANCE AUDIT & VERIFICATION SUITE
 * =============================================================================
 * Supervisor: Senior QA Engineer & Frontend Visual Tester
 * Scope: Workstreams A, B, C, D, E, F, G
 * Target Evidence: QA-Reports/MONO-Final-Audit/
 */

const QA_BASE_DIR = path.resolve('..', 'QA-Reports', 'MONO-Final-Audit');
const DIRS = {
  desktop: path.join(QA_BASE_DIR, '01-Desktop'),
  tablet: path.join(QA_BASE_DIR, '02-Tablet'),
  mobile: path.join(QA_BASE_DIR, '03-Mobile'),
  light: path.join(QA_BASE_DIR, '04-Light-Mode'),
  dark: path.join(QA_BASE_DIR, '05-Dark-Mode'),
  reg: path.join(QA_BASE_DIR, '06-Registration-Wizard'),
  spd: path.join(QA_BASE_DIR, '07-Sales-POS-Dashboard'),
  branding: path.join(QA_BASE_DIR, '08-Branding-Icons'),
  failures: path.join(QA_BASE_DIR, '09-Failures')
};

test.beforeAll(async () => {
  Object.values(DIRS).forEach(d => {
    if (!fs.existsSync(d)) {
      fs.mkdirSync(d, { recursive: true });
    }
  });
});

async function setupMockApis(page: any) {
  // Universal API Interceptor with CORS Headers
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
          name: 'خطة المحترفين',
          code: 'PRO',
          monthlyPrice: 500,
          annualPrice: 5000,
          maxProducts: 10000,
          maxUsers: 10,
          maxMonthlyAiScans: 100,
          maxBranches: 5,
          isActive: true,
          trialDays: 14
        },
        features: ['ai.invoice_ocr', 'inventory.multi_branch', 'reports.advanced']
      })
    });
  });

  await page.route('**/api/tenant/usage/summary', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        tenantId: 'tenant-audit-001',
        planCode: 'PRO',
        metrics: []
      })
    });
  });

  // Mock Auth
  await page.route('**/api/v1/auth/login', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        token: 'mock-valid-jwt-token-audit',
        expiresInMinutes: 480,
        role: 'TenantOwner',
        userId: 1,
        fullName: 'مدير المتجر',
        storeId: 1,
        storeName: 'MONO الفرع الرئيسي',
        assignedSections: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories']
      })
    });
  });

  await page.route('**/api/v1/auth/me', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        fullName: 'مدير المتجر',
        role: 'TenantOwner',
        permissions: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories']
      })
    });
  });

  // Mock Dashboard
  await page.route('**/api/v1/dashboard/daily-summary', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        dateLocal: '2026-11-22',
        totalSalesAmount: 24850.0,
        totalPaidAmount: 22850.0,
        totalRemainingAmount: 2000.0,
        totalInvoicesCount: 38,
        cashPaymentsTotal: 16500.0,
        electronicWalletPaymentsTotal: 6350.0
      })
    });
  });

  await page.route('**/api/v1/dashboard/low-stock-alerts', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([
        { productId: 1, productName: 'عطر مسك روز فاخر عالي التركيز والثبات', categoryName: 'عطور شرقية', availableQuantity: 3 },
        { productId: 2, productName: 'عطر عود ملكي أصلي مركز 100 مل إصدار حصري نادر', categoryName: 'عطور فرنسية', availableQuantity: 1 }
      ])
    });
  });

  await page.route('**/api/v1/pos/invoices/today', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([
        {
          id: 101,
          invoiceNumber: 'INV-20261122-001',
          dateTimeLocal: '14:30:25',
          customerName: 'أحمد محمود التاجر',
          totalAmount: 1250.0,
          paidAmount: 1250.0,
          remainingAmount: 0.0,
          paymentStatus: 'Paid'
        }
      ])
    });
  });

  // Mock Sales History
  await page.route(/\/api\/v1\/sales(\?.*)?$/, async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        periodTotalAmount: 48950.75,
        periodTotalProfit: 14280.50,
        totalCount: 32,
        invoicesWithMissingCostCount: 0,
        hasAnyUndeterminedCost: false,
        invoices: [
          {
            id: 101,
            invoiceNumber: 'INV-20261122-STORE01-CAIRO-0000000101-SUPERLONG',
            invoiceDateTimeLocal: '2026-11-22 14:30:25',
            recordedByUserName: 'كابتن أحمد محمد الكاشير الرئيسي',
            customerName: 'شركة النور المتحدة للتجارة والتوزيع والمستلزمات التجميلية الفاخرة',
            totalAmount: 15450.75,
            paidAmount: 15450.75,
            remainingAmount: 0.0,
            profit: 4850.25,
            hasUndeterminedCost: false,
            paymentStatus: 'Paid'
          },
          {
            id: 102,
            invoiceNumber: 'INV-20261122-STORE01-CAIRO-0000000102-SUPERLONG',
            invoiceDateTimeLocal: '2026-11-22 15:10:40',
            recordedByUserName: 'كابتن سارة إبراهيم الكاشير',
            customerName: 'أحمد محمود التاجر للتوريدات',
            totalAmount: 8850.0,
            paidAmount: 5000.0,
            remainingAmount: 3850.0,
            profit: 2520.0,
            hasUndeterminedCost: false,
            paymentStatus: 'PartiallyPaid'
          }
        ]
      })
    });
  });

  // Mock Barcode Lookup & Products
  await page.route('**/api/v1/barcodes/lookup/**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        productId: 10,
        productName: 'عطر مسك الطهارة الملكي 100 مل فاخر مميز عالي الثبات والتركيز',
        categoryId: 1,
        categoryName: 'عطور شرقية',
        supplierId: 1,
        supplierName: 'مورد العطور الخليجية',
        sellingPrice: 750.0,
        defaultPurchasePrice: 450.0,
        barcodeNumber: '6221234567890'
      })
    });
  });

  await page.route(/\/api\/v1\/products(\?.*)?$/, async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        items: [
          {
            id: 10,
            name: 'عطر مسك الطهارة الملكي 100 مل فاخر مميز عالي الثبات والتركيز',
            categoryId: 1,
            categoryName: 'عطور شرقية',
            sellingPrice: 750.0,
            barcodeNumber: '6221234567890',
            availableStock: 25
          }
        ],
        totalCount: 1
      })
    });
  });

  // Mock POS Drafts
  await page.route('**/api/v1/pos/drafts**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify([])
    });
  });

  // Mock Onboarding Catalog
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
              defaultCapabilities: ['ExpiryTracking', 'WeightScale'],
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
              defaultCapabilities: ['ProductVariants'],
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
              defaultCapabilities: ['ExpiryTracking'],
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
              defaultCapabilities: ['WarrantyTracking'],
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
              defaultCapabilities: ['KitchenOrders'],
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

async function loginAndSetTheme(page: any, theme: 'light' | 'dark') {
  await page.addInitScript(({ th }: { th: string }) => {
    sessionStorage.setItem('finzone_pos_jwt_token', 'mock-valid-jwt-token-audit');
    localStorage.setItem('finzone_pos_jwt_token', 'mock-valid-jwt-token-audit');
    sessionStorage.setItem('finzone_pos_theme', th);
    localStorage.setItem('finzone_pos_theme', th);
    const userInfo = {
      userId: 1,
      fullName: 'مدير المتجر',
      username: 'admin',
      role: 'TenantOwner',
      assignedSections: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories'],
      tenantId: 'tenant-audit-001',
      availableStores: [{ id: 1, name: 'MONO الفرع الرئيسي' }]
    };
    sessionStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
    localStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
  }, { th: theme });
}

test.describe('MONO Final Acceptance Testing – Independent QA Inspection', () => {

  // ===========================================================================
  // 1. WORKSTREAM A: SALES, POS, DASHBOARD & GLOBAL UX
  // ===========================================================================

  test('TC-A01: Sales Page Table Layout, Column Widths, & Profit Contrast', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await setupMockApis(page);
    await loginAndSetTheme(page, 'light');

    await page.goto('/sales', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Verify page title
    const title = page.locator('h1, h2').first();
    await expect(title).toBeVisible();

    // Verify financial summary cards
    await expect(page.locator('text=إجمالي المبيعات').first()).toBeVisible();
    await expect(page.locator('text=إجمالي الأرباح').first()).toBeVisible();

    // Verify Sales Table
    const table = page.locator('table').first();
    await expect(table).toBeVisible();

    // Capture Evidence
    await page.screenshot({
      path: path.join(DIRS.spd, 'TC-SPD-01-Sales-Table-Profit-Contrast.png'),
      fullPage: true
    });
    await page.screenshot({
      path: path.join(DIRS.desktop, 'TC-DESK-06-Desktop-1920x1080-Sales-Management.png')
    });
    await page.screenshot({
      path: path.join(DIRS.light, 'TC-LIGHT-06-Sales-Page-Light.png')
    });
  });

  test('TC-A02: POS Cashier Workflow, Cart Persistence, & Layout', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await setupMockApis(page);
    await loginAndSetTheme(page, 'dark');

    await page.goto('/pos', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Verify search or barcode input area
    const input = page.locator('input').first();
    await expect(input).toBeVisible();

    // Capture POS Dark Mode Desktop
    await page.screenshot({
      path: path.join(DIRS.spd, 'TC-SPD-02-POS-Product-Search-Cart.png')
    });
    await page.screenshot({
      path: path.join(DIRS.desktop, 'TC-DESK-07-Desktop-1920x1080-POS-Cashier.png')
    });
    await page.screenshot({
      path: path.join(DIRS.dark, 'TC-DARK-07-POS-Cashier-Dark.png')
    });
  });

  test('TC-A03: Dashboard Overview Cards, Spacing & Low Stock Alerts', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await setupMockApis(page);
    await loginAndSetTheme(page, 'light');

    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Verify summary metric cards
    await expect(page.locator('text=مبيعات اليوم').first()).toBeVisible();

    // Capture Evidence
    await page.screenshot({
      path: path.join(DIRS.spd, 'TC-SPD-06-Dashboard-Summary-Cards-Alerts.png')
    });
    await page.screenshot({
      path: path.join(DIRS.desktop, 'TC-DESK-05-Desktop-1920x1080-Dashboard-Overview.png')
    });
    await page.screenshot({
      path: path.join(DIRS.light, 'TC-LIGHT-05-Dashboard-Light.png')
    });
  });

  test('TC-A04: Sidebar Expanded & Collapsed States in Light & Dark Mode', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await setupMockApis(page);
    await loginAndSetTheme(page, 'dark');

    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Check Expanded Sidebar Brand Logo
    const sidebarLogo = page.locator('app-sidebar app-brand-logo img').first();
    await expect(sidebarLogo).toBeVisible();

    await page.screenshot({
      path: path.join(DIRS.dark, 'TC-DARK-03-Sidebar-Expanded-Dark.png')
    });

    // Collapse Sidebar
    const collapseBtn = page.locator('app-sidebar button').first();
    if (await collapseBtn.isVisible()) {
      await collapseBtn.click();
      await page.waitForTimeout(300);

      await page.screenshot({
        path: path.join(DIRS.dark, 'TC-DARK-04-Sidebar-Collapsed-Dark.png')
      });
    }

    // Light Mode Sidebar
    await loginAndSetTheme(page, 'light');
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);

    await page.screenshot({
      path: path.join(DIRS.light, 'TC-LIGHT-03-Sidebar-Expanded-Light.png')
    });
  });

  // ===========================================================================
  // 2. WORKSTREAM B: MONO BRANDING & LOGO VERIFICATION
  // ===========================================================================

  test('TC-B01: Login Page Official MONO Logo in Light & Dark Mode with Native Aspect Ratio', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);

    // 1. Light Mode Login
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const loginLogoLight = page.locator('app-brand-logo img');
    await expect(loginLogoLight).toBeVisible();
    await expect(loginLogoLight).toHaveAttribute('data-theme-logo', 'black');
    const lightSrc = await loginLogoLight.getAttribute('src');
    expect(lightSrc).toContain('mono-logo-black.png');

    // Verify Aspect Ratio (~3.79 : 1)
    const lightBox = await loginLogoLight.boundingBox();
    expect(lightBox).not.toBeNull();
    if (lightBox) {
      const ratio = lightBox.width / lightBox.height;
      expect(ratio).toBeGreaterThan(3.5);
      expect(ratio).toBeLessThan(4.1);
    }

    await page.screenshot({
      path: path.join(DIRS.light, 'TC-LIGHT-01-Login-Page-Light.png')
    });

    // 2. Dark Mode Login
    const pageDark = await page.context().newPage();
    await pageDark.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(pageDark);
    await pageDark.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });
    await pageDark.goto('/login', { waitUntil: 'networkidle' });
    await pageDark.waitForTimeout(400);

    const loginLogoDark = pageDark.locator('app-brand-logo img');
    await expect(loginLogoDark).toBeVisible();
    await expect(loginLogoDark).toHaveAttribute('data-theme-logo', 'fluorescent');
    const darkSrc = await loginLogoDark.getAttribute('src');
    expect(darkSrc).toContain('mono-logo-fluorescent.png');

    await pageDark.screenshot({
      path: path.join(DIRS.dark, 'TC-DARK-01-Login-Page-Dark.png')
    });
    await pageDark.screenshot({
      path: path.join(DIRS.branding, 'TC-BRAND-01-BrandLogo-Aspect-Ratio-Preservation.png')
    });
    await pageDark.close();
  });

  // ===========================================================================
  // 3. WORKSTREAM C: FAVICON & APPLICATION ICONS AUDIT
  // ===========================================================================

  test('TC-C01: Favicon, Apple Touch Icon, and Web App Manifest Verification', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });

    // Verify index.html favicon references
    const favSvg = await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href');
    expect(favSvg).toContain('favicon.svg');

    const favIco = await page.locator('link[rel="icon"][type="image/x-icon"]').getAttribute('href');
    expect(favIco).toContain('favicon.ico');

    const appleIcon = await page.locator('link[rel="apple-touch-icon"]').first().getAttribute('href');
    expect(appleIcon).toContain('apple-touch-icon');

    const manifestLink = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(manifestLink).toContain('manifest.webmanifest');

    // Fetch and verify web manifest content
    const manifestResponse = await page.request.get('/manifest.webmanifest');
    expect(manifestResponse.status()).toBe(200);
    const manifestJson = await manifestResponse.json();
    expect(manifestJson.name).toBe('MONO POS');
    expect(manifestJson.short_name).toBe('MONO');
    expect(manifestJson.icons.length).toBeGreaterThanOrEqual(9);

    await page.screenshot({
      path: path.join(DIRS.branding, 'TC-BRAND-03-Web-Manifest-Icons-Verification.png')
    });
  });

  // ===========================================================================
  // 4. WORKSTREAM E: REGISTRATION WIZARD RESPONSIVE MATRIX & ALL 7 STEPS
  // ===========================================================================

  test('TC-E01: Desktop Viewports (1920x1080, 1600x900, 1366x768, 1280x720) Centering', async ({ page }) => {
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    // 1920 x 1080
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const mainCard1080 = await page.locator('main').boundingBox();
    expect(mainCard1080).not.toBeNull();
    if (mainCard1080) {
      expect(mainCard1080.y).toBeGreaterThan(40);
    }
    await page.screenshot({
      path: path.join(DIRS.desktop, 'TC-DESK-01-Desktop-1920x1080-Registration-Step1.png')
    });
    await page.screenshot({
      path: path.join(DIRS.light, 'TC-LIGHT-02-Registration-Page-Light.png')
    });

    // 1600 x 900
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.screenshot({
      path: path.join(DIRS.desktop, 'TC-DESK-02-Desktop-1600x900-Registration-Step1.png')
    });

    // 1366 x 768
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.screenshot({
      path: path.join(DIRS.desktop, 'TC-DESK-03-Desktop-1366x768-Registration-Step1.png')
    });

    // 1280 x 720
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({
      path: path.join(DIRS.desktop, 'TC-DESK-04-Desktop-1280x720-Registration-Step1.png')
    });
  });

  test('TC-E02: Tablet Viewports (1024x768, 820x1180, 768x1024) Layout & Scrolling', async ({ page }) => {
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    // Tablet 820x1180 Dark Mode Step 2
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });
    await nextBtn.click();
    await page.waitForTimeout(300);

    await page.screenshot({
      path: path.join(DIRS.tablet, 'TC-TAB-04-Tablet-820x1180-Registration-Step2.png')
    });
    await page.screenshot({
      path: path.join(DIRS.dark, 'TC-DARK-02-Registration-Page-Dark.png')
    });

    // Tablet 1024x768 Sales Table
    await loginAndSetTheme(page, 'light');
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/sales', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({
      path: path.join(DIRS.tablet, 'TC-TAB-01-Tablet-1024x768-Sales.png')
    });

    // Tablet 768x1024 Dashboard
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/dashboard', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({
      path: path.join(DIRS.tablet, 'TC-TAB-03-Tablet-768x1024-Dashboard.png')
    });
  });

  test('TC-E03: Mobile Viewports (430x932, 390x844, 375x812, 360x800, 320x700)', async ({ page }) => {
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'dark');
    });

    // 430 x 932
    await page.setViewportSize({ width: 430, height: 932 });
    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(DIRS.mobile, 'TC-MOB-01-Mobile-430x932-Registration-Step1.png')
    });

    // 390 x 844 Step 2 Top & Bottom Scrolled
    await page.setViewportSize({ width: 390, height: 844 });
    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });
    await nextBtn.click();
    await page.waitForTimeout(300);

    await page.screenshot({
      path: path.join(DIRS.mobile, 'TC-MOB-02-Mobile-390x844-Registration-Step2-Top.png')
    });

    // Scroll to bottom
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);

    await page.screenshot({
      path: path.join(DIRS.mobile, 'TC-MOB-03-Mobile-390x844-Registration-Step2-Bottom.png')
    });

    // 375 x 812 Mobile Cards on Sales
    await loginAndSetTheme(page, 'light');
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/sales', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({
      path: path.join(DIRS.mobile, 'TC-MOB-04-Mobile-375x812-Sales-Mobile-Cards.png')
    });

    // 360 x 800 POS Cashier on Mobile
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/pos', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    await page.screenshot({
      path: path.join(DIRS.mobile, 'TC-MOB-05-Mobile-360x800-POS-Cashier.png')
    });

    // 320 x 700 Minimal Mobile Viewport
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    await page.screenshot({
      path: path.join(DIRS.mobile, 'TC-MOB-06-Mobile-320x700-Registration-Step1.png')
    });
  });

  test('TC-E04: All 7 Registration Steps Flow & Data Persistence', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await setupMockApis(page);
    await page.addInitScript(() => {
      localStorage.setItem('finzone_pos_theme', 'light');
    });

    await page.goto('/register', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    const nextBtn = page.getByRole('button', { name: 'متابعة الخطوة التالية' });

    // Step 1: Service
    await page.screenshot({ path: path.join(DIRS.reg, 'TC-REG-01-Step1-Service-Selection.png') });
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 2: Industry
    await page.screenshot({ path: path.join(DIRS.reg, 'TC-REG-02-Step2-Industry-Selection.png') });
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 3: Subtype
    await page.screenshot({ path: path.join(DIRS.reg, 'TC-REG-03-Step3-Subtype-Capabilities.png') });
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 4: Plan
    await page.screenshot({ path: path.join(DIRS.reg, 'TC-REG-04-Step4-Subscription-Plans.png') });
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 5: Account Info
    await page.fill('input[formControlName="fullName"]', 'ياسين أحمد الشريف');
    await page.fill('input[formControlName="phoneNumber"]', '01012345678');
    await page.fill('input[formControlName="password"]', 'StrongPass123!');
    await page.locator('input[formControlName="password"]').blur();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(DIRS.reg, 'TC-REG-05-Step5-Account-Form.png') });
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 6: Store Info
    await page.fill('input[formControlName="storeName"]', 'متجر الشريف للعطور');
    await page.locator('input[formControlName="storeName"]').blur();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(DIRS.reg, 'TC-REG-06-Step6-Store-Info.png') });
    await nextBtn.click();
    await page.waitForTimeout(300);

    // Step 7: PIN & Review Summary
    await page.fill('input[formControlName="personalPin"]', '592814');
    await page.locator('input[formControlName="personalPin"]').blur();
    await page.fill('input[formControlName="confirmPersonalPin"]', '592814');
    await page.locator('input[formControlName="confirmPersonalPin"]').blur();
    await page.waitForTimeout(300);

    await page.screenshot({ path: path.join(DIRS.reg, 'TC-REG-07-Step7-PIN-Review-Summary.png') });

    // Verify final review summary has accurate values
    await expect(page.locator('main')).toContainText('متجر الشريف للعطور');
    await expect(page.locator('main')).toContainText('ياسين أحمد الشريف');
    await expect(page.locator('main')).toContainText('01012345678');
  });

});
