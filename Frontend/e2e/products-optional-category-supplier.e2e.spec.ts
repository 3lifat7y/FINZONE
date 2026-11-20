import { test, expect } from '@playwright/test';

/**
 * E2E Suite: Products Without Supplier or Category
 * Tests all 4 combinations:
 * 1. Product with Category and Supplier
 * 2. Product with Category only
 * 3. Product with Supplier only
 * 4. Product without Category or Supplier
 * Verifies creation, editing, listing, details display, and dropdown availability.
 */
test.describe('Products Without Supplier or Category E2E', () => {
  const mockCategories = [
    { id: 10, name: 'عطور شرقية' },
    { id: 20, name: 'مستحضرات تجميل' }
  ];

  const mockSuppliers = [
    { id: 100, name: 'شركة الأمل للتوريدات' },
    { id: 200, name: 'مؤسسة الرياض للعود' }
  ];

  let mockProducts: any[] = [
    {
      id: 1,
      name: 'عطر الياسمين الملكي (كامل)',
      categoryId: 10,
      categoryName: 'عطور شرقية',
      supplierId: 100,
      supplierName: 'شركة الأمل للتوريدات',
      defaultPurchasePrice: 150,
      sellingPrice: 300,
      barcodeNumber: '100001',
      createdAtUtc: '2026-11-05T10:00:00Z',
      lastModifiedAtUtc: null
    },
    {
      id: 2,
      name: 'عطر العود النقي (تصنيف فقط)',
      categoryId: 10,
      categoryName: 'عطور شرقية',
      supplierId: null,
      supplierName: null,
      defaultPurchasePrice: 200,
      sellingPrice: 400,
      barcodeNumber: '100002',
      createdAtUtc: '2026-11-05T11:00:00Z',
      lastModifiedAtUtc: null
    },
    {
      id: 3,
      name: 'زيت الصندل الفاخر (مورد فقط)',
      categoryId: null,
      categoryName: null,
      supplierId: 100,
      supplierName: 'شركة الأمل للتوريدات',
      defaultPurchasePrice: 180,
      sellingPrice: 360,
      barcodeNumber: '100003',
      createdAtUtc: '2026-11-05T12:00:00Z',
      lastModifiedAtUtc: null
    },
    {
      id: 4,
      name: 'معطر جو منزلي (بدون مورد أو تصنيف)',
      categoryId: null,
      categoryName: null,
      supplierId: null,
      supplierName: null,
      defaultPurchasePrice: 50,
      sellingPrice: 100,
      barcodeNumber: null,
      createdAtUtc: '2026-11-05T13:00:00Z',
      lastModifiedAtUtc: null
    }
  ];

  test.beforeEach(async ({ page }) => {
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

    // Categories & Suppliers lookup (case-insensitive route matching)
    await page.route(/\/api\/v1\/categories\/lookup/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockCategories)
      });
    });

    await page.route(/\/api\/v1\/suppliers\/lookup/i, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSuppliers)
      });
    });

    // Products API (case-insensitive route matching)
    await page.route(/\/api\/v1\/products/i, async (route) => {
      const url = new URL(route.request().url());
      const method = route.request().method();

      if (method === 'GET') {
        const idMatch = url.pathname.match(/\/api\/v1\/products\/(\d+)$/i);
        if (idMatch) {
          const id = parseInt(idMatch[1], 10);
          const prod = mockProducts.find((p) => p.id === id);
          if (prod) {
            await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(prod) });
          } else {
            await route.fulfill({ status: 404 });
          }
          return;
        }

        // List filtering
        let list = [...mockProducts];
        const search = url.searchParams.get('searchTerm');
        const catId = url.searchParams.get('categoryId');
        const supId = url.searchParams.get('supplierId');

        if (search) {
          list = list.filter((p) => p.name.includes(search));
        }
        if (catId) {
          list = list.filter((p) => p.categoryId === parseInt(catId, 10));
        }
        if (supId) {
          list = list.filter((p) => p.supplierId === parseInt(supId, 10));
        }

        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(list)
        });
      } else if (method === 'POST') {
        const body = route.request().postDataJSON();
        const newId = mockProducts.length + 1;
        const cat = mockCategories.find((c) => c.id === body.categoryId);
        const sup = mockSuppliers.find((s) => s.id === body.supplierId);

        const newProd = {
          id: newId,
          name: body.name,
          categoryId: body.categoryId || null,
          categoryName: cat?.name || null,
          supplierId: body.supplierId || null,
          supplierName: sup?.name || null,
          defaultPurchasePrice: body.defaultPurchasePrice || 0,
          sellingPrice: body.sellingPrice,
          barcodeNumber: null,
          createdAtUtc: new Date().toISOString(),
          lastModifiedAtUtc: null
        };
        mockProducts.push(newProd);

        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(newProd)
        });
      } else if (method === 'PUT') {
        const idMatch = url.pathname.match(/\/api\/v1\/products\/(\d+)$/i);
        const id = parseInt(idMatch![1], 10);
        const body = route.request().postDataJSON();
        const cat = mockCategories.find((c) => c.id === body.categoryId);
        const sup = mockSuppliers.find((s) => s.id === body.supplierId);

        const prodIndex = mockProducts.findIndex((p) => p.id === id);
        if (prodIndex >= 0) {
          mockProducts[prodIndex] = {
            ...mockProducts[prodIndex],
            name: body.name,
            categoryId: body.categoryId || null,
            categoryName: cat?.name || null,
            supplierId: body.supplierId || null,
            supplierName: sup?.name || null,
            defaultPurchasePrice: body.defaultPurchasePrice || 0,
            sellingPrice: body.sellingPrice,
            lastModifiedAtUtc: new Date().toISOString()
          };
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(mockProducts[prodIndex])
          });
        }
      }
    });

    // Login
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('1. Products list correctly displays products across all 4 category/supplier combinations', async ({ page }) => {
    await page.goto('/products');
    await expect(page.getByRole('heading', { name: 'دليل المنتجات والعطور' })).toBeVisible();

    // Verify all 4 products are listed inside table
    const table = page.locator('table');
    await expect(table.getByText('عطر الياسمين الملكي (كامل)')).toBeVisible();
    await expect(table.getByText('عطر العود النقي (تصنيف فقط)')).toBeVisible();
    await expect(table.getByText('زيت الصندل الفاخر (مورد فقط)')).toBeVisible();
    await expect(table.getByText('معطر جو منزلي (بدون مورد أو تصنيف)')).toBeVisible();

    // Verify table has 4 product rows
    const rows = page.locator('table tbody tr');
    await expect(rows).toHaveCount(4);

    // Verify no null or undefined text displayed
    const pageText = await page.textContent('table');
    expect(pageText).not.toContain('null');
    expect(pageText).not.toContain('undefined');
  });

  test('2. Product details page gracefully renders null category and supplier', async ({ page }) => {
    // Navigate to product 4 (neither category nor supplier)
    await page.goto('/products/4');
    await expect(page.getByRole('heading', { name: 'معطر جو منزلي (بدون مورد أو تصنيف)' })).toBeVisible();

    // Check category and supplier cards
    await expect(page.getByText('غير محدد (بدون تصنيف)')).toBeVisible();
    await expect(page.getByText('غير محدد (بدون مورد)')).toBeVisible();

    const detailsText = await page.textContent('body');
    expect(detailsText).not.toContain('null');
    expect(detailsText).not.toContain('undefined');
  });

  test('3. Create a product without selecting category or supplier', async ({ page }) => {
    await page.goto('/products/create');
    await expect(page.getByRole('heading', { name: 'إدراج عطر / منتج جديد في الدليل' })).toBeVisible();

    // Fill only name and selling price (category and supplier left at default null)
    await page.locator('app-input[formControlName="name"] input').fill('مسك الطهارة الحر');
    await page.locator('input[formControlName="sellingPrice"]').fill('180');

    // Submit button should be enabled
    const submitBtn = page.getByRole('button', { name: 'حفظ المنتج في الدليل' });
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    // Should redirect to product details
    await expect(page).toHaveURL(/\/products\/\d+/);
    await expect(page.getByRole('heading', { name: 'مسك الطهارة الحر' })).toBeVisible();
    await expect(page.getByText('غير محدد (بدون تصنيف)')).toBeVisible();
    await expect(page.getByText('غير محدد (بدون مورد)')).toBeVisible();
  });

  test('4. Edit product to add category and supplier, then clear them', async ({ page }) => {
    await page.goto('/products/4/edit');
    await expect(page.getByRole('heading', { name: 'معطر جو منزلي (بدون مورد أو تصنيف)' })).toBeVisible();

    // Assign Category and Supplier
    await page.locator('select[formControlName="categoryId"]').selectOption({ label: 'مستحضرات تجميل' });
    await page.locator('select[formControlName="supplierId"]').selectOption({ label: 'شركة الأمل للتوريدات' });

    await page.getByRole('button', { name: 'حفظ التعديلات التجارية' }).click();
    await expect(page).toHaveURL(/\/products\/4$/);

    // Verify updated values on details
    await expect(page.getByText('مستحضرات تجميل').first()).toBeVisible();
    await expect(page.getByText('شركة الأمل للتوريدات').first()).toBeVisible();

    // Now edit again and clear both
    await page.goto('/products/4/edit');
    await expect(page.getByRole('heading', { name: 'معطر جو منزلي (بدون مورد أو تصنيف)' })).toBeVisible();

    await page.locator('select[formControlName="categoryId"]').selectOption({ label: 'بدون تصنيف (اختياري)' });
    await page.locator('select[formControlName="supplierId"]').selectOption({ label: 'بدون مورد (اختياري)' });

    await page.getByRole('button', { name: 'حفظ التعديلات التجارية' }).click();
    await expect(page).toHaveURL(/\/products\/4$/);

    // Verify cleared
    await expect(page.getByText('غير محدد (بدون تصنيف)')).toBeVisible();
    await expect(page.getByText('غير محدد (بدون مورد)')).toBeVisible();
  });
});
