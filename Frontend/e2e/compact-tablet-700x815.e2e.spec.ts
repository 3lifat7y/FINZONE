import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const SCREENSHOTS_DIR = path.resolve('..', 'Documentation', 'UI-UX', 'Tablet-Responsive-Optimization', 'screenshots', 'compact-tablet');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

async function setupMockApis(page: any) {
  await page.route(/.*:5072\/api\/.*/, async (route: any) => {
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
          token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwidW5pcXVlX25hbWUiOiJhZG1pbiIsInJvbGUiOiJUZW5hbnRPd25lciIsInRlbmFudElkIjoidGVuYW50LWF1ZGl0LTAwMSIsIm1lbWJlcnNoaXBfaWQiOiJtZW0tMDAxIiwiZXhwIjoyMDAwMDAwMDAwfQ.mock-sig',
          expiresInMinutes: 480,
          role: 'TenantOwner',
          userId: 1,
          fullName: 'مدير المتجر',
          username: 'admin',
          phoneNumber: '01004799796',
          tenantId: 'tenant-audit-001',
          sessionId: 'mock-session-001',
          membershipId: 'mem-001',
          requiresPinEnrollment: false,
          assignedSections: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories'],
          availableStores: [{ id: 1, name: 'فرع القاهرة الرئيسي' }]
        })
      });
    }

    if (url.includes('/auth/terminal-status')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          sessionId: 'mock-session-001',
          tenantId: 'tenant-audit-001',
          storeName: 'فرع القاهرة الرئيسي',
          membershipId: 'mem-001',
          userId: 1,
          fullName: 'مدير المتجر',
          phoneNumber: '01004799796',
          role: 'TenantOwner',
          isLocked: false,
          isActive: true,
          isLockedOut: false,
          lockoutRemainingSeconds: null,
          requiresPinEnrollment: false
        })
      });
    }

    if (url.includes('/auth/me')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          id: 1,
          fullName: 'مدير المتجر',
          username: 'admin',
          phoneNumber: '01004799796',
          role: 'TenantOwner',
          assignedSections: ['Sales', 'Purchases', 'Inventory', 'Customers', 'Suppliers', 'Products', 'Settings', 'Users', 'Dashboard', 'Categories']
        })
      });
    }

    if (url.includes('/tenant/subscription')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          id: 'sub-audit-001',
          tenantId: 'tenant-audit-001',
          status: 'Active',
          plan: { id: 'plan-pro', name: 'الخطة الاحترافية', code: 'PRO' },
          features: ['ai.invoice_ocr', 'inventory.multi_branch', 'reports.advanced']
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
          dateLocal: '2026-11-23',
          totalSalesAmount: 24850.0,
          totalPaidAmount: 22850.0,
          totalRemainingAmount: 2000.0,
          totalInvoicesCount: 38,
          cashPaymentsTotal: 16500.0,
          electronicWalletPaymentsTotal: 6350.0
        })
      });
    }

    if (url.includes('/dashboard/low-stock-alerts')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([
          { productId: 1, productName: 'عطر مسك روز فاخر 100 مل', categoryName: 'عطور شرقية', availableQuantity: 3 },
          { productId: 2, productName: 'عطر عود ملكي أصلي مركز', categoryName: 'عطور فرنسية', availableQuantity: 1 }
        ])
      });
    }

    if (url.includes('/pos/invoices/today')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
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
          }
        ])
      });
    }

    if (url.includes('/pos/industry-profile')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          profileType: 'Retail',
          showBarcode: true,
          enableQuickSale: true
        })
      });
    }

    if (url.includes('/pos/drafts')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([])
      });
    }

    if (url.includes('/sales/credit')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([
          {
            id: 102,
            invoiceNumber: 'INV-20261123-002',
            invoiceDateTimeLocal: '2026-11-23 15:10:40',
            customerName: 'سارة إبراهيم محمد',
            totalAmount: 850.0,
            paidAmount: 500.0,
            remainingAmount: 350.0,
            paymentStatus: 'PartiallyPaid'
          }
        ])
      });
    }

    if (url.includes('/sales')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          periodTotalAmount: 48950.75,
          periodTotalProfit: 14280.50,
          totalCount: 1,
          invoicesWithMissingCostCount: 0,
          hasAnyUndeterminedCost: false,
          invoices: [
            {
              id: 101,
              invoiceNumber: 'INV-20261123-001',
              invoiceDateTimeLocal: '2026-11-23 14:30:25',
              recordedByUserName: 'أحمد الكاشير',
              customerName: 'شركة النور المتحدة للتجارة',
              totalAmount: 15450.75,
              paidAmount: 15450.75,
              remainingAmount: 0.0,
              profit: 4850.25,
              paymentStatus: 'Paid'
            }
          ]
        })
      });
    }

    if (url.includes('/categories')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([
          { id: 1, name: 'عطور شرقية', description: 'تشكيلة العطور الشرقية والمسك', productsCount: 12 },
          { id: 2, name: 'عطور فرنسية', description: 'عطور عالمية فاخرة', productsCount: 8 }
        ])
      });
    }

    if (url.includes('/products')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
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
    }

    if (url.includes('/inventory')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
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
    }

    if (url.includes('/purchases')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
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
    }

    if (url.includes('/suppliers')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([
          { id: 1, name: 'شركة الوادي للزيوت العطرية', phoneNumber: '01011112222', address: 'القاهرة', balance: 0 }
        ])
      });
    }

    if (url.includes('/customers')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          items: [
            { id: 1, name: 'أحمد محمود التاجر', phoneNumber: '01099998888', outstandingBalance: 0 }
          ],
          totalCount: 1
        })
      });
    }

    if (url.includes('/users')) {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        body: JSON.stringify([
          { id: 1, fullName: 'مدير المتجر', username: 'admin', phoneNumber: '01004799796', role: 'TenantOwner', isActive: true, createdAtUtc: '2026-01-15' }
        ])
      });
    }

    return route.fulfill({
      status: 200,
      headers: corsHeaders,
      body: JSON.stringify({})
    });
  });
}

async function loginSession(page: any, theme: 'light' | 'dark' = 'light') {
  await page.goto('/login');
  await page.waitForLoadState('networkidle');

  await page.fill('#phoneInput', '01004799796');
  await page.fill('#passwordInput', '123456');
  await page.click('button[type="submit"]');

  await page.waitForTimeout(1000);

  if (theme === 'dark') {
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      localStorage.setItem('finzone_pos_theme', 'dark');
      sessionStorage.setItem('finzone_pos_theme', 'dark');
    });
  } else {
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('finzone_pos_theme', 'light');
      sessionStorage.setItem('finzone_pos_theme', 'light');
    });
  }
}

// Dedicated Compact Tablet Matrix: 700x815 Primary + Nearby Sizes
const COMPACT_VIEWPORTS = [
  { name: 'primary-700x815', width: 700, height: 815, label: 'Primary Target (700x815)' },
  { name: 'nearby-680x800', width: 680, height: 800, label: 'Nearby Viewport (680x800)' },
  { name: 'nearby-700x800', width: 700, height: 800, label: 'Nearby Viewport (700x800)' },
  { name: 'nearby-720x820', width: 720, height: 820, label: 'Nearby Viewport (720x820)' },
  { name: 'nearby-750x850', width: 750, height: 850, label: 'Nearby Viewport (750x850)' },
  { name: 'nearby-700x900', width: 700, height: 900, label: 'Nearby Viewport (700x900)' },
  { name: 'landscape-815x700', width: 815, height: 700, label: 'Compact Tablet Landscape (815x700)' }
];

test.describe('Compact Tablet (700x815 & Nearby) Verification Suite', () => {
  for (const vp of COMPACT_VIEWPORTS) {
    test(`[Compact Tablet] ${vp.label} - Full Multi-Module Responsive Verification`, async ({ page }) => {
      test.setTimeout(120000);
      await setupMockApis(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await loginSession(page, 'light');

      // 1. Dashboard Overview
      if (!page.url().includes('/dashboard')) {
        await page.goto('/dashboard');
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(400);
      }

      // Check RTL
      const htmlDir = await page.getAttribute('html', 'dir');
      expect(htmlDir).toBe('rtl');

      // Check zero horizontal overflow
      const dashboardOverflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        };
      });
      expect(dashboardOverflow.hasOverflow).toBeFalsy();

      // Check all 11 destinations present
      const destCount = await page.locator('[data-testid="dashboard-destination-card"]').count();
      expect(destCount).toBe(11);

      // Check 4 operational groups
      await expect(page.locator('text=المبيعات').first()).toBeVisible();
      await expect(page.locator('text=المنتجات والمخزون').first()).toBeVisible();
      await expect(page.locator('text=المشتريات').first()).toBeVisible();
      await expect(page.locator('text=إدارة النظام').first()).toBeVisible();

      // Verify header anti-collision: theme toggle & profile trigger must be visible
      await expect(page.locator('[data-testid="theme-toggle-button"]')).toBeVisible();
      await expect(page.locator('[data-testid="admin-dropdown-trigger"]')).toBeVisible();

      // Screenshot Dashboard
      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `dashboard-${vp.name}.png`),
        fullPage: false
      });

      // 2. POS Cashier
      await page.goto('/pos');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const posOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      });
      expect(posOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `pos-${vp.name}.png`),
        fullPage: false
      });

      // 3. Sales History
      await page.goto('/sales');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const salesOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      });
      expect(salesOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `sales-${vp.name}.png`),
        fullPage: false
      });

      // 4. Products List
      await page.goto('/products');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const productsOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      });
      expect(productsOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `products-${vp.name}.png`),
        fullPage: false
      });

      // 5. Inventory
      await page.goto('/inventory');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const invOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      });
      expect(invOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `inventory-${vp.name}.png`),
        fullPage: false
      });

      // 6. User Management
      await page.goto('/settings/users');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const usersOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      });
      expect(usersOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `users-${vp.name}.png`),
        fullPage: false
      });

      // 7. Settings Overview
      await page.goto('/settings');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const settingsOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      });
      expect(settingsOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(SCREENSHOTS_DIR, `settings-${vp.name}.png`),
        fullPage: false
      });
    });
  }

  // Dark Mode at 700x815
  test('Primary Target (700x815) - Dark Mode Theme Verification', async ({ page }) => {
    test.setTimeout(60000);
    await setupMockApis(page);
    await page.setViewportSize({ width: 700, height: 815 });
    await loginSession(page, 'dark');

    if (!page.url().includes('/dashboard')) {
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
    }

    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    expect(isDark).toBeTruthy();

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'dashboard-dark-700x815.png'),
      fullPage: false
    });

    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(400);

    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'pos-dark-700x815.png'),
      fullPage: false
    });
  });
});
