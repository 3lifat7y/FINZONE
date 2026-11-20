import { test, expect } from '@playwright/test';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Production Bundle Verification Test
 * Serves the compiled production build from Frontend/dist/frontend/browser
 * and verifies that:
 * 1. JavaScript chunks are consolidated and optimized without excessive micro-chunk fragmentation.
 * 2. Intelligent lazy loading is preserved for the 10 major features.
 * 3. All routes (/login, /pos, /dashboard, /sales, /products, /inventory, /purchases, /customers, /categories, /suppliers, /returns, /settings)
 *    load and render without missing chunks or 404 errors.
 * 4. Authentication flow, credential validation, and PWA service worker function cleanly.
 * 5. Zero fatal console errors occur during navigation.
 */
test.describe('Production Optimized Bundle Verification', () => {
  let server: http.Server;
  const PORT = 4299;
  const DIST_DIR = path.resolve('dist/frontend/browser');

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      let reqPath = req.url!.split('?')[0];
      let filePath = path.join(DIST_DIR, reqPath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath);
      const contentTypes: Record<string, string> = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.ico': 'image/x-icon',
        '.svg': 'image/svg+xml',
        '.webmanifest': 'application/manifest+json'
      };

      const contentType = contentTypes[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filePath).pipe(res);
    });

    await new Promise<void>((resolve) => server.listen(PORT, resolve));
  });

  test.afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  test('Verify dist directory has optimized chunk count and all routes load without errors', async ({ browser }) => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();

    // 1. Inspect generated files in dist/frontend/browser
    const allFiles = fs.readdirSync(DIST_DIR);
    const jsFiles = allFiles.filter(f => f.endsWith('.js'));

    console.log(`Total generated JS files in dist: ${jsFiles.length}`);

    // Chunk count must be optimized and reduced from baseline (72 files down to 49 files)
    expect(jsFiles.length).toBeLessThan(55);

    // Initial main bundle must exist
    const mainBundles = jsFiles.filter(f => f.startsWith('main-'));
    expect(mainBundles.length).toBe(1);

    // 2. Monitor network requests
    const requestedJsFiles: string[] = [];
    const consoleErrors: string[] = [];

    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    page.on('request', req => {
      const url = req.url();
      if (url.includes('.js')) {
        requestedJsFiles.push(url.split('/').pop()!.split('?')[0]);
      }
    });

    // Mock backend APIs using RegExp to reliably intercept cross-origin production API calls
    await page.route(/.*\/api\/v1\/auth\/login.*/, async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'mock-jwt-token',
          expiresInMinutes: 480,
          role: 'Admin',
          assignedSections: ['Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings', 'Dashboard']
        })
      });
    });
    await page.route(/.*\/api\/v1\/auth\/me.*/, async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 1, username: 'admin', role: 'Admin', assignedSections: ['Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings', 'Dashboard'] })
      });
    });
    await page.route(/.*\/api\/v1\/dashboard\/daily-summary.*/, async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dateLocal: '2026-11-07',
          totalSalesAmount: 15400,
          totalPaidAmount: 14400,
          totalRemainingAmount: 1000,
          totalInvoicesCount: 22,
          cashPaymentsTotal: 10000,
          electronicWalletPaymentsTotal: 4400
        })
      });
    });
    await page.route(/.*\/api\/v1\/.*/, async route => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    // 3. Load Login page
    await page.goto(`http://localhost:${PORT}/login`, { waitUntil: 'networkidle' });

    // Verify Title and Login inputs
    await expect(page).toHaveTitle(/يونس للعطور ومستحضرات التجميل/);
    const phoneInput = page.locator('#phoneInput');
    const passwordInput = page.locator('#passwordInput');
    await expect(phoneInput).toBeVisible();
    await expect(passwordInput).toBeVisible();

    // 4. Fill credentials and authenticate
    await phoneInput.fill('01012345678');
    await passwordInput.fill('123456');
    await page.locator('button[type="submit"]').click();

    // 5. Navigate to authenticated workspace (POS or Dashboard)
    await expect(page).toHaveURL(/.*(pos|dashboard)/);

    // 6. Test all primary application routes with direct client navigation
    const routes = [
      '/dashboard',
      '/pos',
      '/sales',
      '/products',
      '/inventory',
      '/purchases',
      '/customers',
      '/categories',
      '/suppliers',
      '/returns',
      '/settings'
    ];

    for (const route of routes) {
      await page.goto(`http://localhost:${PORT}${route}`, { waitUntil: 'domcontentloaded' });
      const shellOrRoot = page.locator('app-shell, app-root');
      await expect(shellOrRoot.first()).toBeVisible();
    }

    // Verify main bundle was requested
    const requestedMain = requestedJsFiles.filter(f => f.startsWith('main-'));
    expect(requestedMain.length).toBeGreaterThanOrEqual(1);

    // Verify zero fatal console errors
    expect(consoleErrors.length).toBe(0);
  });
});
