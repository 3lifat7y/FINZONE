import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const BASELINE_DIR = path.resolve('..', 'Documentation', 'UI-UX', 'Tablet-Responsive-Optimization', 'screenshots', 'baseline');
if (!fs.existsSync(BASELINE_DIR)) {
  fs.mkdirSync(BASELINE_DIR, { recursive: true });
}

async function setupMockApis(page: any) {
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

  await page.route('**/api/tenant/subscription', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'sub-audit-001',
        tenantId: 'tenant-audit-001',
        status: 'Active',
        plan: { id: 'plan-pro', name: 'الخطة الاحترافية', code: 'PRO' },
        features: ['ai.invoice_ocr', 'inventory.multi_branch', 'reports.advanced']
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

  await page.route('**/api/v1/dashboard/daily-summary', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        dateLocal: '2026-11-23',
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
      body: JSON.stringify([
        { productId: 1, productName: 'عطر مسك روز فاخر طويل الاسم للتجربة', categoryName: 'عطور شرقية', availableQuantity: 3 },
        { productId: 2, productName: 'عطر عود ملكي أصلي مركز 100 مل', categoryName: 'عطور فرنسية', availableQuantity: 1 }
      ])
    });
  });

  await page.route('**/api/v1/pos/invoices/today', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 101,
          invoiceNumber: 'INV-20261123-001',
          dateTimeLocal: '14:30:25',
          customerName: 'أحمد محمود التاجر',
          totalAmount: 1250.0,
          paidAmount: 1250.0,
          remainingAmount: 0.0,
          paymentStatus: 'Paid'
        },
        {
          id: 102,
          invoiceNumber: 'INV-20261123-002',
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

  await page.route('**/api/v1/pos/drafts**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([])
    });
  });

  await page.route(/\/api\/v1\/sales(\?.*)?$/, async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        periodTotalAmount: 48950.75,
        periodTotalProfit: 14280.50,
        totalCount: 2,
        invoicesWithMissingCostCount: 0,
        hasAnyUndeterminedCost: false,
        invoices: [
          {
            id: 101,
            invoiceNumber: 'INV-20261123-STORE01-CAIRO-0000000101',
            invoiceDateTimeLocal: '2026-11-23 14:30:25',
            recordedByUserName: 'أحمد الكاشير',
            customerName: 'شركة النور المتحدة للتجارة والتوزيع',
            totalAmount: 15450.75,
            paidAmount: 15450.75,
            remainingAmount: 0.0,
            profit: 4850.25,
            paymentStatus: 'Paid'
          }
        ]
      })
    });
  });

  await page.route('**/api/v1/products**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 1,
            name: 'عطر مسك الطهارة الأصلي المركز 100 مل',
            barcodeNumber: '6221234567890',
            sellingPrice: 750,
            defaultPurchasePrice: 450,
            categoryName: 'عطور شرقية',
            supplierName: 'المورد الخليجي',
            currentStock: 45
          }
        ],
        totalCount: 1
      })
    });
  });

  await page.route('**/api/v1/categories**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 1, name: 'عطور شرقية', description: 'تشكيلة العطور الشرقية والمسك', productsCount: 12 },
        { id: 2, name: 'عطور فرنسية', description: 'عطور عالمية فاخرة', productsCount: 8 }
      ])
    });
  });

  await page.route('**/api/v1/inventory**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            productId: 1,
            productName: 'عطر مسك الطهارة الأصلي',
            barcodeNumber: '6221234567890',
            categoryName: 'عطور شرقية',
            availableQuantity: 45,
            reorderLevel: 10
          }
        ],
        totalCount: 1
      })
    });
  });

  await page.route('**/api/v1/purchases**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 1,
            invoiceNumber: 'PUR-20261123-001',
            supplierName: 'شركة الوادي للزيوت العطرية',
            invoiceDateTimeLocal: '2026-11-23 10:00:00',
            totalAmount: 12000.0,
            paidAmount: 12000.0,
            remainingAmount: 0.0,
            status: 'Completed'
          }
        ],
        totalCount: 1
      })
    });
  });

  await page.route('**/api/v1/suppliers**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 1, name: 'شركة الوادي للزيوت العطرية', phoneNumber: '01011112222', balance: 0 }
      ])
    });
  });

  await page.route('**/api/v1/customers**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          { id: 1, name: 'أحمد محمود التاجر', phoneNumber: '01099998888', outstandingBalance: 0 }
        ],
        totalCount: 1
      })
    });
  });

  await page.route('**/api/v1/users**', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 1, fullName: 'مدير المتجر', username: 'admin', phoneNumber: '01004799796', role: 'TenantOwner', isActive: true }
      ])
    });
  });
}

async function loginSession(page: any, theme: 'light' | 'dark' = 'light') {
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

const VIEWPORTS = [
  { name: 'small-tablet-portrait', width: 600, height: 800 },
  { name: 'small-tablet-landscape', width: 800, height: 600 },
  { name: 'standard-tablet-portrait', width: 768, height: 1024 },
  { name: 'standard-tablet-landscape', width: 1024, height: 768 },
  { name: 'large-tablet-portrait', width: 900, height: 1200 },
  { name: 'large-tablet-landscape', width: 1200, height: 900 },
  { name: 'large-tablet-ipad-pro', width: 1366, height: 1024 },
  { name: 'desktop-baseline', width: 1440, height: 900 },
  { name: 'mobile-baseline', width: 390, height: 844 },
];

test.describe('Baseline Tablet Audit', () => {
  for (const vp of VIEWPORTS) {
    test(`Baseline audit at ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      test.setTimeout(120000);
      await setupMockApis(page);
      await loginSession(page, 'light');
      await page.setViewportSize({ width: vp.width, height: vp.height });

      // Test Dashboard
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);

      // Check overflow
      const overflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          hasHorizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
        };
      });
      console.log(`[${vp.name}] Dashboard overflow:`, overflow);

      await page.screenshot({
        path: path.join(BASELINE_DIR, `dashboard-${vp.name}.png`),
        fullPage: false
      });

      // Test POS Cashier
      await page.goto('/pos');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);
      await page.screenshot({
        path: path.join(BASELINE_DIR, `pos-${vp.name}.png`),
        fullPage: false
      });
    });
  }
});
