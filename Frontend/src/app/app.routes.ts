import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { sectionGuard } from './core/guards/section.guard';
import { industryGuard } from './core/guards/industry.guard';
import { AppShellComponent } from './layout/shell/app-shell.component';

/**
 * Application Route Tree for FINZONE POS
 * Optimized with Angular 19 feature-level intelligent code splitting
 * to deliver ultra-light initial JS bundle size and fast route navigation without micro-chunk fragmentation.
 */
export const routes: Routes = [
  // Public Route: Phone & Password Login
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/system-pin-login.component').then((m) => m.SystemPinLoginComponent),
  },

  // Public Route: 7-Step Registration & Onboarding Wizard (Phase 06)
  {
    path: 'register',
    loadComponent: () =>
      import('./features/onboarding/onboarding-wizard.component').then((m) => m.OnboardingWizardComponent),
  },
  {
    path: 'onboarding',
    redirectTo: 'register',
    pathMatch: 'full',
  },

  // Protected Routes Group: Authenticated Operations framed by AppShellComponent
  {
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },

      // Operational Dashboard & Daily Cairo Feed
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard-overview.component').then((m) => m.DashboardOverviewComponent),
        canActivate: [sectionGuard('Dashboard')],
      },

      // Cashier POS Register & Sales Workspace
      {
        path: 'pos',
        canActivate: [sectionGuard('Sales')],
        loadChildren: () => import('./features/pos/pos.routes').then((m) => m.POS_ROUTES),
      },

      // Historical Sales Review & Auditing
      {
        path: 'sales',
        canActivate: [sectionGuard('Sales')],
        loadChildren: () => import('./features/sales/sales.routes').then((m) => m.SALES_ROUTES),
      },

      // Specialized Industry Sub-Routes (Guarded by Active Account Industry)
      {
        path: 'restaurant/tables',
        canActivate: [sectionGuard('Sales'), industryGuard('RESTAURANT_CAFE')],
        loadComponent: () =>
          import('./features/industry-modules/restaurant-tables-page.component').then((m) => m.RestaurantTablesPageComponent),
      },
      {
        path: 'restaurant/kds',
        canActivate: [sectionGuard('Sales'), industryGuard('RESTAURANT_CAFE')],
        loadComponent: () =>
          import('./features/industry-modules/restaurant-kds-page.component').then((m) => m.RestaurantKdsPageComponent),
      },
      {
        path: 'restaurant/modifiers',
        canActivate: [sectionGuard('Products'), industryGuard('RESTAURANT_CAFE')],
        loadComponent: () =>
          import('./features/industry-modules/restaurant-modifiers-page.component').then((m) => m.RestaurantModifiersPageComponent),
      },
      {
        path: 'retail-food/promotions',
        canActivate: [sectionGuard('Sales'), industryGuard('RETAIL_FOOD', 'FOOD_GROCERY')],
        loadComponent: () =>
          import('./features/industry-modules/promotions-page.component').then((m) => m.PromotionsPageComponent),
      },
      {
        path: 'retail-food/expiry-alerts',
        canActivate: [sectionGuard('Inventory'), industryGuard('RETAIL_FOOD', 'FOOD_GROCERY')],
        loadComponent: () =>
          import('./features/industry-modules/expiry-batches-page.component').then((m) => m.ExpiryBatchesPageComponent),
      },
      {
        path: 'retail-food/scale-plu',
        canActivate: [sectionGuard('Products'), industryGuard('RETAIL_FOOD', 'FOOD_GROCERY')],
        loadComponent: () =>
          import('./features/industry-modules/industry-module-hub.component').then((m) => m.IndustryModuleHubComponent),
        data: {
          title: 'أكواد الميزان والباركود الموزون (PLU)',
          subtitle: 'ربط أصناف الجبن واللحوم والمحامص بأكواد الميزان وأوزان التصفير',
          icon: '⚖️',
          primaryActionLabel: 'دليل الأصناف الغذائية',
          primaryActionRoute: '/products',
          phaseNote: 'محلل باركود الميزان ScaleBarcodeParser مفعّل في النظام، وسيتم ربط أكواد PLU بنموذج المنتج في المرحلة 2.',
          features: ['تخصيص كود PLU لكل صنف موزون', 'ضبط وزن العبوة الفارغة (Tare)', 'تحديد سعر الكيلو والجرام', 'تصدير جدول الميزان']
        }
      },
      {
        path: 'fashion/attributes',
        canActivate: [sectionGuard('Products'), industryGuard('RETAIL_FASHION')],
        loadComponent: () =>
          import('./features/industry-modules/industry-module-hub.component').then((m) => m.IndustryModuleHubComponent),
        data: {
          title: 'المقاسات والألوان والمواسم',
          subtitle: 'إدارة سمات الموديلات والأحذية لتوليد باركود فرعي (SKU) لكل قطعة',
          icon: '👔',
          primaryActionLabel: 'دليل الموديلات والأزياء',
          primaryActionRoute: '/products',
          phaseNote: 'مصفوفة المقاس واللون متاحة في POS، وسيتم ربط منشئ متغيرات الموديل في صفحة المنتج ضمن المرحلة 2.',
          features: ['تعريف سلاسل المقاسات (S-XXL / 38-45)', 'لوحة الألوان القياسية وكود اللون', 'تصنيف المواسم والماركات', 'دعم طباعة ملصق لكل مقاس']
        }
      },
      {
        path: 'pharmacy/batches',
        canActivate: [sectionGuard('Inventory'), industryGuard('HEALTHCARE_PHARMACY')],
        loadComponent: () =>
          import('./features/industry-modules/expiry-batches-page.component').then((m) => m.ExpiryBatchesPageComponent),
      },
      {
        path: 'pharmacy/substitutes',
        canActivate: [sectionGuard('Products'), industryGuard('HEALTHCARE_PHARMACY')],
        loadComponent: () =>
          import('./features/industry-modules/industry-module-hub.component').then((m) => m.IndustryModuleHubComponent),
        data: {
          title: 'دليل البدائل والمادة الفعالة',
          subtitle: 'ربط الأدوية بالاسم العلمي والتركيز لتوفير البديل المتاح فوراً عند النقص',
          icon: '🧬',
          primaryActionLabel: 'دليل الأدوية والمستحضرات',
          primaryActionRoute: '/products',
          phaseNote: 'محرك البحث عن البدائل يعمل في POS، وسيتم إدراج حقول المادة الفعالة في شاشة الدواء ضمن المرحلة 2 و 3.',
          features: ['الفهرسة بالاسم العلمي والمادة الفعالة', 'التركيز والشكل الصيدلاني', 'تحديد عدد الأشرطة بالعلبة للتجزئة', 'إبراز البدائل المتوفرة بالمخزن']
        }
      },
      {
        path: 'electronics/serials',
        canActivate: [sectionGuard('Inventory'), industryGuard('ELECTRONICS')],
        loadComponent: () =>
          import('./features/industry-modules/electronics-serials-warranty-page.component').then((m) => m.ElectronicsSerialsWarrantyPageComponent),
      },
      {
        path: 'electronics/warranty',
        canActivate: [sectionGuard('Sales'), industryGuard('ELECTRONICS')],
        loadComponent: () =>
          import('./features/industry-modules/electronics-serials-warranty-page.component').then((m) => m.ElectronicsSerialsWarrantyPageComponent),
      },
      {
        path: 'general-retail/services',
        canActivate: [sectionGuard('Products'), industryGuard('GENERAL_RETAIL')],
        loadComponent: () =>
          import('./features/industry-modules/industry-module-hub.component').then((m) => m.IndustryModuleHubComponent),
        data: {
          title: 'الخدمات السريعة غير المخزنية',
          subtitle: 'إدارة خدمات التصوير، الطباعة، التغليف، والبنود ذات السعر المفتوح',
          icon: '📚',
          primaryActionLabel: 'دليل السلع والخدمات',
          primaryActionRoute: '/products',
          phaseNote: 'لوحة الخدمات السريعة متاحة في POS، وسيتم تفعيل علم IsService وAllowOpenPrice في المرحلة 2 و 3.',
          features: ['إضافة خدمات بدون اشتراط رصيد مخزني', 'تحديد سعر الوحدة (صفحة / تغليف)', 'دعم السعر المفتوح عند البيع', 'التكامل مع مضاعف الكميات *Qty']
        }
      },

      // Products Catalog & Code 128 Barcodes
      {
        path: 'products',
        canActivate: [sectionGuard('Products')],
        loadChildren: () => import('./features/products/products.routes').then((m) => m.PRODUCTS_ROUTES),
      },

      // Physical Inventory Monitoring
      {
        path: 'inventory',
        canActivate: [sectionGuard('Inventory')],
        loadChildren: () => import('./features/inventory/inventory.routes').then((m) => m.INVENTORY_ROUTES),
      },

      // Purchases & Goods Receiving
      {
        path: 'purchases',
        canActivate: [sectionGuard('Purchases')],
        loadChildren: () => import('./features/purchases/purchases.routes').then((m) => m.PURCHASES_ROUTES),
      },

      // Customers Registry & Independent Balance Management
      {
        path: 'customers',
        canActivate: [sectionGuard('Customers')],
        loadChildren: () => import('./features/customers/customers.routes').then((m) => m.CUSTOMERS_ROUTES),
      },

      // Categories Master Data
      {
        path: 'categories',
        loadComponent: () =>
          import('./features/categories/categories-list.component').then((m) => m.CategoriesListComponent),
        canActivate: [sectionGuard('Categories')],
      },

      // Suppliers Master Data & Vendor Registry
      {
        path: 'suppliers',
        loadComponent: () =>
          import('./features/suppliers/suppliers-list.component').then((m) => m.SuppliersListComponent),
        canActivate: [sectionGuard('Suppliers', 'Purchases')],
      },

      // Sales Returns & Refunds
      {
        path: 'returns',
        loadComponent: () =>
          import('./features/returns/returns-workflow.component').then((m) => m.ReturnsWorkflowComponent),
        canActivate: [sectionGuard('Sales')],
      },

      // System Security & Settings (includes user management)
      {
        path: 'settings',
        canActivate: [sectionGuard('Settings')],
        loadChildren: () => import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },
      {
        path: 'profile',
        redirectTo: 'settings/profile',
        pathMatch: 'full',
      },
    ],
  },

  // Fallback Wildcard Navigation
  {
    path: '**',
    redirectTo: '',
  },
];
