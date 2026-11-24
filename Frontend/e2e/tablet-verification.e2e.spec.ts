import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const UPDATED_DIR = path.resolve('..', 'Documentation', 'UI-UX', 'Tablet-Responsive-Optimization', 'screenshots', 'updated');
if (!fs.existsSync(UPDATED_DIR)) {
  fs.mkdirSync(UPDATED_DIR, { recursive: true });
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

const VIEWPORTS = [
  { name: 'small-tablet-portrait', width: 600, height: 800, category: 'Small Tablet' },
  { name: 'small-tablet-landscape', width: 800, height: 600, category: 'Small Tablet' },
  { name: 'standard-tablet-portrait', width: 768, height: 1024, category: 'Standard Tablet' },
  { name: 'standard-tablet-landscape', width: 1024, height: 768, category: 'Standard Tablet' },
  { name: 'large-tablet-portrait', width: 900, height: 1200, category: 'Large Tablet' },
  { name: 'large-tablet-landscape', width: 1200, height: 900, category: 'Large Tablet' },
  { name: 'large-tablet-ipad-pro', width: 1366, height: 1024, category: 'iPad Pro / Extra Large' },
  { name: 'desktop-regression', width: 1440, height: 900, category: 'Desktop' },
  { name: 'mobile-regression', width: 390, height: 844, category: 'Mobile' },
];

test.describe('Tablet Responsive Optimization Verification Suite', () => {
  for (const vp of VIEWPORTS) {
    test(`[${vp.category}] Viewport ${vp.name} (${vp.width}x${vp.height}) - Home Dashboard & POS Verification`, async ({ page }) => {
      test.setTimeout(120000);
      await setupMockApis(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await loginSession(page, 'light');

      // 1. Test Dashboard Overview & Operational Destinations
      if (!page.url().includes('/dashboard')) {
        await page.goto('/dashboard');
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(400);
      }

      // Verify RTL direction
      const htmlDir = await page.getAttribute('html', 'dir');
      expect(htmlDir).toBe('rtl');

      // Verify no horizontal overflow
      const dashboardOverflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        };
      });
      expect(dashboardOverflow.hasOverflow).toBeFalsy();

      // Verify the 11 operational destinations are present on Dashboard
      const destinationCount = await page.locator('[data-testid="dashboard-destination-card"]').count();
      expect(destinationCount).toBe(11);

      // Verify 4 operational group headers exist
      const salesGroup = page.locator('text=المبيعات');
      const prodGroup = page.locator('text=المنتجات والمخزون');
      const purGroup = page.locator('text=المشتريات');
      const sysGroup = page.locator('text=إدارة النظام');
      await expect(salesGroup.first()).toBeVisible();
      await expect(prodGroup.first()).toBeVisible();
      await expect(purGroup.first()).toBeVisible();
      await expect(sysGroup.first()).toBeVisible();

      // Screenshot Dashboard
      await page.screenshot({
        path: path.join(UPDATED_DIR, `dashboard-${vp.name}.png`),
        fullPage: false
      });

      // 2. Test POS Cashier Register
      await page.goto('/pos');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);

      const posOverflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        };
      });
      expect(posOverflow.hasOverflow).toBeFalsy();

      // Screenshot POS Price Lookup
      await page.screenshot({
        path: path.join(UPDATED_DIR, `pos-lookup-${vp.name}.png`),
        fullPage: false
      });

      // Switch to Invoice Mode
      const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
      if (await startInvoiceBtn.isVisible()) {
        await startInvoiceBtn.click();
        await page.waitForTimeout(300);

        // Screenshot POS Active Invoice Mode
        await page.screenshot({
          path: path.join(UPDATED_DIR, `pos-invoice-${vp.name}.png`),
          fullPage: false
        });
      }

      // 3. Test Sales History
      await page.goto('/sales');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const salesOverflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        };
      });
      expect(salesOverflow.hasOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(UPDATED_DIR, `sales-history-${vp.name}.png`),
        fullPage: false
      });

      // 4. Test Products List
      await page.goto('/products');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);

      const productsOverflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
        };
      });
      expect(productsOverflow.hasOverflow).toBeFalsy();

      await page.screenshot({
        path: path.join(UPDATED_DIR, `products-${vp.name}.png`),
        fullPage: false
      });
    });
  }

  // Dark Mode Verification at Standard Tablet Portrait & Landscape
  test('Standard Tablet Portrait (768x1024) - Dark Mode Theme Verification', async ({ page }) => {
    test.setTimeout(60000);
    await setupMockApis(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    await loginSession(page, 'dark');

    if (!page.url().includes('/dashboard')) {
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
    }

    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    expect(isDark).toBeTruthy();

    await page.screenshot({
      path: path.join(UPDATED_DIR, 'dashboard-dark-768x1024.png'),
      fullPage: false
    });

    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    await page.screenshot({
      path: path.join(UPDATED_DIR, 'pos-dark-768x1024.png'),
      fullPage: false
    });
  });

  test('Standard Tablet Landscape (1024x768) - Dark Mode Theme Verification', async ({ page }) => {
    test.setTimeout(60000);
    await setupMockApis(page);
    await page.setViewportSize({ width: 1024, height: 768 });
    await loginSession(page, 'dark');

    if (!page.url().includes('/dashboard')) {
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
    }

    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    expect(isDark).toBeTruthy();

    await page.screenshot({
      path: path.join(UPDATED_DIR, 'dashboard-dark-1024x768.png'),
      fullPage: false
    });

    await page.goto('/pos');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")').first();
    if (await startInvoiceBtn.isVisible()) {
      await startInvoiceBtn.click();
      await page.waitForTimeout(300);
    }

    await page.screenshot({
      path: path.join(UPDATED_DIR, 'pos-dark-1024x768.png'),
      fullPage: false
    });
  });
});
