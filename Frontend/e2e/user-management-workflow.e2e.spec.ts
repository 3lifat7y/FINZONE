import { test, expect } from '@playwright/test';

test.describe('User Management End-to-End Workflows & Routing Isolation', () => {
  let currentAdminUser = {
    token: 'jwt-admin-token-mock',
    id: 1,
    userId: 1,
    fullName: 'المدير العام',
    phoneNumber: '01004799796',
    role: 'Admin',
    assignedSections: ['Dashboard', 'Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings'],
    expiresAtUtc: '2026-11-20T10:00:00Z'
  };

  const mockSections = [
    { key: 'Dashboard', title: 'لوحة التحكم', description: 'مؤشرات الأداء' },
    { key: 'Sales', title: 'المبيعات ونقاط البيع', description: 'الكاشير والفواتير' },
    { key: 'Products', title: 'دليل المنتجات والباركود', description: 'المنتجات والأسعار' },
    { key: 'Inventory', title: 'مراقبة المخزون والتنبيهات', description: 'المستودع' },
    { key: 'Purchases', title: 'المشتريات والتوريد', description: 'الموردين' },
    { key: 'Categories', title: 'التصنيفات والماركات', description: 'الأصناف' },
    { key: 'Customers', title: 'سجل العملاء والأرصدة', description: 'العملاء' },
    { key: 'Settings', title: 'إعدادات النظام', description: 'الإعدادات والأمان' }
  ];

  let currentUsersList = [
    {
      id: 1,
      fullName: 'المدير العام',
      phoneNumber: '01004799796',
      role: 'Admin',
      isActive: true,
      assignedSections: ['Dashboard', 'Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings'],
      createdAtUtc: '2026-11-01T10:00:00Z'
    },
    {
      id: 2,
      fullName: 'أحمد كاشير',
      phoneNumber: '01011223344',
      role: 'User',
      isActive: true,
      assignedSections: ['Sales', 'Products'],
      createdAtUtc: '2026-11-05T12:00:00Z'
    }
  ];

  test.beforeEach(async ({ page }) => {
    currentAdminUser = {
      token: 'jwt-admin-token-mock',
      id: 1,
      userId: 1,
      fullName: 'المدير العام',
      phoneNumber: '01004799796',
      role: 'Admin',
      assignedSections: ['Dashboard', 'Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings'],
      expiresAtUtc: '2026-11-20T10:00:00Z'
    };

    currentUsersList = [
      {
        id: 1,
        fullName: 'المدير العام',
        phoneNumber: '01004799796',
        role: 'Admin',
        isActive: true,
        assignedSections: ['Dashboard', 'Sales', 'Products', 'Inventory', 'Purchases', 'Categories', 'Customers', 'Settings'],
        createdAtUtc: '2026-11-01T10:00:00Z'
      },
      {
        id: 2,
        fullName: 'أحمد كاشير',
        phoneNumber: '01011223344',
        role: 'User',
        isActive: true,
        assignedSections: ['Sales', 'Products'],
        createdAtUtc: '2026-11-05T12:00:00Z'
      }
    ];

    // Mock user login and token storage (respecting custom non-admin sessions if set)
    await page.addInitScript((adminData) => {
      if (!sessionStorage.getItem('custom_test_session')) {
        sessionStorage.setItem('younes_pos_jwt_token', adminData.token);
        localStorage.setItem('younes_pos_jwt_token', adminData.token);
        sessionStorage.setItem('younes_pos_user_info', JSON.stringify(adminData));
        localStorage.setItem('younes_pos_user_info', JSON.stringify(adminData));
      }
    }, currentAdminUser);

    // Mock API calls
    await page.route('**/api/v1/auth/login', async (route) => {
      const body = route.request().postDataJSON();
      const phone = body?.phoneNumber;
      const pass = body?.password;
      const targetUser = currentUsersList.find(u => u.phoneNumber === phone);
      if (!targetUser || !targetUser.isActive) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'رقم الهاتف أو كلمة المرور غير صحيحة أو تم تعطيل الحساب.' })
        });
        return;
      }
      const loginRes = {
        token: `jwt-user-${targetUser.id}`,
        userId: targetUser.id,
        id: targetUser.id,
        fullName: targetUser.fullName,
        phoneNumber: targetUser.phoneNumber,
        role: targetUser.role,
        assignedSections: targetUser.assignedSections,
        expiresAtUtc: '2026-11-20T10:00:00Z',
        username: targetUser.fullName
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(loginRes)
      });
    });

    await page.route('**/api/v1/auth/me', async (route) => {
      const authHeader = route.request().headers()['authorization'] || '';
      const match = authHeader.match(/jwt-user-(\d+)/);
      const uid = match ? Number(match[1]) : currentAdminUser.id;
      const target = currentUsersList.find(u => u.id === uid) || currentAdminUser;
      if (!target.isActive) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'تم تعطيل هذا الحساب' })
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: target.id,
          userId: target.id,
          fullName: target.fullName,
          phoneNumber: target.phoneNumber,
          role: target.role,
          isActive: target.isActive,
          assignedSections: target.assignedSections,
          expiresAtUtc: '2026-11-20T10:00:00Z'
        })
      });
    });

    await page.route('**/api/v1/users/sections', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSections)
      });
    });

    await page.route('**/api/v1/users?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalCount: currentUsersList.length,
          items: currentUsersList,
          pageNumber: 1,
          pageSize: 50
        })
      });
    });

    await page.route('**/api/v1/users', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        const newUser = {
          id: currentUsersList.length + 1,
          fullName: body.fullName,
          phoneNumber: body.phoneNumber,
          role: body.role || 'User',
          isActive: true,
          assignedSections: body.assignedSections || ['Sales'],
          createdAtUtc: new Date().toISOString()
        };
        currentUsersList.push(newUser);
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(newUser)
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            totalCount: currentUsersList.length,
            items: currentUsersList,
            pageNumber: 1,
            pageSize: 50
          })
        });
      }
    });

    await page.route('**/api/v1/users/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();
      const idMatch = url.match(/\/users\/(\d+)/);
      const id = idMatch ? Number(idMatch[1]) : 0;
      const targetUser = currentUsersList.find(u => u.id === id);

      if (url.endsWith('/sections') && method === 'PUT') {
        const body = route.request().postDataJSON();
        if (targetUser) {
          targetUser.assignedSections = body.sections;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(targetUser)
        });
      } else if (url.endsWith('/status') && method === 'PUT') {
        const body = route.request().postDataJSON();
        if (targetUser) {
          targetUser.isActive = body.isActive;
        }
        await route.fulfill({ status: 204 });
      } else if (method === 'PUT') {
        const body = route.request().postDataJSON();
        if (targetUser) {
          targetUser.fullName = body.fullName;
          targetUser.phoneNumber = body.phoneNumber;
          if (body.assignedSections) targetUser.assignedSections = body.assignedSections;
          if (body.isActive !== undefined) targetUser.isActive = body.isActive;
        }
        if (id === currentAdminUser.userId && targetUser) {
          currentAdminUser.fullName = targetUser.fullName;
          currentAdminUser.phoneNumber = targetUser.phoneNumber;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(targetUser)
        });
      } else if (method === 'DELETE') {
        const idx = currentUsersList.findIndex(u => u.id === id);
        if (idx !== -1) {
          currentUsersList.splice(idx, 1);
        }
        await route.fulfill({ status: 204 });
      } else if (method === 'GET') {
        if (targetUser) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(targetUser)
          });
        } else {
          await route.fulfill({ status: 404 });
        }
      }
    });

    // Default mock responses for standard operational routes
    await page.route('**/api/v1/pos/invoices/today', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });
    await page.route('**/api/v1/pos/drafts', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });
    await page.route('**/api/v1/products?**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], totalCount: 0 }) });
    });
    await page.route('**/api/v1/sales?**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], totalCount: 0 }) });
    });
    await page.route('**/api/v1/inventory?**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], totalCount: 0 }) });
    });
    await page.route('**/api/v1/dashboard/daily-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dateLocal: '2026-11-12',
          totalSalesAmount: 0,
          totalPaidAmount: 0,
          totalRemainingAmount: 0,
          totalInvoicesCount: 0,
          cashPaymentsTotal: 0,
          electronicWalletPaymentsTotal: 0
        })
      });
    });
  });

  test('Sidebar Isolation: navigating to /settings/users must NOT highlight /settings simultaneously', async ({ page }) => {
    await page.goto('/settings/users');
    await page.waitForLoadState('networkidle');

    // Sidebar Users link must be active
    const usersLink = page.locator('aside a[href="/settings/users"]');
    await expect(usersLink).toBeVisible();
    await expect(usersLink).toHaveClass(/active-nav-item/);

    // Sidebar System Settings link must NOT have active-nav-item
    const settingsLink = page.locator('aside a[href="/settings"]');
    await expect(settingsLink).toBeVisible();
    await expect(settingsLink).not.toHaveClass(/active-nav-item/);
  });

  test('Sidebar Active Selection: verifies correct active styling across all nested routes', async ({ page }) => {
    // 1. /sales/credit activates /sales/credit and NOT /sales
    await page.goto('/sales/credit');
    await page.waitForLoadState('networkidle');
    const creditLink = page.locator('aside a[href="/sales/credit"]');
    const salesLink = page.locator('aside a[href="/sales"]');
    await expect(creditLink).toHaveClass(/active-nav-item/);
    await expect(salesLink).not.toHaveClass(/active-nav-item/);

    // 2. /sales activates /sales and NOT /sales/credit
    await page.goto('/sales');
    await page.waitForLoadState('networkidle');
    await expect(salesLink).toHaveClass(/active-nav-item/);
    await expect(creditLink).not.toHaveClass(/active-nav-item/);

    // 3. /settings/users/create activates /settings/users and NOT /settings
    await page.goto('/settings/users/create');
    await page.waitForLoadState('networkidle');
    const usersLink = page.locator('aside a[href="/settings/users"]');
    const settingsLink = page.locator('aside a[href="/settings"]');
    await expect(usersLink).toHaveClass(/active-nav-item/);
    await expect(settingsLink).not.toHaveClass(/active-nav-item/);

    // 4. /settings/users/:id/edit activates /settings/users
    await page.goto('/settings/users/2/edit');
    await page.waitForLoadState('networkidle');
    await expect(usersLink).toHaveClass(/active-nav-item/);
    await expect(settingsLink).not.toHaveClass(/active-nav-item/);

    // 5. /settings/users/:id/permissions activates /settings/users
    await page.goto('/settings/users/2/permissions');
    await page.waitForLoadState('networkidle');
    await expect(usersLink).toHaveClass(/active-nav-item/);
    await expect(settingsLink).not.toHaveClass(/active-nav-item/);

    // 6. Direct browser refresh preserves active state
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(usersLink).toHaveClass(/active-nav-item/);
    await expect(settingsLink).not.toHaveClass(/active-nav-item/);
  });

  test('Workflow A: End-to-End Create User, Save, and Reopen to Verify Permissions', async ({ page }) => {
    await page.goto('/settings/users');
    await page.waitForLoadState('networkidle');

    // Click Add New User button
    await page.click('text=إضافة مستخدم جديد');
    await expect(page).toHaveURL(/.*settings\/users\/create/);

    // Verify it is a dedicated page (not a modal)
    await expect(page.locator('main h1')).toContainText('إضافة مستخدم جديد للنظام');
    await expect(page.locator('nav[aria-label="مسار التنقل"]')).toBeVisible();

    // Fill new user details
    await page.fill('input[formControlName="fullName"]', 'منى مسؤولة المخزن');
    await page.fill('input[formControlName="phoneNumber"]', '01033445566');
    await page.fill('input[formControlName="password"]', 'Password@1234');

    // Select Products and Inventory sections
    await page.click('text=دليل المنتجات والباركود');
    await page.click('text=مراقبة المخزون والتنبيهات');

    // Submit form
    await page.click('button[type="submit"]');

    // Should redirect back to /settings/users
    await expect(page).toHaveURL(/.*settings\/users$/);
    await expect(page.locator('tbody').locator('text=منى مسؤولة المخزن')).toBeVisible();

    // Reopen newly created user permissions page to verify persistence
    const newUserRow = currentUsersList.find(u => u.fullName === 'منى مسؤولة المخزن');
    expect(newUserRow).toBeDefined();

    await page.goto(`/settings/users/${newUserRow!.id}/permissions`);
    await page.waitForLoadState('networkidle');

    // Verify dedicated permissions page loaded
    await expect(page.locator('main h1')).toContainText('صلاحيات الوصول لأقسام النظام');
    await expect(page.locator('text=منى مسؤولة المخزن')).toBeVisible();

    // Verify saved permissions are checked
    const productsCheckbox = page.locator('#section-perm-checkbox-Products');
    await expect(productsCheckbox).toBeChecked();
  });

  test('Workflow B: Login as New User & Section Filtering Verification', async ({ page }) => {
    // 1. Navigate to /login first to establish origin
    await page.goto('/login');
    // Switch to user 2 session (who has Sales & Products ONLY)
    await page.evaluate(() => {
      sessionStorage.setItem('custom_test_session', 'true');
      sessionStorage.removeItem('younes_pos_jwt_token');
      localStorage.removeItem('younes_pos_jwt_token');
      sessionStorage.removeItem('younes_pos_user_info');
      localStorage.removeItem('younes_pos_user_info');
    });
    await page.reload();
    await page.waitForLoadState('networkidle');

    // 2. Login with phone number and password
    await page.fill('#phoneInput', '01011223344');
    await page.fill('#passwordInput', 'Password@123');
    await page.click('button[type="submit"]');

    // 3. Verify successful authentication and redirection
    await expect(page).not.toHaveURL(/.*login/);

    // 4. Verify only assigned Sidebar sections are visible
    // Assigned: Sales (/pos, /sales) and Products (/products)
    await expect(page.locator('aside a[href="/pos"]')).toBeVisible();
    await expect(page.locator('aside a[href="/sales"]')).toBeVisible();
    await expect(page.locator('aside a[href="/products"]')).toBeVisible();

    // 5. Verify unassigned sections are hidden
    await expect(page.locator('aside a[href="/inventory"]')).toHaveCount(0);
    await expect(page.locator('aside a[href="/purchases"]')).toHaveCount(0);
    await expect(page.locator('aside a[href="/customers"]')).toHaveCount(0);
    await expect(page.locator('aside a[href="/settings"]')).toHaveCount(0);
    await expect(page.locator('aside a[href="/settings/users"]')).toHaveCount(0);

    // 6. Attempt direct URL navigation to unassigned section (/inventory)
    await page.goto('/inventory');
    await page.waitForLoadState('networkidle');
    // Guard redirects away from /inventory
    await expect(page).not.toHaveURL(/.*inventory/);

    // 7. Attempt direct URL navigation to admin-only section (/settings/users)
    await page.goto('/settings/users');
    await page.waitForLoadState('networkidle');
    await expect(page).not.toHaveURL(/.*settings\/users/);
  });

  test('Workflow C: Edit Permissions Workflow & Section Persistence', async ({ page }) => {
    // Admin visits permissions page for user 2 (currently Sales & Products)
    await page.goto('/settings/users/2/permissions');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('main h1')).toContainText('صلاحيات الوصول لأقسام النظام');
    await expect(page.locator('text=أحمد كاشير')).toBeVisible();

    // Add Inventory section
    await page.click('text=مراقبة المخزون والتنبيهات');

    // Save permissions
    await page.click('button:has-text("حفظ الصلاحيات المحددة")');

    // Redirects to list
    await expect(page).toHaveURL(/.*settings\/users$/);

    // Reopen permissions to verify Inventory is preserved
    await page.goto('/settings/users/2/permissions');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#section-perm-checkbox-Inventory')).toBeChecked();
  });

  test('Workflow D: Deactivate and Reactivate User Lifecycle', async ({ page }) => {
    await page.goto('/settings/users');
    await page.waitForLoadState('networkidle');

    // Find User 2 row and click deactivate button
    const user2Row = page.locator('tbody tr', { hasText: 'أحمد كاشير' });
    await expect(user2Row).toBeVisible();

    // Click toggle status button
    const toggleBtn = user2Row.locator('button[title*="تعطيل الحساب"]');
    await toggleBtn.click();

    // Confirmation dialog appears
    await expect(page.locator('text=تأكيد تعطيل حساب المستخدم')).toBeVisible();
    await page.click('button:has-text("نعم، تعطيل الحساب")');

    // Status updates
    await expect(user2Row.locator('text=معطل')).toBeVisible();

    // Verify user cannot authenticate when deactivated
    await page.evaluate(() => {
      sessionStorage.setItem('custom_test_session', 'true');
      sessionStorage.removeItem('younes_pos_jwt_token');
      localStorage.removeItem('younes_pos_jwt_token');
      sessionStorage.removeItem('younes_pos_user_info');
      localStorage.removeItem('younes_pos_user_info');
    });

    await page.goto('/login');
    await page.fill('#phoneInput', '01011223344');
    await page.fill('#passwordInput', 'Password@123');
    await page.click('button[type="submit"]');

    // Error message displayed and remains on login
    await expect(page).toHaveURL(/.*login/);

    // Reactivate user from admin session
    await page.evaluate((adminData) => {
      sessionStorage.removeItem('custom_test_session');
      sessionStorage.setItem('younes_pos_jwt_token', adminData.token);
      localStorage.setItem('younes_pos_jwt_token', adminData.token);
      sessionStorage.setItem('younes_pos_user_info', JSON.stringify(adminData));
      localStorage.setItem('younes_pos_user_info', JSON.stringify(adminData));
    }, currentAdminUser);

    await page.goto('/settings/users');
    await page.waitForLoadState('networkidle');

    const activateBtn = page.locator('tbody tr', { hasText: 'أحمد كاشير' }).locator('button[title*="تفعيل الحساب"]');
    await activateBtn.click();
    await expect(page.locator('text=تأكيد تفعيل حساب المستخدم')).toBeVisible();
    await page.click('button:has-text("نعم، تفعيل الحساب")');

    // Verify status returns to active
    await expect(page.locator('tbody tr', { hasText: 'أحمد كاشير' }).locator('text=نشط')).toBeVisible();
  });

  test('Dedicated Page: Edit User workflow at /settings/users/:id/edit', async ({ page }) => {
    await page.goto('/settings/users/2/edit');
    await page.waitForLoadState('networkidle');

    // Verify dedicated page title and breadcrumbs
    await expect(page.locator('main h1')).toContainText('تعديل');
    await expect(page.locator('input[formControlName="fullName"]')).toHaveValue('أحمد كاشير');

    // Edit full name
    await page.fill('input[formControlName="fullName"]', 'أحمد كاشير الفرع الرئيسي');
    await page.click('button[type="submit"]');

    // Redirects to list and shows updated name
    await expect(page).toHaveURL(/.*settings\/users$/);
    await expect(page.locator('tbody').locator('text=أحمد كاشير الفرع الرئيسي')).toBeVisible();
  });

  test('Super Admin Name Editing: updates full name on dedicated page and immediately updates top header', async ({ page }) => {
    await page.goto('/settings/users/1/edit');
    await page.waitForLoadState('networkidle');

    // Verify Super Admin page load
    await expect(page.locator('main h1')).toContainText('تعديل');
    await expect(page.locator('input[formControlName="fullName"]')).toHaveValue('المدير العام');

    // Update Super Admin full name
    await page.fill('input[formControlName="fullName"]', 'د. أحمد - المدير العام');
    await page.click('button[type="submit"]');

    // Redirects to list and reflects new name in table
    await expect(page).toHaveURL(/.*settings\/users$/);
    await expect(page.locator('tbody').locator('text=د. أحمد - المدير العام')).toBeVisible();

    // Top header immediately updates operator display
    await expect(page.locator('header')).toContainText('د. أحمد - المدير العام');
  });

  test('Invoice Creator Audit Trail: Displays "سجل الفاتورة بواسطة" in Sales Invoice Details', async ({ page }) => {
    const mockInvoiceDetails = {
      id: 101,
      invoiceNumber: 'INV-20261112-0101',
      invoiceDateTimeLocal: '12/11/2026 08:30 م',
      totalAmount: 1250,
      paidAmount: 1250,
      remainingAmount: 0,
      status: 'Completed',
      paymentStatus: 'Paid',
      customerName: 'كريم عادل',
      items: [
        {
          productId: 1,
          productName: 'عطر مسك الختام 100 مل',
          quantitySold: 1,
          sellingPricePerUnit: 1250,
          lineTotal: 1250
        }
      ],
      cashierUserName: 'أحمد كاشير',
      cashierPhoneNumber: '01011223344',
      recordedByUserName: 'أحمد كاشير الفرع الرئيسي'
    };

    await page.route('**/api/v1/sales/101/details', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockInvoiceDetails)
      });
    });

    await page.goto('/sales/101');
    await page.waitForLoadState('networkidle');

    // Verify creator attribution element
    const recordedByCard = page.locator('#invoiceRecordedBy');
    await expect(recordedByCard).toBeVisible();
    await expect(recordedByCard).toContainText('أحمد كاشير الفرع الرئيسي');
    await expect(page.locator('text=سجل الفاتورة بواسطة:')).toBeVisible();
  });

  test('Soft-Delete User: Admin deletes user with confirmation modal displaying user name', async ({ page }) => {
    await page.goto('/settings/users');
    await page.waitForLoadState('networkidle');

    // Ahmed cashier row should be present
    await expect(page.locator('tbody tr', { hasText: 'أحمد كاشير' })).toBeVisible();

    // Click delete user button
    const deleteBtn = page.locator('tbody tr', { hasText: 'أحمد كاشير' }).locator('button[title*="حذف حساب المستخدم"]');
    await deleteBtn.click();

    // Verify confirmation modal opens and clearly presents the user's full name
    const modal = page.locator('[data-testid="delete-user-modal"]');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('تأكيد حذف حساب المستخدم');
    await expect(modal).toContainText('أحمد كاشير');

    // Confirm deletion via red action button
    const confirmBtn = page.locator('[data-testid="confirm-delete-user-btn"]');
    await expect(confirmBtn).toBeVisible();
    await confirmBtn.click();

    // Modal closes and user is removed from listing
    await expect(modal).not.toBeVisible();
    await expect(page.locator('tbody tr', { hasText: 'أحمد كاشير' })).not.toBeVisible();
  });

  test('Mobile User Cards: Renders dedicated cards and zero horizontal overflow on mobile viewports', async ({ page }) => {
    const viewports = [
      { width: 320, height: 568, name: '320px (iPhone SE small)' },
      { width: 375, height: 667, name: '375px (iPhone standard)' },
      { width: 390, height: 844, name: '390px (iPhone 12/13/14)' },
      { width: 430, height: 932, name: '430px (iPhone Pro Max)' }
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/settings/users');
      await page.waitForLoadState('networkidle');

      // 1. Mobile cards container must be visible
      const mobileCards = page.locator('[data-testid="mobile-user-cards"]');
      await expect(mobileCards).toBeVisible();

      // 2. Desktop table view must be hidden
      const desktopTable = page.locator('table');
      await expect(desktopTable).toBeHidden();

      // 3. User cards display expected information
      await expect(mobileCards).toContainText('المدير العام');
      await expect(mobileCards).toContainText('أحمد كاشير');
      await expect(mobileCards).toContainText('01004799796');
      await expect(mobileCards).toContainText('01011223344');

      // 4. Verify ZERO horizontal scroll/overflow across the viewport
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1); // allowing sub-pixel margin
    }
  });
});
