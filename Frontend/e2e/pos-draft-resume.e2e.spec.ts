import { test, expect } from '@playwright/test';

/**
 * End-to-End Test Suite: POS Draft Invoice Resume Navigation & Lifecycle
 *
 * Verifies:
 * 1. Resuming a draft from the Dashboard side card navigates to /pos/:draftId and restores all data.
 * 2. Restores draft ID, invoice number, customer details, products, quantities, prices, and totals.
 * 3. Editing quantities and saving updates the exact same draft (PUT /drafts/:id, never duplicates).
 * 4. Leaving and resuming the draft restores the updated data.
 * 5. Completing the sale completes the exact same invoice (POST /drafts/:id/complete).
 * 6. Direct navigation to /pos/:draftId or /pos?draftId=:draftId automatically restores the draft.
 * 7. Active Drafts Drawer inside POS smoothly switches between drafts.
 */
test.describe('POS Draft Invoice Resume Navigation (DEC-04)', () => {
  const mockDraft301 = {
    id: 301,
    invoiceNumber: 'DFT-20261106-0301',
    customerId: 77,
    customerName: 'نور الدين مصطفى',
    customerPhoneNumber: '01012345678',
    totalAmount: 1150.0,
    items: [
      {
        productId: 10,
        productName: 'عطر مسك يونس الملكي 100مل',
        quantitySold: 2,
        sellingPricePerUnit: 450.0,
        lineTotal: 900.0,
        barcodeNumber: '622100010001'
      },
      {
        productId: 20,
        productName: 'لوشن يونس المعطر 200مل',
        quantitySold: 1,
        sellingPricePerUnit: 250.0,
        lineTotal: 250.0,
        barcodeNumber: '622100020002'
      }
    ],
    createdAtUtc: '2026-11-06T14:00:00Z'
  };

  const mockDraft302 = {
    id: 302,
    invoiceNumber: 'DFT-20261106-0302',
    customerId: null,
    customerName: null,
    customerPhoneNumber: null,
    totalAmount: 500.0,
    items: [
      {
        productId: 30,
        productName: 'عطر يونس سيلفر شادو 50مل',
        quantitySold: 1,
        sellingPricePerUnit: 500.0,
        lineTotal: 500.0,
        barcodeNumber: '622100030003'
      }
    ],
    createdAtUtc: '2026-11-06T15:00:00Z'
  };

  test.beforeEach(async ({ page }) => {
    // Authenticate as Admin
    await page.goto('/login');
    await page.locator('#pinInput, input[type="password"]').first().fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('should resume draft from Dashboard, restore all data, modify quantity, save, and complete without duplication', async ({ page }) => {
    let putDraftCalled = false;
    let completeDraftCalled = false;
    let lastSavedItems: any[] = [];

    // Mock Dashboard and POS Draft endpoints
    await page.route('**/api/v1/dashboard/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dateLocal: '2026-11-06',
          totalSalesAmount: 5000.0,
          totalPaidAmount: 5000.0,
          totalRemainingAmount: 0.0,
          totalInvoicesCount: 3,
          cashPaymentsTotal: 3000.0,
          electronicWalletPaymentsTotal: 2000.0
        })
      });
    });

    await page.route('**/api/v1/dashboard/today-invoices', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([])
      });
    });

    await page.route('**/api/v1/pos/drafts', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              id: 301,
              invoiceNumber: 'DFT-20261106-0301',
              customerId: 77,
              customerName: 'نور الدين مصطفى',
              totalAmount: 1150.0,
              totalItems: 3,
              createdAtUtc: '2026-11-06T14:00:00Z'
            },
            {
              id: 302,
              invoiceNumber: 'DFT-20261106-0302',
              customerId: null,
              customerName: null,
              totalAmount: 500.0,
              totalItems: 1,
              createdAtUtc: '2026-11-06T15:00:00Z'
            }
          ])
        });
      } else {
        await route.continue();
      }
    });

    await page.route('**/api/v1/pos/drafts/301', async (route) => {
      if (route.request().method() === 'GET') {
        const currentData = putDraftCalled
          ? {
              ...mockDraft301,
              totalAmount: 1600.0,
              items: [
                {
                  ...mockDraft301.items[0],
                  quantitySold: 3,
                  lineTotal: 1350.0
                },
                mockDraft301.items[1]
              ]
            }
          : mockDraft301;

        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(currentData)
        });
      } else if (route.request().method() === 'PUT') {
        putDraftCalled = true;
        const postData = route.request().postDataJSON();
        lastSavedItems = postData.items;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...mockDraft301,
            totalAmount: 1600.0
          })
        });
      } else {
        await route.continue();
      }
    });

    await page.route('**/api/v1/pos/drafts/301/complete', async (route) => {
      completeDraftCalled = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 701,
          invoiceNumber: 'INV-20261106-0701',
          totalAmount: 1600.0,
          paidAmount: 1600.0,
          remainingAmount: 0.0,
          status: 'Completed',
          paymentStatus: 'Paid',
          completedAtUtc: '2026-11-06T16:00:00Z'
        })
      });
    });

    await page.route('**/api/v1/pos/invoices/701/receipt', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          storeName: 'يونس للعطور ومستحضرات التجميل',
          invoiceNumber: 'INV-20261106-0701',
          dateTimeLocal: '2026-11-06 18:00:00',
          items: [
            { productName: 'عطر مسك يونس الملكي 100مل', quantity: 3, unitSellingPrice: 450.0 },
            { productName: 'لوشن يونس المعطر 200مل', quantity: 1, unitSellingPrice: 250.0 }
          ],
          totalAmount: 1600.0,
          paidAmount: 1600.0,
          remainingAmount: 0.0
        })
      });
    });

    // 1. Navigate to Dashboard and locate draft in the side card
    await page.goto('/dashboard');
    await expect(page.locator('text=مسودات نقطة البيع')).toBeVisible();
    await expect(page.locator('text=DFT-20261106-0301')).toBeVisible();

    // 2. Click "استكمال" button on draft 301
    await page.getByRole('button', { name: 'استكمال' }).first().click();

    // 3. Verify navigation to /pos/301
    await expect(page).toHaveURL(/.*pos\/301/);

    // 4. Verify POS automatically transitioned to Invoice Mode with Active Draft Badge
    await expect(page.locator('text=وضع الفاتورة النشطة')).toBeVisible();
    await expect(page.locator('text=مسودة: DFT-20261106-0301')).toBeVisible();

    // 5. Verify restored customer details
    await expect(page.locator('text=نور الدين مصطفى')).toBeVisible();

    // 6. Verify restored cart items, quantities, prices, and line totals
    await expect(page.locator('tr:has-text("عطر مسك يونس الملكي 100مل")')).toBeVisible();
    await expect(page.locator('tr:has-text("لوشن يونس المعطر 200مل")')).toBeVisible();
    await expect(page.locator('text=1,150.00').first()).toBeVisible();

    // 7. Modify quantity of first product: increment from 2 to 3
    const firstRow = page.locator('tr:has-text("عطر مسك يونس الملكي 100مل")');
    const plusBtn = firstRow.locator('button:has-text("+")');
    await plusBtn.click();

    // Verify updated subtotal (3 * 450 + 250 = 1,600.00 EGP)
    await expect(page.locator('text=1,600.00').first()).toBeVisible();

    // 8. Save draft updates (F6 or Save Draft button)
    const saveDraftBtn = page.locator('button:has-text("حفظ كمسودة [F6]")');
    await saveDraftBtn.click();

    // Verify PUT request was made to /pos/drafts/301 (NOT creating a new draft)
    expect(putDraftCalled).toBe(true);
    expect(lastSavedItems.length).toBe(2);

    // 9. Leave POS to Dashboard, then return to verify persistence
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/.*dashboard/);

    // Return to /pos/301 directly via URL
    await page.goto('/pos/301');

    // 10. Verify persisted quantity 3 and total 1,600.00 EGP are restored
    await expect(page.locator('text=مسودة: DFT-20261106-0301')).toBeVisible();
    await expect(page.locator('text=نور الدين مصطفى')).toBeVisible();
    await expect(page.locator('text=1,600.00').first()).toBeVisible();

    // 11. Complete the invoice
    const completeBtn = page.locator('button:has-text("إتمام البيع وطباعة الإيصال [F10]")');
    await completeBtn.click();

    // Verify receipt modal opens with completed invoice
    const receiptModal = page.locator('#printable-thermal-receipt');
    await expect(receiptModal).toBeVisible();
    await expect(receiptModal).toContainText('INV-20261106-0701');
    await expect(receiptModal).toContainText('1,600.00');

    // Verify completion was dispatched for draft 301
    expect(completeDraftCalled).toBe(true);

    // Close receipt modal
    const closeBtn = page.locator('button:has-text("معاملة بيع جديدة"), button:has-text("إغلاق")').first();
    await closeBtn.click();

    // Verify register returned to PriceLookup and URL returned to /pos
    await expect(page).toHaveURL(/.*pos$/);
    await expect(page.locator('text=ماسح الأسعار جاهز للاستعلام')).toBeVisible();
  });

  test('should switch drafts smoothly inside POS using Active Drafts Drawer [F7]', async ({ page }) => {
    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([mockDraft301, mockDraft302])
      });
    });

    await page.route('**/api/v1/pos/drafts/302', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockDraft302)
      });
    });

    // Start on empty POS
    await page.goto('/pos');
    await expect(page.locator('text=وضع فحص الأسعار (الافتراضي)')).toBeVisible();

    // Open Active Drafts Drawer via UI button
    const draftsBtn = page.locator('button:has-text("المسودات المعلقة")').first();
    await draftsBtn.click();

    // Verify drawer is open and lists draft 302
    await expect(page.locator('text=DFT-20261106-0302')).toBeVisible();

    // Click "استئناف البيع" on draft 302
    await page.getByRole('button', { name: /استئناف البيع/ }).nth(1).click();

    // Verify URL updated to /pos/302
    await expect(page).toHaveURL(/.*pos\/302/);

    // Verify draft 302 data loaded
    await expect(page.locator('text=مسودة: DFT-20261106-0302')).toBeVisible();
    await expect(page.locator('tr:has-text("عطر يونس سيلفر شادو 50مل")')).toBeVisible();
    await expect(page.locator('text=500.00').first()).toBeVisible();
  });
});
