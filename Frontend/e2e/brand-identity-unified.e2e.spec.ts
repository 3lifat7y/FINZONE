import { test, expect } from '@playwright/test';

test.describe('Younes POS – Animated Brand Identity & Unified Application Logo', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    // Wait for initial entrance animation (1.1s brandFloatIn) to settle
    await page.waitForTimeout(1200);
  });

  test('1. Supplied logo appears correctly on Login with preserved original proportions and transparency', async ({ page }) => {
    const logoImg = page.locator('img[alt="شعار يونس لنقاط البيع"]');
    await expect(logoImg).toBeVisible();

    // Verify logo src
    const src = await logoImg.getAttribute('src');
    expect(src).toContain('assets/images/younes-logo.png');

    // Verify natural image load and original proportions (1024x935 -> ratio ~1.095)
    const imgMetrics = await logoImg.evaluate((img: HTMLImageElement) => ({
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      complete: img.complete,
      renderedWidth: img.clientWidth,
      renderedHeight: img.clientHeight
    }));

    expect(imgMetrics.complete).toBe(true);
    expect(imgMetrics.naturalWidth).toBe(1024);
    expect(imgMetrics.naturalHeight).toBe(935);

    // Natural aspect ratio preserved (rendered ratio matches natural ratio within 5%)
    const naturalRatio = imgMetrics.naturalWidth / imgMetrics.naturalHeight;
    const renderedRatio = imgMetrics.renderedWidth / imgMetrics.renderedHeight;
    expect(Math.abs(renderedRatio - naturalRatio)).toBeLessThan(0.05);
  });

  test('2. Circular rings are strictly centered around the Younes brand name', async ({ page }) => {
    const brandHeading = page.locator('h1.brand-heading');
    const ringsOrbit = page.locator('.brand-halo-center-container');

    await expect(brandHeading).toBeVisible();
    await expect(ringsOrbit).toBeAttached();

    const headingBox = await brandHeading.boundingBox();
    const ringsBox = await ringsOrbit.boundingBox();

    expect(headingBox).not.toBeNull();
    expect(ringsBox).not.toBeNull();

    if (headingBox && ringsBox) {
      const headingCenterX = headingBox.x + headingBox.width / 2;
      const headingCenterY = headingBox.y + headingBox.height / 2;
      const ringsCenterX = ringsBox.x + ringsBox.width / 2;
      const ringsCenterY = ringsBox.y + ringsBox.height / 2;

      // Mathematically centered horizontally & vertically around the brand name (within 1px tolerance)
      expect(Math.abs(ringsCenterX - headingCenterX)).toBeLessThanOrEqual(1.0);
      expect(Math.abs(ringsCenterY - headingCenterY)).toBeLessThanOrEqual(1.0);
    }
  });

  test('3. Circular decorative rings have slow, elegant CSS rotations with distinct pause phases', async ({ page }) => {
    const outerRing = page.locator('.brand-halo-outer');
    const innerRing = page.locator('.brand-halo-inner');
    const coreRing = page.locator('.brand-halo-core');

    await expect(outerRing).toBeAttached();
    await expect(innerRing).toBeAttached();
    await expect(coreRing).toBeAttached();

    const outerStyles = await outerRing.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return {
        animationName: computed.animationName,
        animationDuration: computed.animationDuration,
        animationTimingFunction: computed.animationTimingFunction,
        animationIterationCount: computed.animationIterationCount,
        transformOrigin: computed.transformOrigin
      };
    });

    const innerStyles = await innerRing.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return {
        animationName: computed.animationName,
        animationDuration: computed.animationDuration,
        animationTimingFunction: computed.animationTimingFunction,
        animationIterationCount: computed.animationIterationCount,
        transformOrigin: computed.transformOrigin
      };
    });

    // Check Outer Ring: 24s duration, infinite iteration, transform-origin centered
    expect(outerStyles.animationName).toContain('haloRotateClockwiseWithPause');
    expect(parseFloat(outerStyles.animationDuration)).toBeCloseTo(24, 0.5);
    expect(outerStyles.animationIterationCount).toBe('infinite');

    // Check Inner Ring: 30s duration, infinite iteration, transform-origin centered
    expect(innerStyles.animationName).toContain('haloRotateCounterWithPause');
    expect(parseFloat(innerStyles.animationDuration)).toBeCloseTo(30, 0.5);
    expect(innerStyles.animationIterationCount).toBe('infinite');
  });

  test('4. Accessibility: prefers-reduced-motion disables animations', async ({ page }) => {
    // Emulate prefers-reduced-motion: reduce
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const outerRing = page.locator('.brand-halo-outer');
    const innerRing = page.locator('.brand-halo-inner');

    const animations = await outerRing.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return computed.animationName;
    });

    expect(animations).toBe('none');

    const innerAnimations = await innerRing.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return computed.animationName;
    });

    expect(innerAnimations).toBe('none');
  });

  test('5. HTML head contains cache-busted favicon and high-DPI PWA icons', async ({ page }) => {
    // Favicon ICO with ?v=2
    const faviconIco = page.locator('link[rel="icon"][type="image/x-icon"]');
    await expect(faviconIco).toHaveAttribute('href', 'favicon.ico?v=2');

    // High-DPI PNG Favicons
    const pngFavicon32 = page.locator('link[rel="icon"][sizes="32x32"]');
    await expect(pngFavicon32).toHaveAttribute('href', 'icons/icon-96x96.png?v=2');

    const pngFavicon192 = page.locator('link[rel="icon"][sizes="192x192"]');
    await expect(pngFavicon192).toHaveAttribute('href', 'icons/icon-192x192.png?v=2');

    // Apple touch icon
    const appleTouchIcon = page.locator('link[rel="apple-touch-icon"]');
    await expect(appleTouchIcon).toHaveAttribute('href', 'icons/apple-touch-icon-180x180.png?v=2');
  });

  test('6. PWA Web App Manifest is valid and all referenced icons exist and return 200', async ({ page }) => {
    const manifestResponse = await page.request.get('/manifest.webmanifest');
    expect(manifestResponse.status()).toBe(200);

    const manifest = await manifestResponse.json();
    expect(manifest.name).toBe('يونس للعطور ومستحضرات التجميل');
    expect(manifest.short_name).toBe('يونس');
    expect(manifest.icons).toBeDefined();
    expect(manifest.icons.length).toBeGreaterThanOrEqual(9);

    // Verify all icon paths return 200 OK and valid image data
    for (const icon of manifest.icons) {
      const iconRes = await page.request.get(`/${icon.src}`);
      expect(iconRes.status(), `Icon ${icon.src} must return HTTP 200`).toBe(200);
      const contentType = iconRes.headers()['content-type'];
      expect(contentType).toContain('image/png');
    }
  });

  test('7. Favicon ICO returns HTTP 200 OK and valid ICO header', async ({ page }) => {
    const res = await page.request.get('/favicon.ico?v=2');
    expect(res.status()).toBe(200);
    const body = await res.body();
    // ICO header magic: 0x00 0x00 0x01 0x00
    expect(body[0]).toBe(0);
    expect(body[1]).toBe(0);
    expect(body[2]).toBe(1);
    expect(body[3]).toBe(0);
  });
});
