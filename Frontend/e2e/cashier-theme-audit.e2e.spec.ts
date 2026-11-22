import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

/**
 * FINZONE Cashier Theme Audit & Global Visual Alignment Verification
 * Tests the entire Cashier/POS interface in both Light Mode and Dark Mode:
 * 1. Cashier Dashboard
 * 2. Sales / Active Invoice screen
 * 3. Product selection (Price lookup & autocomplete)
 * 4. Checkout / Payment dialog & receipt
 * 5. Product & inventory tables
 * 6. Customer & supplier dialogs
 * 7. Settings and forms
 * 8. Sidebar expanded and collapsed (verifying rounded top corners geometry)
 */
test.describe('FINZONE Complete Cashier Theme Audit & Visual Alignment', () => {
  const screenshotsDir = 'C:/Users/5g/.gemini/antigravity/brain/0c871245-a41d-4061-a4ac-0367ee51b497/screenshots';

  test.beforeEach(async () => {
    test.setTimeout(120000);
  });

  test.beforeAll(async () => {
    if (!fs.existsSync(screenshotsDir)) {
      fs.mkdirSync(screenshotsDir, { recursive: true });
    }
  });

  async function setupMockApis(page: any) {
    // Universal API Fallback Mock with CORS Headers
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
          headers: {
            'Access-Control-Allow-Origin': '*'
          },
          body: JSON.stringify({})
        });
      }
    });

    // Mock Subscription (Active & Operational)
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
          planName: 'الخطة الاحترافية',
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
          token: 'mock-valid-jwt-token-theme-audit',
          expiresInMinutes: 480,
          role: 'TenantOwner',
          userId: 1,
          fullName: 'مدير النظام',
          storeId: 1,
          storeName: 'فرع القاهرة الرئيسي'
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
          permissions: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users']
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
          { productId: 1, productName: 'عطر مسك روز فاخر', currentStock: 3, minThreshold: 5 },
          { productId: 2, productName: 'عطر عود ملكي أصلي', currentStock: 2, minThreshold: 5 }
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
            customerName: 'أحمد محمود',
            totalAmount: 1250.0,
            paidAmount: 1250.0,
            remainingAmount: 0.0,
            paymentStatus: 'Paid'
          },
          {
            id: 102,
            invoiceNumber: 'INV-20261122-002',
            dateTimeLocal: '15:10:40',
            customerName: 'سارة إبراهيم',
            totalAmount: 850.0,
            paidAmount: 500.0,
            remainingAmount: 350.0,
            paymentStatus: 'PartiallyPaid'
          }
        ])
      });
    });

    // Mock POS Drafts
    await page.route('**/api/v1/pos/drafts', async (route: any) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify([
            {
              id: 'draft-uuid-001',
              invoiceNumber: 'DFT-20261122-001',
              createdAtUtc: '2026-11-22T12:00:00Z',
              customerName: 'عميل نقدي عام',
              totalItems: 3,
              totalAmount: 1650.0
            }
          ])
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ draftId: 'draft-uuid-002', invoiceNumber: 'DFT-20261122-002' })
        });
      }
    });

    // Mock Barcode Lookup
    await page.route('**/api/v1/barcodes/lookup/**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          productId: 10,
          productName: 'عطر مسك الطهارة الملكي 100 مل',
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

    // Mock Product Search
    await page.route('**/api/v1/products/search**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          {
            id: 10,
            name: 'عطر مسك الطهارة الملكي 100 مل',
            categoryId: 1,
            categoryName: 'عطور شرقية',
            supplierId: 1,
            supplierName: 'مورد العطور الخليجية',
            sellingPrice: 750.0,
            defaultPurchasePrice: 450.0,
            barcodeNumber: '6221234567890'
          },
          {
            id: 11,
            name: 'عطر عود أصيل فاخر 50 مل',
            categoryId: 1,
            categoryName: 'عطور شرقية',
            supplierId: 1,
            supplierName: 'مورد العطور الخليجية',
            sellingPrice: 1200.0,
            defaultPurchasePrice: 800.0,
            barcodeNumber: '6221234567891'
          }
        ])
      });
    });

    // Mock Products List
    await page.route('**/api/v1/products**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          {
            id: 10,
            name: 'عطر مسك الطهارة الملكي 100 مل',
            categoryName: 'عطور شرقية',
            supplierName: 'مورد العطور الخليجية',
            sellingPrice: 750.0,
            defaultPurchasePrice: 450.0,
            barcodeNumber: '6221234567890'
          },
          {
            id: 11,
            name: 'عطر عود أصيل فاخر 50 مل',
            categoryName: 'عطور شرقية',
            supplierName: 'مورد العطور الخليجية',
            sellingPrice: 1200.0,
            defaultPurchasePrice: 800.0,
            barcodeNumber: '6221234567891'
          }
        ])
      });
    });

    // Mock Inventory
    await page.route('**/api/v1/inventory**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          {
            productId: 10,
            productName: 'عطر مسك الطهارة الملكي 100 مل',
            categoryName: 'عطور شرقية',
            availableStock: 25,
            reorderLevel: 5,
            sellingPrice: 750.0,
            averagePurchasePrice: 450.0
          },
          {
            productId: 11,
            productName: 'عطر عود أصيل فاخر 50 مل',
            categoryName: 'عطور شرقية',
            availableStock: 12,
            reorderLevel: 5,
            sellingPrice: 1200.0,
            averagePurchasePrice: 800.0
          }
        ])
      });
    });

    // Mock Customers
    await page.route('**/api/v1/customers**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          {
            id: 1,
            name: 'أحمد محمود التاجر',
            phoneNumber: '01012345678',
            outstandingBalance: 1200.0,
            createdAtUtc: '2026-11-01T10:00:00Z'
          },
          {
            id: 2,
            name: 'سارة إبراهيم',
            phoneNumber: '01198765432',
            outstandingBalance: 0.0,
            createdAtUtc: '2026-11-05T12:00:00Z'
          }
        ])
      });
    });

    // Mock Categories & Suppliers
    await page.route('**/api/v1/categories**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          { id: 1, name: 'عطور شرقية', productsCount: 15 },
          { id: 2, name: 'عطور غربية وفرنسية', productsCount: 22 }
        ])
      });
    });

    await page.route('**/api/v1/suppliers**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          { id: 1, name: 'شركة عطور الخليج', phoneNumber: '01055554444', balance: 0 }
        ])
      });
    });
  }

  async function performLogin(page: any) {
    // Pre-seed authentication session into browser storage via addInitScript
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
      sessionStorage.setItem('finzone_pos_lock_status', JSON.stringify(lockStatus));
    });

    await page.goto('/dashboard');
    await page.waitForTimeout(500);

    // If still on login page for any reason, perform form submission
    if (page.url().includes('/login')) {
      const phoneInput = page.locator('#phoneInput, input[type="tel"]').first();
      await phoneInput.fill('01004799796');
      const passwordInput = page.locator('#passwordInput, input[type="password"]').first();
      await passwordInput.fill('Admin@123456');
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(/.*(dashboard|pos)/);
      await page.goto('/dashboard');
    }
  }

  async function applyTheme(page: any, theme: 'light' | 'dark') {
    await page.evaluate((t: string) => {
      localStorage.setItem('finzone_pos_theme', t);
      document.documentElement.setAttribute('data-theme', t);
      document.body.setAttribute('data-theme', t);
      if (t === 'light') {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
        document.body.classList.remove('dark');
        document.body.classList.add('light');
      } else {
        document.documentElement.classList.remove('light');
        document.documentElement.classList.add('dark');
        document.body.classList.remove('light');
        document.body.classList.add('dark');
      }
    }, theme);
    await page.waitForTimeout(300);
  }

  for (const mode of ['light', 'dark'] as const) {
    test(`Visual Audit in ${mode.toUpperCase()} Mode: All 8 Required Screens`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await setupMockApis(page);
      await performLogin(page);
      await applyTheme(page, mode);

      // =========================================================================
      // 1. Cashier Dashboard Screen
      // =========================================================================
      // 1. Cashier Dashboard & Full-Screen Layout Verification
      // =========================================================================
      await page.goto('/dashboard');
      await applyTheme(page, mode);
      await page.waitForTimeout(500);

      // Verify Full-Screen layout: no outer container border-radius
      const shellContainer = page.locator('app-shell > div').first();
      await expect(shellContainer).toBeVisible();
      const shellRadius = await shellContainer.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderRadius);
      expect(parseFloat(shellRadius) || 0).toBe(0);

      // Verify no horizontal divider below the top Navigation/Header
      const headerEl = page.locator('app-header header').first();
      await expect(headerEl).toBeVisible();
      const headerBorderBottomWidth = await headerEl.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderBottomWidth);
      expect(parseFloat(headerBorderBottomWidth) || 0).toBe(0);

      // Verify Sidebar is dark in BOTH modes
      const sidebarAside = page.locator('app-sidebar aside');
      await expect(sidebarAside).toBeVisible();
      const sidebarBg = await sidebarAside.evaluate((el: HTMLElement) => window.getComputedStyle(el).backgroundColor);
      // rgb(23, 25, 28) for #17191C or rgb(17, 19, 21) for #111315
      expect(sidebarBg).toMatch(/rgb\((23,\s*25,\s*28|17,\s*19,\s*21)\)/);

      // Verify rounded corners of sidebar in collapsed state (desktop default)
      const collapsedRadiusTopLeft = await sidebarAside.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderTopLeftRadius);
      const collapsedRadiusTopRight = await sidebarAside.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderTopRightRadius);
      expect(parseFloat(collapsedRadiusTopLeft)).toBeGreaterThanOrEqual(20);
      expect(parseFloat(collapsedRadiusTopRight)).toBeGreaterThanOrEqual(20);

      // Capture screenshot: Full-screen layout with collapsed Sidebar
      await page.screenshot({
        path: path.join(screenshotsDir, `01-fullscreen-layout-collapsed-sidebar-${mode}.png`),
        fullPage: false
      });

      // Capture screenshot: Header and main content with divider removed
      await page.screenshot({
        path: path.join(screenshotsDir, `03-header-main-content-no-divider-${mode}.png`),
        fullPage: false
      });

      await page.screenshot({
        path: path.join(screenshotsDir, `01-cashier-dashboard-${mode}.png`),
        fullPage: false
      });

      // =========================================================================
      // 8. Sidebar Expanded and Collapsed Verification
      // =========================================================================
      const collapseToggle = page.locator('app-sidebar button[title*="القائمة الجانبية"]').first();

      // Expand sidebar using toggle button
      await collapseToggle.click();
      await page.waitForTimeout(350);

      // Verify rounded corners of sidebar in expanded state
      const expandedRadiusTopLeft = await sidebarAside.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderTopLeftRadius);
      const expandedRadiusTopRight = await sidebarAside.evaluate((el: HTMLElement) => window.getComputedStyle(el).borderTopRightRadius);
      expect(parseFloat(expandedRadiusTopLeft)).toBeGreaterThanOrEqual(20);
      expect(parseFloat(expandedRadiusTopRight)).toBeGreaterThanOrEqual(20);

      // Capture screenshot: Full-screen layout with expanded Sidebar
      await page.screenshot({
        path: path.join(screenshotsDir, `02-fullscreen-layout-expanded-sidebar-${mode}.png`),
        fullPage: false
      });

      // Capture expanded state detail
      await sidebarAside.screenshot({
        path: path.join(screenshotsDir, `08-sidebar-expanded-${mode}.png`)
      });

      // Collapse sidebar using toggle button
      await collapseToggle.click();
      await page.waitForTimeout(350);

      // Capture collapsed state detail
      await sidebarAside.screenshot({
        path: path.join(screenshotsDir, `08-sidebar-collapsed-${mode}.png`)
      });

      // =========================================================================
      // 2. Sales / Active Invoice Screen (POS with Cart Line Items)
      // =========================================================================
      await page.goto('/pos');
      await applyTheme(page, mode);
      await page.waitForTimeout(500);

      // Start new invoice (F2)
      const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
      if (await startInvoiceBtn.isVisible()) {
        await startInvoiceBtn.click();
        await page.waitForTimeout(300);
      }

      // Add product via search/barcode
      const searchInput = page.locator('app-product-search input[type="text"]').first();
      await searchInput.fill('6221234567890');
      await searchInput.press('Enter');
      await page.waitForTimeout(500);

      // Increase quantity to 2
      const incBtn = page.locator('button[title="زيادة الكمية"]').first();
      if (await incBtn.isVisible()) {
        await incBtn.click();
        await page.waitForTimeout(300);
      }

      await page.screenshot({
        path: path.join(screenshotsDir, `02-pos-active-invoice-${mode}.png`),
        fullPage: false
      });

      // =========================================================================
      // 3. Product Selection (Price Lookup Showcase Card & Dropdown)
      // =========================================================================
      const switchLookupBtn = page.locator('button:has-text("وضع فحص الأسعار")').first();
      if (await switchLookupBtn.isVisible()) {
        await switchLookupBtn.click();
        await page.waitForTimeout(300);
      }

      const lookupSearchInput = page.locator('app-product-search input[type="text"]').first();
      await lookupSearchInput.fill('6221234567890');
      await lookupSearchInput.press('Enter');
      await page.waitForTimeout(500);

      await page.screenshot({
        path: path.join(screenshotsDir, `03-product-price-lookup-showcase-${mode}.png`),
        fullPage: false
      });

      // =========================================================================
      // 4. Checkout / Payment Dialog & Tenders
      // =========================================================================
      // Switch back to invoice
      const resumeInvoiceBtn = page.locator('button:has-text("متابعة الفاتورة")').first();
      if (await resumeInvoiceBtn.isVisible()) {
        await resumeInvoiceBtn.click();
        await page.waitForTimeout(300);
      }

      // Click on Electronic Wallet tender
      const walletBtn = page.locator('button:has-text("فودافون كاش")').first();
      if (await walletBtn.isVisible()) {
        await walletBtn.click();
        await page.waitForTimeout(300);
      }

      await page.screenshot({
        path: path.join(screenshotsDir, `04-pos-payment-tenders-${mode}.png`),
        fullPage: false
      });

      // Click print receipt button to show modal
      const printReceiptBtn = page.locator('#print-pos-receipt-btn').first();
      if (await printReceiptBtn.isVisible()) {
        await printReceiptBtn.click();
        await page.waitForTimeout(500);

        await page.screenshot({
          path: path.join(screenshotsDir, `04-pos-receipt-modal-${mode}.png`),
          fullPage: false
        });

        // Close receipt modal
        const closeReceiptBtn = page.locator('app-modal button[aria-label="إغلاق"]').first();
        if (await closeReceiptBtn.isVisible()) {
          await closeReceiptBtn.click();
          await page.waitForTimeout(300);
        }
      }

      // =========================================================================
      // 5. Product & Inventory Tables
      // =========================================================================
      await page.goto('/inventory');
      await applyTheme(page, mode);
      await page.waitForTimeout(800);

      await page.screenshot({
        path: path.join(screenshotsDir, `05-inventory-table-${mode}.png`),
        fullPage: false
      });

      await page.goto('/products');
      await applyTheme(page, mode);
      await page.waitForTimeout(800);

      await page.screenshot({
        path: path.join(screenshotsDir, `05-products-table-${mode}.png`),
        fullPage: false
      });

      // =========================================================================
      // 6. Customer & Supplier Dialogs
      // =========================================================================
      await page.goto('/customers');
      await applyTheme(page, mode);
      await page.waitForTimeout(500);

      // Open new customer modal
      const addCustomerBtn = page.locator('button:has-text("تسجيل عميل جديد")').first();
      await addCustomerBtn.waitFor({ state: 'visible', timeout: 5000 });
      await addCustomerBtn.click();
      await page.waitForTimeout(600);

      await page.screenshot({
        path: path.join(screenshotsDir, `06-customer-create-modal-${mode}.png`),
        fullPage: false
      });

      const closeCustBtn = page.locator('button[title="إغلاق"], button[aria-label="إغلاق"]').first();
      if (await closeCustBtn.isVisible()) {
        await closeCustBtn.click();
        await page.waitForTimeout(300);
      }

      // =========================================================================
      // 7. Settings and Forms
      // =========================================================================
      await page.goto('/settings');
      await applyTheme(page, mode);
      await page.waitForTimeout(500);

      await page.screenshot({
        path: path.join(screenshotsDir, `07-settings-and-forms-${mode}.png`),
        fullPage: false
      });
    });
  }
});
