import { test, expect } from '@playwright/test';

/**
 * E2E Suite: Manual / Manufacturer Barcode Registration & POS Integration
 * Younes Perfumes & Cosmetics POS System
 * Tests:
 * 1. Button "إضافة باركود يدوي" presence on Product Details page
 * 2. Manual barcode registration with leading zero preservation (e.g. 012345678905)
 * 3. Consistent Barcode Card display (Product Name, Scanned Barcode Image, Exact Barcode, Selling Price)
 * 4. Thermal Label Print integration for manual barcodes
 * 5. Conflict handling (already assigned to another product vs same product vs empty)
 * 6. POS Barcode scanning identifying the product without creating duplicates
 * 7. Existing automatic Code 128 generation preserved
 */
test.describe('Manual / Existing Barcode Registration E2E', () => {
  let mockProducts: any[] = [];
  let barcodeReservations: Record<string, { productId: number; status: string }> = {};

  test.beforeEach(async ({ page }) => {
    // Reset test database state
    mockProducts = [
      {
        id: 1,
        name: 'عطر ديور سوفاج أو دو بارفيوم 100مل',
        categoryId: 1,
        categoryName: 'عطور رجالية',
        supplierId: 1,
        supplierName: 'شركة ديور العالمية',
        defaultPurchasePrice: 450,
        sellingPrice: 750,
        barcodeNumber: null, // Initial: No barcode
        barcodeFormat: null,
        barcodeSource: null,
        createdAtUtc: '2026-11-01T10:00:00Z',
        lastModifiedAtUtc: null
      },
      {
        id: 2,
        name: 'عطر شانيل بلو 100مل',
        categoryId: 1,
        categoryName: 'عطور رجالية',
        supplierId: 2,
        supplierName: 'شركة شانيل',
        defaultPurchasePrice: 500,
        sellingPrice: 850,
        barcodeNumber: '3145891073607', // Existing EAN-13 assigned
        barcodeFormat: 'EAN_13',
        barcodeSource: 'Manual',
        createdAtUtc: '2026-11-01T11:00:00Z',
        lastModifiedAtUtc: null
      }
    ];

    barcodeReservations = {
      '3145891073607': { productId: 2, status: 'Active' }
    };

    // Auth routes
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'mock-jwt-token', role: 'Admin', userId: 1 })
      });
    });

    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 1, username: 'admin', role: 'Admin' })
      });
    });

    // Mock stock query
    await page.route(/\/api\/v1\/inventory\/by-product\/\d+/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          productId: 1,
          productName: 'عطر ديور سوفاج',
          availableQuantity: 25,
          lastUpdatedUtc: '2026-11-10T12:00:00Z'
        })
      });
    });

    // Mock barcodes lookup API for POS and search
    await page.route(/\/api\/v1\/barcodes\/lookup\/(.+)/i, async (route) => {
      const match = route.request().url().match(/\/api\/v1\/barcodes\/lookup\/(.+)$/i);
      const code = match ? decodeURIComponent(match[1]).trim() : '';

      const product = mockProducts.find((p) => p.barcodeNumber === code);
      if (product) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            productId: product.id,
            productName: product.name,
            categoryId: product.categoryId,
            categoryName: product.categoryName,
            supplierId: product.supplierId,
            supplierName: product.supplierName,
            sellingPrice: product.sellingPrice,
            defaultPurchasePrice: product.defaultPurchasePrice,
            barcodeNumber: product.barcodeNumber
          })
        });
      } else {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({
            title: 'Not Found',
            status: 404,
            detail: `Barcode '${code}' not found in registry.`
          })
        });
      }
    });

    // Mock Products API
    await page.route(/\/api\/v1\/products(\/.*)?/i, async (route) => {
      const url = new URL(route.request().url());
      const method = route.request().method();

      // Manual Barcode Registration: POST /api/v1/products/{id}/barcode/manual
      const manualMatch = url.pathname.match(/\/api\/v1\/products\/(\d+)\/barcode\/manual$/i);
      if (manualMatch && method === 'POST') {
        const prodId = Number(manualMatch[1]);
        const body = route.request().postDataJSON();
        const code = (body.barcodeNumber || '').trim();

        if (!code) {
          return route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({
              title: 'Validation Failed',
              status: 400,
              detail: 'يرجى إدخال أو مسح رقم الباركود.'
            })
          });
        }

        const product = mockProducts.find((p) => p.id === prodId);
        if (!product) {
          return route.fulfill({ status: 404 });
        }

        // Rule: Already assigned to this product
        if (product.barcodeNumber === code) {
          return route.fulfill({
            status: 400,
            contentType: 'application/json',
            body: JSON.stringify({
              code: 'BARCODE_ALREADY_ASSIGNED_TO_THIS_PRODUCT',
              status: 400,
              detail: `هذا الباركود '${code}' مسجل بالفعل لهذا المنتج الحالي.`
            })
          });
        }

        // Rule: Conflict with another product
        const conflictOwner = mockProducts.find((p) => p.barcodeNumber === code && p.id !== prodId);
        if (conflictOwner) {
          return route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              code: 'BARCODE_CONFLICT_ASSIGNED_TO_ANOTHER_PRODUCT',
              status: 409,
              detail: `تعذر تسجيل الباركود: الرمز '${code}' مسجل بالفعل لمنتج آخر: '${conflictOwner.name}' (معرّف #${conflictOwner.id}).`
            })
          });
        }

        // Detect format
        let format = 'CODE_128';
        if (/^\d{12}$/.test(code)) format = 'UPC_A';
        else if (/^\d{13}$/.test(code)) format = 'EAN_13';
        else if (/^\d{8}$/.test(code)) format = 'EAN_8';

        // Register
        product.barcodeNumber = code;
        product.barcodeFormat = format;
        product.barcodeSource = 'Manual';
        barcodeReservations[code] = { productId: prodId, status: 'Active' };

        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            productId: prodId,
            barcodeNumber: code,
            barcodeFormat: format,
            barcodeImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            isNewlyAssigned: true,
            barcodeSource: 'Manual'
          })
        });
      }

      // Automatic Barcode Generation: POST /api/v1/products/{id}/barcode
      const autoGenMatch = url.pathname.match(/\/api\/v1\/products\/(\d+)\/barcode$/i);
      if (autoGenMatch && method === 'POST') {
        const prodId = Number(autoGenMatch[1]);
        const product = mockProducts.find((p) => p.id === prodId);
        const nextCode = '100099';
        product.barcodeNumber = nextCode;
        product.barcodeFormat = 'CODE_128';
        product.barcodeSource = 'Generated';

        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            productId: prodId,
            barcodeNumber: nextCode,
            barcodeFormat: 'CODE_128',
            barcodeImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            isNewlyAssigned: true,
            barcodeSource: 'Generated'
          })
        });
      }

      // Label retrieval: GET /api/v1/products/{id}/barcode/label
      const labelMatch = url.pathname.match(/\/api\/v1\/products\/(\d+)\/barcode\/label$/i);
      if (labelMatch && method === 'GET') {
        const prodId = Number(labelMatch[1]);
        const product = mockProducts.find((p) => p.id === prodId);
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            productName: product.name,
            sellingPrice: product.sellingPrice,
            barcodeNumber: product.barcodeNumber,
            barcodeFormat: product.barcodeFormat || 'CODE_128',
            barcodeSource: product.barcodeSource || 'Generated',
            barcodeImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
          })
        });
      }

      // Single Product: GET /api/v1/products/{id}
      const singleMatch = url.pathname.match(/\/api\/v1\/products\/(\d+)$/i);
      if (singleMatch && method === 'GET') {
        const prodId = Number(singleMatch[1]);
        const product = mockProducts.find((p) => p.id === prodId);
        if (product) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(product)
          });
        }
        return route.fulfill({ status: 404 });
      }

      // Products List: GET /api/v1/products
      if (method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockProducts)
        });
      }

      return route.continue();
    });

    // Mock POS drafts
    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    // Mock dashboard summary
    await page.route('**/api/v1/dashboard/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalSalesToday: 0,
          totalInvoicesToday: 0,
          lowStockCount: 0
        })
      });
    });

    // Perform standard PIN login
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('1. Product without barcode displays "إضافة باركود يدوي" button and opens clean scanning modal', async ({ page }) => {
    await page.goto('/products/1');
    await page.waitForLoadState('networkidle');

    // Verify product name and header
    await expect(page.locator('h1, h2').filter({ hasText: 'عطر ديور سوفاج' }).first()).toBeVisible();

    // Both "توليد باركود كود 128 تسلسلي" and "إضافة باركود يدوي" buttons must be present
    const manualBtn = page.getByRole('button', { name: /إضافة باركود يدوي/ }).first();
    await expect(manualBtn).toBeVisible();

    // Click button to open manual registration modal
    await manualBtn.click();

    // Verify modal elements
    const modalInput = page.locator('app-manual-barcode-modal input[placeholder*="امسح الباركود"]');
    await expect(modalInput).toBeVisible();
    await expect(page.locator('app-manual-barcode-modal').getByRole('button', { name: /تسجيل وحفظ الباركود/ })).toBeVisible();
  });

  test('2. Registering manufacturer barcode with leading zeros strictly preserves all digits and updates Barcode Card', async ({ page }) => {
    await page.goto('/products/1');
    await page.waitForLoadState('networkidle');

    // Open modal
    await page.getByRole('button', { name: /إضافة باركود يدوي/ }).first().click();

    // Type manufacturer barcode containing leading zero (e.g. UPC-A '012345678905')
    const barcodeInput = page.locator('app-manual-barcode-modal input[placeholder*="امسح الباركود"]');
    await barcodeInput.fill('012345678905');

    // Click register button
    const submitBtn = page.getByRole('button', { name: /تسجيل وحفظ الباركود/ });
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    // Verify modal closes
    await expect(page.locator('app-manual-barcode-modal')).toBeHidden();

    // Verify Barcode Showcase card displays exact barcode number with leading zero
    const barcodeCard = page.locator('.p-4.bg-white.text-black');
    await expect(barcodeCard).toBeVisible();
    await expect(barcodeCard.locator('p.font-mono')).toHaveText('012345678905');
    await expect(barcodeCard).toContainText('عطر ديور سوفاج');
    await expect(barcodeCard).toContainText('750.00'); // Selling price strictly per DEC-01

    // Verify Barcode Source badge
    await expect(page.locator('text=باركود مصنعي يدوي')).toBeVisible();
    await expect(page.locator('text=UPC_A')).toBeVisible();
  });

  test('3. Printing label of manually registered barcode opens thermal preview with exact number and selling price', async ({ page }) => {
    // Set Product 1 to have manual barcode
    mockProducts[0].barcodeNumber = '012345678905';
    mockProducts[0].barcodeFormat = 'UPC_A';
    mockProducts[0].barcodeSource = 'Manual';

    await page.goto('/products/1');
    await page.waitForLoadState('networkidle');

    // Click print label
    await page.getByRole('button', { name: /طباعة ملصق الباركود/ }).first().click();

    // Check sticker mockup in print modal
    const sticker = page.locator('#thermal-label-preview');
    await expect(sticker).toBeVisible();
    await expect(sticker).toContainText('012345678905');
    await expect(sticker).toContainText('750.00');
    await expect(sticker).toContainText('عطر ديور سوفاج');

    // Close print modal
    await page.locator('app-barcode-label-print-modal').getByRole('button', { name: 'إلغاء' }).click();
    await expect(sticker).toBeHidden();
  });

  test('4. Conflict validation: Rejecting barcode already assigned to another product and showing warning for same product', async ({ page }) => {
    await page.goto('/products/1');
    await page.waitForLoadState('networkidle');

    // Open modal
    await page.getByRole('button', { name: /إضافة باركود يدوي/ }).first().click();

    // Try assigning barcode that already belongs to Product 2 ('3145891073607')
    const barcodeInput = page.locator('app-manual-barcode-modal input[placeholder*="امسح الباركود"]');
    await barcodeInput.fill('3145891073607');
    await page.getByRole('button', { name: /تسجيل وحفظ الباركود/ }).click();

    // Conflict error should be displayed identifying the conflicting product
    const errorBox = page.locator('app-manual-barcode-modal .animate-shake, app-manual-barcode-modal [class*="bg-[#7F1D1D]"]');
    await expect(errorBox).toBeVisible();
    await expect(errorBox).toContainText('مسجل بالفعل لمنتج آخر');
    await expect(errorBox).toContainText('عطر شانيل بلو');

    // Try submitting empty
    await barcodeInput.fill('');
    await page.getByRole('button', { name: /تراجع وإلغاء/ }).click();

    // Now test registering the same barcode currently assigned to Product 2 on Product 2's page
    await page.goto('/products/2');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: /إضافة باركود يدوي/ }).first().click();
    const barcodeInput2 = page.locator('app-manual-barcode-modal input[placeholder*="امسح الباركود"]');
    await barcodeInput2.fill('3145891073607');
    await page.getByRole('button', { name: /تسجيل وحفظ الباركود/ }).click();

    // Same barcode warning should appear
    await expect(page.locator('app-manual-barcode-modal')).toContainText('هذا الباركود مسجل بالفعل لهذا المنتج الحالي');
  });

  test('5. Scanning registered barcode in POS identifies the product without creating duplicates', async ({ page }) => {
    // Ensure Product 1 has the manual barcode registered
    mockProducts[0].barcodeNumber = '012345678905';
    mockProducts[0].barcodeFormat = 'UPC_A';
    mockProducts[0].barcodeSource = 'Manual';

    await page.goto('/pos');
    await page.waitForLoadState('networkidle');

    // If POS is in idle view, click start new invoice
    const startInvoiceBtn = page.locator('button:has-text("بدء فاتورة جديدة")');
    if (await startInvoiceBtn.count() > 0 && await startInvoiceBtn.first().isVisible()) {
      await startInvoiceBtn.first().click();
      await page.waitForTimeout(300);
    }

    // Find POS product search input
    const searchInput = page.locator('input[placeholder*="باركود"]').first();
    await expect(searchInput).toBeVisible();

    // Type the registered barcode '012345678905' and press Enter (simulating hardware barcode scan)
    await searchInput.fill('012345678905');
    await searchInput.press('Enter');

    // Verify product is resolved and added to the sales invoice line items
    await expect(page.locator('table tr p, tr td').filter({ hasText: 'عطر ديور سوفاج' }).first()).toBeVisible();
    await expect(page.locator('body')).toContainText('750.00');
  });

  test('6. Existing automatic sequential Code 128 barcode generation works untouched', async ({ page }) => {
    await page.goto('/products/1');
    await page.waitForLoadState('networkidle');

    // Click "توليد باركود كود 128 تسلسلي"
    const autoGenBtn = page.getByRole('button', { name: /توليد باركود كود 128/ }).first();
    await expect(autoGenBtn).toBeVisible();
    await autoGenBtn.click();

    // Verify generated Code 128 appears on the barcode card
    const barcodeCard = page.locator('.p-4.bg-white.text-black');
    await expect(barcodeCard).toBeVisible();
    await expect(barcodeCard.locator('p.font-mono')).toHaveText('100099');
    await expect(page.locator('text=توليد آلي كود 128')).toBeVisible();
  });
});
