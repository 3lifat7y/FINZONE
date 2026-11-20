import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { sectionGuard, adminGuard } from './core/guards/section.guard';
import { AppShellComponent } from './layout/shell/app-shell.component';

// Eagerly loaded feature components for optimized single/compact bundle production
import { SystemPinLoginComponent } from './features/auth/system-pin-login.component';
import { DashboardOverviewComponent } from './features/dashboard/dashboard-overview.component';
import { PosCashierRegisterComponent } from './features/pos/pos-cashier-register.component';
import { SalesHistoryListComponent } from './features/sales/sales-history-list.component';
import { OutstandingInvoicesListComponent } from './features/sales/outstanding-invoices-list.component';
import { OutstandingPaymentCollectionComponent } from './features/sales/outstanding-payment-collection.component';
import { SalesInvoiceDetailsComponent } from './features/sales/sales-invoice-details.component';
import { ProductsListComponent } from './features/products/products-list.component';
import { ProductCreateComponent } from './features/products/product-create.component';
import { ProductDetailsComponent } from './features/products/product-details.component';
import { ProductEditComponent } from './features/products/product-edit.component';
import { InventoryListComponent } from './features/inventory/inventory-list.component';
import { ProductStockDetailsComponent } from './features/inventory/product-stock-details.component';
import { PurchasesListComponent } from './features/purchases/purchases-list.component';
import { PurchaseCreateEditDraftComponent } from './features/purchases/purchase-create-edit-draft.component';
import { PurchaseDetailsComponent } from './features/purchases/purchase-details.component';
import { CustomersListComponent } from './features/customers/customers-list.component';
import { CustomerDetailsComponent } from './features/customers/customer-details.component';
import { CategoriesListComponent } from './features/categories/categories-list.component';
import { SuppliersListComponent } from './features/suppliers/suppliers-list.component';
import { ReturnsWorkflowComponent } from './features/returns/returns-workflow.component';
import { SettingsOverviewComponent } from './features/settings/settings-overview.component';
import { UserProfileEditComponent } from './features/settings/user-profile-edit.component';
import { ChangeSystemPinComponent } from './features/settings/change-system-pin.component';
import { UsersManagementComponent } from './features/users/users-management.component';
import { UserCreateComponent } from './features/users/user-create.component';
import { UserEditComponent } from './features/users/user-edit.component';
import { UserPermissionsComponent } from './features/users/user-permissions.component';

/**
 * Application Route Tree for Younes Perfumes & Cosmetics POS
 * Authenticated routes are framed by the AppShellComponent layout and protected
 * by sectionGuard and adminGuard based on coarse-grained section authorization.
 */
export const routes: Routes = [
  // Public Route: Phone & Password Login
  {
    path: 'login',
    component: SystemPinLoginComponent,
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
        redirectTo: 'dashboard'
      },

      // Operational Dashboard & Daily Cairo Feed
      {
        path: 'dashboard',
        component: DashboardOverviewComponent,
        canActivate: [sectionGuard('Dashboard')]
      },

      // Cashier POS Register & Sales Workspace
      {
        path: 'pos',
        canActivate: [sectionGuard('Sales')],
        children: [
          {
            path: '',
            component: PosCashierRegisterComponent,
          },
          {
            path: ':draftId',
            component: PosCashierRegisterComponent,
          }
        ]
      },

      // Historical Sales Review & Auditing
      {
        path: 'sales',
        canActivate: [sectionGuard('Sales')],
        children: [
          {
            path: '',
            component: SalesHistoryListComponent,
          },
          // Outstanding Sales Credit Invoices & Payments
          {
            path: 'credit',
            children: [
              {
                path: '',
                component: OutstandingInvoicesListComponent,
              },
              {
                path: ':id/pay',
                component: OutstandingPaymentCollectionComponent,
              }
            ]
          },
          {
            path: ':id',
            component: SalesInvoiceDetailsComponent,
          }
        ]
      },

      // Products Catalog & Code 128 Barcodes
      {
        path: 'products',
        canActivate: [sectionGuard('Products')],
        children: [
          {
            path: '',
            component: ProductsListComponent,
          },
          {
            path: 'create',
            component: ProductCreateComponent,
          },
          {
            path: ':id',
            component: ProductDetailsComponent,
          },
          {
            path: ':id/edit',
            component: ProductEditComponent,
          }
        ]
      },

      // Physical Inventory Monitoring
      {
        path: 'inventory',
        canActivate: [sectionGuard('Inventory')],
        children: [
          {
            path: '',
            component: InventoryListComponent,
          },
          {
            path: ':productId',
            component: ProductStockDetailsComponent,
          }
        ]
      },

      // Purchases & Goods Receiving
      {
        path: 'purchases',
        canActivate: [sectionGuard('Purchases')],
        children: [
          {
            path: '',
            component: PurchasesListComponent,
          },
          {
            path: 'create',
            component: PurchaseCreateEditDraftComponent,
          },
          {
            path: ':id',
            component: PurchaseDetailsComponent,
          },
          {
            path: ':id/edit',
            component: PurchaseCreateEditDraftComponent,
          }
        ]
      },

      // Customers Registry & Independent Balance Management
      {
        path: 'customers',
        canActivate: [sectionGuard('Customers')],
        children: [
          {
            path: '',
            component: CustomersListComponent,
          },
          {
            path: ':id',
            component: CustomerDetailsComponent,
          }
        ]
      },

      // Categories Master Data
      {
        path: 'categories',
        component: CategoriesListComponent,
        canActivate: [sectionGuard('Categories')]
      },

      // Suppliers Master Data & Vendor Registry
      {
        path: 'suppliers',
        component: SuppliersListComponent,
        canActivate: [sectionGuard('Suppliers', 'Purchases')]
      },

      // Sales Returns & Refunds
      {
        path: 'returns',
        component: ReturnsWorkflowComponent,
        canActivate: [sectionGuard('Sales')]
      },

      // System Security & Settings
      {
        path: 'settings',
        canActivate: [sectionGuard('Settings')],
        children: [
          {
            path: '',
            component: SettingsOverviewComponent,
          },
          {
            path: 'profile',
            component: UserProfileEditComponent,
          },
          {
            path: 'users',
            canActivate: [adminGuard],
            children: [
              {
                path: '',
                component: UsersManagementComponent,
              },
              {
                path: 'create',
                component: UserCreateComponent,
              },
              {
                path: ':id/edit',
                component: UserEditComponent,
              },
              {
                path: ':id/permissions',
                component: UserPermissionsComponent,
              }
            ]
          },
          {
            path: 'pin',
            redirectTo: ''
          }
        ]
      },
      {
        path: 'profile',
        redirectTo: 'settings/profile',
        pathMatch: 'full'
      }
    ]
  },

  // Fallback Wildcard Navigation
  {
    path: '**',
    redirectTo: ''
  }
];
