import { test, expect } from '@playwright/test';
import { execSync } from 'child_process';

test.describe.configure({ mode: 'serial' });

test.describe('MONO POS — Unrestricted Numeric PIN Policy & Validation Verification', () => {
  const backendBaseUrl = 'http://localhost:5072';
  const frontendBaseUrl = 'http://localhost:4200';
  const cashierPhone = '01090000003';
  const cashierPassword = 'Password123!';
  const initialPin = '0825';

  function resetDbCashierPin() {
    try {
      execSync('sqlcmd -S localhost -d FINZONEDb -E -C -Q "UPDATE TenantMemberships SET PinHash = \'ndNXpHn6ZAfe0k7M2BuUrALQzYMj4S5LBgQwlEcnL1I=\', PinSalt = \'pr7ZPxjqr0zlzz2ydtCi1Q==\', PepperVersion = \'v1\', Iterations = 220000, FailedPinAttempts = 0, LockoutEndUtc = NULL WHERE UserId = (SELECT Id FROM AppUsers WHERE PhoneNumber = \'01090000003\')"');
    } catch (e) {
      console.warn('Could not reset DB cashier PIN:', e);
    }
  }

  test.beforeAll(async () => {
    resetDbCashierPin();
  });

  test.afterAll(async () => {
    resetDbCashierPin();
  });

  // Helper to ensure user is logged in and retrieve active JWT token
  async function loginAsCashier(page: any): Promise<{ accessToken: string }> {
    await page.goto(`${frontendBaseUrl}/login`);
    await page.waitForLoadState('networkidle');

    // Clear residual session or lock state in browser storage
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    await page.goto(`${frontendBaseUrl}/login`);
    await page.waitForLoadState('networkidle');

    await page.locator('#phoneInput').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('#phoneInput').fill(cashierPhone);
    await page.locator('input[type="password"]').fill(cashierPassword);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15000 });
    await page.waitForTimeout(600);

    const token = await page.evaluate(() => {
      return sessionStorage.getItem('finzone_pos_jwt_token') ||
             localStorage.getItem('finzone_pos_jwt_token') ||
             '';
    });

    return { accessToken: token };
  }

  test('1. Full Accepted PIN Matrix (0000, 1111, 1234, 4321, 1212, 2580, 987654, 000123): Change, Lock & Unlock Lifecycle', async ({ page }) => {
    test.setTimeout(180000);

    const acceptedPins = [
      '0000',   // Repeated zeros (4 digits)
      '1111',   // Repeated ones (4 digits)
      '1234',   // Sequential ascending (4 digits)
      '4321',   // Sequential descending (4 digits)
      '1212',   // Repeating pattern (4 digits)
      '2580',   // Keyboard column pattern (4 digits)
      '987654', // Sequential descending (6 digits)
      '000123'  // Leading zeros + sequence (6 digits)
    ];

    let currentPin = initialPin;

    for (const targetPin of acceptedPins) {
      console.log(`[TEST MATRIX] Changing PIN to: "${targetPin}" (previous: "${currentPin}")`);

      // 1. Ensure authenticated
      const auth = await loginAsCashier(page);
      expect(auth.accessToken).toBeTruthy();

      // 2. Change PIN via API
      const changeResponse = await page.request.post(`${backendBaseUrl}/api/v1/auth/change-pin`, {
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'Content-Type': 'application/json'
        },
        data: {
          currentPin: currentPin,
          newPin: targetPin,
          confirmNewPin: targetPin
        }
      });

      const responseBody = await changeResponse.text();
      if (changeResponse.status() !== 204) {
        console.error(`Change PIN to ${targetPin} failed with status ${changeResponse.status()}:`, responseBody);
      }
      expect(changeResponse.status()).toBe(204);
      console.log(`  -> Backend successfully enrolled/changed PIN to "${targetPin}" (HTTP 204)`);

      currentPin = targetPin;

      // 3. Authenticate to acquire session token with updated TokenVersion
      await loginAsCashier(page);

      // 4. Lock terminal via header dropdown
      const trigger = page.locator('[data-testid="admin-dropdown-trigger"]');
      await expect(trigger).toBeVisible();
      await trigger.click();
      await page.waitForTimeout(200);

      const lockItem = page.locator('[data-testid="lock-terminal-item"]');
      await expect(lockItem).toBeVisible();
      await lockItem.click();

      await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });
      const keypad = page.locator('[data-testid="terminal-pin-keypad"]');
      await expect(keypad).toBeVisible();

      // 5. Unlock with the selected PIN
      for (const d of targetPin) {
        await keypad.locator('button', { hasText: d }).click();
        await page.waitForTimeout(60);
      }

      // If unlock submit button is enabled (e.g. for 4 or 5 digit PIN), click it
      const submitBtn = page.locator('[data-testid="pin-unlock-submit-btn"]');
      if (await submitBtn.isVisible() && await submitBtn.isEnabled()) {
        await submitBtn.click().catch(() => {});
      }

      // 6. Verify restored to destination
      await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 12000 });
      expect(page.url()).not.toContain('/login');
      console.log(`  -> Terminal successfully unlocked using "${targetPin}"! Restored to ${page.url()}`);
    }

    // Restore PIN back to "0825"
    const restoreAuth = await loginAsCashier(page);
    const restoreRes = await page.request.post(`${backendBaseUrl}/api/v1/auth/change-pin`, {
      headers: {
        Authorization: `Bearer ${restoreAuth.accessToken}`,
        'Content-Type': 'application/json'
      },
      data: {
        currentPin: currentPin,
        newPin: initialPin,
        confirmNewPin: initialPin
      }
    });
    expect(restoreRes.status()).toBe(204);
    console.log(`[TEST MATRIX] Restored cashier PIN back to "${initialPin}".`);
  });

  test('2. Full Rejected PIN Matrix (123, 1234567, 12ab, Empty): Length & Numeric Enforcement', async ({ page }) => {
    const auth = await loginAsCashier(page);
    expect(auth.accessToken).toBeTruthy();

    const rejectedPins = [
      { pin: '123', reason: 'Fewer than 4 digits (3 digits)' },
      { pin: '1234567', reason: 'More than 6 digits (7 digits)' },
      { pin: '12ab', reason: 'Non-numeric letters' },
      { pin: '', reason: 'Empty PIN' }
    ];

    for (const item of rejectedPins) {
      console.log(`[REJECTION TEST] Testing rejected PIN: "${item.pin}" (${item.reason})`);

      const response = await page.request.post(`${backendBaseUrl}/api/v1/auth/change-pin`, {
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'Content-Type': 'application/json'
        },
        data: {
          currentPin: initialPin,
          newPin: item.pin,
          confirmNewPin: item.pin
        }
      });

      expect(response.status()).toBe(400);
      const body = await response.json().catch(() => ({}));
      console.log(`  -> Correctly rejected with HTTP 400: ${JSON.stringify(body.detail || body.title || body.errors)}`);
    }
  });

  test('3. Failed Attempts Counter & 5-Attempt Lockout Defense', async ({ page }) => {
    test.setTimeout(60000);
    await loginAsCashier(page);

    // Lock terminal
    const trigger = page.locator('[data-testid="admin-dropdown-trigger"]');
    await expect(trigger).toBeVisible();
    await trigger.click();
    await page.waitForTimeout(200);

    const lockItem = page.locator('[data-testid="lock-terminal-item"]');
    await expect(lockItem).toBeVisible();
    await lockItem.click();
    await page.waitForURL(/.*login\?locked=manual/, { timeout: 8000 });

    const keypad = page.locator('[data-testid="terminal-pin-keypad"]');

    // 4 failed attempts
    for (let attempt = 1; attempt <= 4; attempt++) {
      console.log(`[LOCKOUT] Submitting invalid attempt #${attempt}...`);
      await keypad.locator('button[title="مسح"]').click();

      for (const d of '9999') {
        await keypad.locator('button', { hasText: d }).click();
        await page.waitForTimeout(50);
      }

      const submitBtn = page.locator('[data-testid="pin-unlock-submit-btn"]');
      if (await submitBtn.isVisible() && await submitBtn.isEnabled()) {
        await submitBtn.click().catch(() => {});
      }

      await page.waitForTimeout(900);
      const errorMsg = page.locator('text=/رمز PIN غير صحيح|Incorrect PIN/i');
      await expect(errorMsg.first()).toBeVisible();
    }

    // 5th attempt locks out
    console.log(`[LOCKOUT] Submitting 5th invalid attempt (locking account for 15 minutes)...`);
    await keypad.locator('button[title="مسح"]').click();

    for (const d of '9999') {
      await keypad.locator('button', { hasText: d }).click();
      await page.waitForTimeout(50);
    }

    const submitBtn = page.locator('[data-testid="pin-unlock-submit-btn"]');
    if (await submitBtn.isVisible() && await submitBtn.isEnabled()) {
      await submitBtn.click().catch(() => {});
    }

    await page.waitForTimeout(1000);

    // Verify lockout alert message appears
    const lockoutAlert = page.locator('text=/قفل|مغلق|15 دقيقة|locked out|too many failed/i');
    await expect(lockoutAlert.first()).toBeVisible();
    console.log('  -> Lockout threshold of 5 attempts verified! Account is locked out.');
  });
});
