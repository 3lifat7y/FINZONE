import { test, expect } from '@playwright/test';

test.describe.serial('Younes POS – UI Cleanup, Icon Removal & Arabic Typography Refinement', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to Login and sign in
    await page.goto('/login');
    await page.waitForLoadState('domcontentloaded');

    const pinInput = page.locator('#pinInput');
    if (await pinInput.isVisible()) {
      await pinInput.fill('123456');
      await page.locator('button[type="submit"]').click();
      await expect(page).toHaveURL(/.*dashboard/);
    }
  });

  test('1. Standardized Arabic typography: IBM Plex Sans Arabic is active globally', async ({ page }) => {
    // Check computed font-family on body and headings
    const bodyFont = await page.evaluate(() => window.getComputedStyle(document.body).fontFamily);
    expect(bodyFont.toLowerCase()).toContain('ibm plex sans arabic');

    const headingFont = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      return h1 ? window.getComputedStyle(h1).fontFamily : '';
    });
    expect(headingFont.toLowerCase()).toContain('ibm plex sans arabic');
  });

  test('2. Dashboard UI cleanup: No star icon beside title, no energy symbol on quick sale button', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForLoadState('domcontentloaded');

    // Heading "لوحة العمليات اليومية"
    const heading = page.locator('h1', { hasText: 'لوحة العمليات اليومية' });
    await expect(heading).toBeVisible();

    // Verify there is no star or sparkle (✨ / ⭐) beside or inside the title container
    const headerContainer = heading.locator('..');
    const headerText = await headerContainer.innerText();
    expect(headerText).not.toContain('✨');
    expect(headerText).not.toContain('⭐');

    // Quick Sale button must not contain ⚡ energy icon or visible shortcut
    const quickSaleBtn = page.locator('button', { hasText: 'عملية بيع سريعة' });
    await expect(quickSaleBtn).toBeVisible();
    const btnText = await quickSaleBtn.innerText();
    expect(btnText).not.toContain('⚡');
  });

  test('3. POS Register UI cleanup: "الماسح متصل" indicator is completely removed, input space is clean', async ({ page }) => {
    await page.goto('/pos');
    await page.waitForLoadState('domcontentloaded');

    // Verify "الماسح متصل" badge does not exist
    const scannerBadge = page.locator('text=المسح متصل');
    await expect(scannerBadge).toHaveCount(0);

    const altScannerBadge = page.locator('text=الماسح متصل');
    await expect(altScannerBadge).toHaveCount(0);

    // Verify header does not contain energy icon ⚡
    const posHeader = page.getByText('نقطة البيع', { exact: true });
    await expect(posHeader).toBeVisible();
    const posHeaderParent = posHeader.locator('..');
    const headerText = await posHeaderParent.innerText();
    expect(headerText).not.toContain('⚡');

    // Verify product search input is clean and ready
    const searchInput = page.locator('input[placeholder*="امسح باركود العطر"]');
    await expect(searchInput).toBeVisible();
  });

  test('4. System Settings UI cleanup: No crown emoji on operator session card', async ({ page }) => {
    await page.goto('/settings');
    await page.waitForLoadState('domcontentloaded');

    // Check operator card
    const operatorCard = page.locator('text=جلسة العمل الحالية:').locator('..');
    const cardText = await operatorCard.innerText();
    expect(cardText).not.toContain('👑');

    // Configurable auto-lock card is clean
    const autoLockCard = page.locator('.auto-lock-card');
    await expect(autoLockCard).toBeVisible();
    const saveBtn = autoLockCard.locator('.btn-save-duration');
    const saveText = await saveBtn.innerText();
    expect(saveText).not.toContain('💾');
  });

  test('5. Theme compatibility: Typography and clean UI render cleanly in Light & Dark modes', async ({ page }) => {
    await page.goto('/dashboard');
    await page.waitForLoadState('domcontentloaded');

    // Switch to Light Mode
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    });

    const bodyLightFont = await page.evaluate(() => window.getComputedStyle(document.body).fontFamily);
    expect(bodyLightFont.toLowerCase()).toContain('ibm plex sans arabic');

    // Switch to Dark Mode
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
    });

    const bodyDarkFont = await page.evaluate(() => window.getComputedStyle(document.body).fontFamily);
    expect(bodyDarkFont.toLowerCase()).toContain('ibm plex sans arabic');
  });
});
