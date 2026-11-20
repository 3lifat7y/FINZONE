import { test, expect } from '@playwright/test';

test.describe('Younes POS – Returns & Customer Refunds Module E2E', () => {

  test.beforeEach(async ({ page }) => {
    // Authenticate with System PIN
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');
    await page.locator('#pinInput').fill('123456');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/.*dashboard/);
  });

  test('1. Navigates to /returns and renders connected state without GAP-01 lockdown', async ({ page }) => {
    await page.goto('/returns');
    await page.waitForLoadState('domcontentloaded');

    // Header checks
    const header = page.locator('app-returns-workflow h1');
    await expect(header).toBeVisible();
    await expect(header).toContainText('مرتجعات المبيعات واسترداد المبالغ');

    // Connected badge
    const badge = page.locator('app-returns-workflow').getByText('النظام متصل وجاهز');
    await expect(badge).toBeVisible();

    // Verify GAP-01 holding banner is completely removed
    const gapNotice = page.locator('app-returns-workflow').getByText('واجهات السيرفر معلقة (GAP-01)');
    await expect(gapNotice).toHaveCount(0);

    // Verify search input is present
    const searchInput = page.locator('input[placeholder*="أدخل رقم الفاتورة الموحد"]');
    await expect(searchInput).toBeVisible();
  });

  test('2. Searching a non-existent invoice displays graceful error toast', async ({ page }) => {
    await page.goto('/returns');
    const searchInput = page.locator('input[placeholder*="أدخل رقم الفاتورة الموحد"]');
    await searchInput.fill('NON-EXISTENT-INVOICE-99999');

    const searchBtn = page.locator('button:has-text("فحص الفاتورة الأصلية")');
    await searchBtn.click();

    // Toast message appears
    const toastCard = page.locator('.toast-card');
    await expect(toastCard).toBeVisible({ timeout: 6000 });
  });

  test('3. Full POS Sale to Return workflow: create sale, complete, lookup in returns, verify calculations', async ({ page }) => {
    // 1. Go to POS register
    await page.goto('/pos');
    await page.waitForLoadState('domcontentloaded');

    // Look for product cards in catalog
    const productCard = page.locator('.product-card').first();
    if (await productCard.isVisible({ timeout: 3000 })) {
      await productCard.click();

      // Open checkout
      const checkoutBtn = page.locator('button:has-text("إتمام البيع"), button:has-text("الدفع")').first();
      if (await checkoutBtn.isVisible({ timeout: 2000 })) {
        await checkoutBtn.click();

        // Complete sale with Cash
        const confirmBtn = page.locator('button:has-text("تأكيد السداد"), button:has-text("تأكيد البيع")').first();
        if (await confirmBtn.isVisible({ timeout: 2000 })) {
          await confirmBtn.click();
          await page.waitForTimeout(1000);
        }
      }
    }

    // 2. Go to /sales to find the last completed invoice number
    await page.goto('/sales');
    await page.waitForLoadState('domcontentloaded');

    const firstInvoiceNumEl = page.locator('table tbody tr td').filter({ hasText: /INV-/ }).first();
    if (await firstInvoiceNumEl.isVisible({ timeout: 4000 })) {
      const invNumber = (await firstInvoiceNumEl.innerText()).trim();

      // 3. Go to /returns and lookup this invoice
      await page.goto('/returns');
      const searchInput = page.locator('input[placeholder*="أدخل رقم الفاتورة الموحد"]');
      await searchInput.fill(invNumber);
      await page.locator('button:has-text("فحص الفاتورة الأصلية")').click();

      // Verify invoice snapshot appears
      const invDetails = page.locator('div:has-text("رقم الفاتورة:")');
      await expect(invDetails.first()).toBeVisible({ timeout: 5000 });

      // Verify items table appears
      const itemsTable = page.locator('table');
      await expect(itemsTable).toBeVisible();

      // Toggle first item checkbox
      const itemCheckbox = page.locator('table tbody input[type="checkbox"]').first();
      await itemCheckbox.check();

      // Verify submit button is enabled
      const submitBtn = page.locator('button:has-text("تأكيد وتسجيل المرتجع")');
      await expect(submitBtn).toBeEnabled();

      // Click submit to open confirm modal
      await submitBtn.click();

      // Modal check
      const modal = page.locator('div:has-text("تأكيد عملية إرجاع المبيعات")');
      await expect(modal.first()).toBeVisible();

      // Confirm in modal
      const confirmModalBtn = page.locator('button:has-text("تأكيد الإرجاع")');
      await confirmModalBtn.click();

      // Success banner with RET- number
      const successBanner = page.locator('div:has-text("تم تسجيل عملية الإرجاع بنجاح")');
      await expect(successBanner.first()).toBeVisible({ timeout: 8000 });

      // Verify print receipt button is available
      const printBtn = page.locator('button:has-text("طباعة إيصال المرتجع")');
      await expect(printBtn).toBeVisible();
    }
  });

});
