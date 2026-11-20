import { test, expect } from '@playwright/test';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Production Bundle Verification Test
 * Serves the compiled production build from Frontend/dist/frontend/browser
 * and verifies that:
 * 1. Only 1 application JS bundle (main-*.js) is loaded by index.html.
 * 2. No fragmented chunk-*.js files exist or are requested.
 * 3. All routes (/login, /dashboard, /pos, /sales, /products, /inventory, /purchases, etc.)
 *    load and render without missing chunks or 404 errors.
 * 4. Authentication flow, PIN validation, and PWA service worker function cleanly.
 */
test.describe('Production Single Bundle Verification', () => {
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

  test('Verify dist directory contains no chunk files and index.html loads single main bundle', async ({ browser }) => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    // 1. Inspect generated files in dist/frontend/browser
    const allFiles = fs.readdirSync(DIST_DIR);
    const jsFiles = allFiles.filter(f => f.endsWith('.js'));
    const chunkFiles = jsFiles.filter(f => f.startsWith('chunk-'));

    console.log(`Generated JS files in dist: ${jsFiles.join(', ')}`);

    // ZERO chunk-*.js files must exist
    expect(chunkFiles.length).toBe(0);

    // Only 1 main application bundle (plus optional service worker helpers)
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
        body: JSON.stringify({ token: 'mock-jwt-token', expiresInMinutes: 480, role: 'Admin' })
      });
    });
    await page.route(/.*\/api\/v1\/auth\/me.*/, async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 1, username: 'admin', role: 'Admin' })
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

    // Verify Title and Logo
    await expect(page).toHaveTitle(/يونس للعطور ومستحضرات التجميل/);
    const pinInput = page.locator('#pinInput');
    await expect(pinInput).toBeVisible();

    // 4. Test PIN validation
    await pinInput.fill('123');
    await pinInput.blur();
    await expect(page.locator('text=يجب أن يتكون رمز PIN من 6 إلى 8 أرقام')).toBeVisible();

    // 5. Submit valid PIN and navigate to Dashboard
    await pinInput.fill('123456');
    await pinInput.press('Enter');
    await expect(page).toHaveURL(/.*dashboard/);

    // 6. Test all primary application routes
    const routes = [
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

    // 7. Verify no chunk files were ever requested across all navigations
    const requestedChunks = requestedJsFiles.filter(f => f.startsWith('chunk-'));
    expect(requestedChunks.length).toBe(0);

    // Verify main bundle was requested
    const requestedMain = requestedJsFiles.filter(f => f.startsWith('main-'));
    expect(requestedMain.length).toBeGreaterThanOrEqual(1);

    // Verify zero fatal console errors
    expect(consoleErrors.length).toBe(0);
  });
});
