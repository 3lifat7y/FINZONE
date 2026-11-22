import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

test.describe('FINZONE Comprehensive Audit Screenshot Matrix & Scenarios', () => {
  const screenshotsDir = 'C:/Users/5g/.gemini/antigravity/brain/1bbf4ccd-e3d2-4116-abbe-aea13e928f43/screenshots/updated';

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
          token: 'mock-valid-jwt-token-audit',
          expiresInMinutes: 480,
          role: 'TenantOwner',
          userId: 1,
          fullName: 'مدير المتجر',
          storeId: 1,
          storeName: 'فرع القاهرة الرئيسي',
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
          { productId: 1, productName: 'عطر مسك روز فاخر طويل الاسم للتجربة والتأكد من عدم التصادم مع المخزون', categoryName: 'عطور شرقية', availableQuantity: 3 },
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
          },
          {
            id: 102,
            invoiceNumber: 'INV-20261122-002',
            dateTimeLocal: '15:10:40',
            customerName: 'سارة إبراهيم محمد',
            totalAmount: 850.0,
            paidAmount: 500.0,
            remainingAmount: 350.0,
            paymentStatus: 'PartiallyPaid'
          }
        ])
      });
    });

    // Mock Sales History with Long Invoice Numbers & Multiple Financial Columns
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
            },
            {
              id: 103,
              invoiceNumber: 'INV-20261122-STORE01-CAIRO-0000000103-SUPERLONG',
              invoiceDateTimeLocal: '2026-11-22 16:45:12',
              recordedByUserName: 'كابتن أحمد محمد الكاشير الرئيسي',
              customerName: 'عميل نقدي بدون تسجيل مسبق بالفرع',
              totalAmount: 3950.0,
              paidAmount: 0.0,
              remainingAmount: 3950.0,
              profit: -150.0,
              hasUndeterminedCost: false,
              paymentStatus: 'Unpaid'
            }
          ]
        })
      });
    });

    // Mock POS Drafts
    await page.route('**/api/v1/pos/drafts**', async (route: any) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify([
            {
              id: 1,
              invoiceNumber: 'DFT-20261122-001',
              createdAtUtc: '2026-11-22T12:00:00Z',
              customerName: 'عميل نقدي',
              totalItems: 2,
              totalAmount: 1650.0,
              items: [
                {
                  productId: 10,
                  productName: 'عطر مسك الطهارة الملكي 100 مل فاخر',
                  quantitySold: 1,
                  sellingPricePerUnit: 750.0,
                  lineTotal: 750.0
                }
              ]
            }
          ])
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({ id: 2, invoiceNumber: 'DFT-20261122-002' })
        });
      }
    });

    // Mock Products Search
    await page.route('**/api/v1/products/search**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify([
          {
            id: 10,
            name: 'عطر مسك الطهارة الملكي 100 مل فاخر مميز عالي الثبات والتركيز',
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
            name: 'عطر عود ملكي أصيل مركز 50 مل إصدار محدود خاص طويل الاسم للشتاء',
            categoryId: 1,
            categoryName: 'عطور شرقية',
            supplierId: 1,
            supplierName: 'مورد العطور الخليجية',
            sellingPrice: 1200.0,
            defaultPurchasePrice: 800.0,
            barcodeNumber: '6221234567891'
          },
          {
            id: 12,
            name: 'زيت عطري فرنسي برائحة اللافندر والياسمين الطبيعي المركز 30 مل',
            categoryId: 2,
            categoryName: 'زيوت عطرية',
            supplierId: 2,
            supplierName: 'المورد الفرنسي',
            sellingPrice: 450.0,
            defaultPurchasePrice: 280.0,
            barcodeNumber: '6221234567892'
          }
        ])
      });
    });

    // Mock Inventory by product
    await page.route('**/api/v1/inventory/product/**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          productId: 10,
          availableStock: 25,
          reorderLevel: 5
        })
      });
    });

    // Mock Barcode Lookup
    await page.route('**/api/v1/barcodes/lookup/**', async (route: any) => {
      const url = route.request().url();
      if (url.includes('6221234567891')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' },
          body: JSON.stringify({
            productId: 11,
            productName: 'عطر عود ملكي أصيل مركز 50 مل إصدار محدود خاص طويل الاسم للشتاء',
            categoryId: 1,
            categoryName: 'عطور شرقية',
            supplierId: 1,
            supplierName: 'مورد العطور الخليجية',
            sellingPrice: 1200.0,
            defaultPurchasePrice: 800.0,
            barcodeNumber: '6221234567891'
          })
        });
      } else {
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
      }
    });

    // Mock Complete Sale
    await page.route('**/api/v1/pos/complete/**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          id: 105,
          invoiceNumber: 'INV-20261122-00105',
          totalAmount: 1950.0,
          paidAmount: 1950.0,
          remainingAmount: 0.0,
          paymentStatus: 'Paid'
        })
      });
    });

    // Mock Simple Receipt
    await page.route('**/api/v1/pos/receipt/**', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({
          storeName: 'فرع القاهرة الرئيسي',
          invoiceNumber: 'INV-20261122-00105',
          dateTimeLocal: '2026-11-22 14:35:10',
          items: [
            { productName: 'عطر مسك الطهارة الملكي 100 مل فاخر مميز عالي الثبات والتركيز', quantity: 1, unitSellingPrice: 750.0 },
            { productName: 'عطر عود ملكي أصيل مركز 50 مل إصدار محدود خاص طويل الاسم للشتاء', quantity: 1, unitSellingPrice: 1200.0 }
          ],
          totalAmount: 1950.0,
          paidAmount: 1950.0,
          remainingAmount: 0.0
        })
      });
    });
  }

  async function ensureSidebarExpanded(page: any) {
    const expandBtn = page.locator('aside button[title*="توسيع القائمة"], aside button[aria-label*="توسيع القائمة"]').first();
    if (await expandBtn.isVisible()) {
      await expandBtn.click();
      await page.waitForTimeout(300);
    }
  }

  async function ensureSidebarCollapsed(page: any) {
    const collapseBtn = page.locator('aside button[title*="طي القائمة"], aside button[aria-label*="طي القائمة"]').first();
    if (await collapseBtn.isVisible()) {
      await collapseBtn.click();
      await page.waitForTimeout(300);
    }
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
        availableStores: [{ id: 1, name: 'فرع القاهرة الرئيسي' }]
      };
      sessionStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
      localStorage.setItem('finzone_pos_user_info', JSON.stringify(userInfo));
    }, { th: theme });
  }

  test('Capture Baseline Screenshots Matrix & Detailed Scenarios', async ({ page }) => {
    test.setTimeout(180000);
    await setupMockApis(page);

    // 1. Dashboard Light Mode Expanded
    await loginAndSetTheme(page, 'light');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    await ensureSidebarExpanded(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'dashboard-light-expanded.png'), fullPage: true });

    // 2. Dashboard Dark Mode Expanded
    await loginAndSetTheme(page, 'dark');
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    await ensureSidebarExpanded(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'dashboard-dark-expanded.png'), fullPage: true });

    // 3. Sales Light Mode Expanded (with long invoice numbers and financial columns)
    await loginAndSetTheme(page, 'light');
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    await ensureSidebarExpanded(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'sales-light-expanded.png'), fullPage: true });
    await page.screenshot({ path: path.join(screenshotsDir, 'sales-table-long-invoices.png'), fullPage: true });

    // 4. Sales Light Mode Collapsed
    await ensureSidebarCollapsed(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'sales-light-collapsed.png'), fullPage: true });

    // 5. Sales Dark Mode Expanded
    await loginAndSetTheme(page, 'dark');
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    await ensureSidebarExpanded(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'sales-dark-expanded.png'), fullPage: true });

    // 6. Sales Dark Mode Collapsed
    await ensureSidebarCollapsed(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'sales-dark-collapsed.png'), fullPage: true });

    // 7. POS Light Mode Expanded (Price Lookup)
    await loginAndSetTheme(page, 'light');
    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    await ensureSidebarExpanded(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-light-pricelookup.png'), fullPage: true });

    // 8. POS Light Mode Empty Cart (Active Invoice)
    const startInvBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    if (await startInvBtn.isVisible()) {
      await startInvBtn.click();
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-empty-cart.png'), fullPage: true });
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-light-empty-cart.png'), fullPage: true });

    // Add multiple products and long names to POS
    const searchInput = page.locator('app-product-search input').first();
    if (await searchInput.isVisible()) {
      await searchInput.fill('مسك');
      await page.waitForTimeout(400);
      const searchItem = page.locator('div[role="listbox"] button, .product-search-dropdown button, div.absolute button').first();
      if (await searchItem.isVisible()) {
        await searchItem.click();
        await page.waitForTimeout(300);
      }
      await searchInput.fill('عود');
      await page.waitForTimeout(400);
      const searchItem2 = page.locator('div[role="listbox"] button, .product-search-dropdown button, div.absolute button').first();
      if (await searchItem2.isVisible()) {
        await searchItem2.click();
        await page.waitForTimeout(300);
      }
    }
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-multiple-products.png'), fullPage: true });
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-long-product-names.png'), fullPage: true });

    // POS Different Payment Methods: Wallet
    const walletBtn = page.locator('button:has-text("فودافون كاش")').first();
    if (await walletBtn.isVisible()) {
      await walletBtn.click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(screenshotsDir, 'pos-payment-wallet.png'), fullPage: true });
    }

    // POS Different Payment Methods: Split
    const splitBtn = page.locator('button:has-text("دفع مختلط")').first();
    if (await splitBtn.isVisible()) {
      await splitBtn.click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(screenshotsDir, 'pos-payment-split.png'), fullPage: true });
    }

    // 9. POS Light Mode Collapsed
    await ensureSidebarCollapsed(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-light-collapsed.png'), fullPage: true });

    // 10. POS Dark Mode Expanded
    await loginAndSetTheme(page, 'dark');
    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
    await ensureSidebarExpanded(page);
    const startInvBtnDark = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    if (await startInvBtnDark.isVisible()) {
      await startInvBtnDark.click();
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-dark-expanded.png'), fullPage: true });

    // 11. POS Dark Mode Collapsed
    await ensureSidebarCollapsed(page);
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-dark-collapsed.png'), fullPage: true });

    // 12. POS New Transaction Workflow (Sale Completed -> Auto-Reset Cart -> Stay on /pos -> Scanner Ready)
    await loginAndSetTheme(page, 'light');
    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(400);

    // Ensure we are in invoice mode with product
    const newInvBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    if (await newInvBtn.isVisible()) {
      await newInvBtn.click();
      await page.waitForTimeout(300);
    }

    const itemInput = page.locator('app-product-search input').first();
    if (await itemInput.isVisible()) {
      await itemInput.fill('مسك');
      await page.waitForTimeout(400);
      const searchItem = page.locator('div[role="listbox"] button, .product-search-dropdown button, div.absolute button').first();
      if (await searchItem.isVisible()) {
        await searchItem.click();
        await page.waitForTimeout(300);
      }
    }

    // Complete Checkout
    const checkoutBtn = page.locator('#complete-sale-btn').first();
    if (await checkoutBtn.isVisible() && await checkoutBtn.isEnabled()) {
      await checkoutBtn.click();
      await page.waitForTimeout(800);
    }
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-sale-completed-auto-reset.png'), fullPage: true });

    // 13. POS Printing Failure Handling Scenario
    // Mock receipt endpoint to fail with 500 error
    await page.route('**/api/v1/pos/receipt/**', async (route: any) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify({ detail: 'Printer communication failure: Paper jam or offline.' })
      });
    });

    // Add another item
    if (await itemInput.isVisible()) {
      await itemInput.fill('عود');
      await page.waitForTimeout(400);
      const searchItem = page.locator('div[role="listbox"] button, .product-search-dropdown button, div.absolute button').first();
      if (await searchItem.isVisible()) {
        await searchItem.click();
        await page.waitForTimeout(300);
      }
    }

    // Click checkout which completes sale on backend but fails receipt fetch
    if (await checkoutBtn.isVisible() && await checkoutBtn.isEnabled()) {
      await checkoutBtn.click();
      await page.waitForTimeout(800);
    }
    await page.screenshot({ path: path.join(screenshotsDir, 'pos-printing-failure-retry.png'), fullPage: true });
  });
});
