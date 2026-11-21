import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { sectionGuard } from './core/guards/section.guard';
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
