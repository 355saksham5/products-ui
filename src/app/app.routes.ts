import { Routes } from '@angular/router';
import { adminGuard } from './core/auth/admin.guard';

export const routes: Routes = [
  // Default route
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'home',
  },

  // Public home page
  {
    path: 'home',
    loadComponent: () =>
      import('./features/home/home').then(
        (m) => m.HomeComponent
      ),
  },

  // Protected admin section
  {
    path: 'admin',
    canActivateChild: [adminGuard],
    children: [
      // Default admin page
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'inventory',
      },

      {
        path: 'users',
        loadComponent: () =>
          import('./features/admin/users/users').then(
            (m) => m.UsersComponent
          ),
      },

      {
        path: 'billing',
        loadComponent: () =>
          import('./features/admin/billing/billing').then(
            (m) => m.BillingComponent
          ),
      },

      {
        path: 'inventory',
        loadComponent: () =>
          import('./features/admin/inventory/inventory').then(
            (m) => m.InventoryComponent
          ),
      },

      {
        path: 'inventory/bill-onboarding',
        loadComponent: () =>
          import(
            './features/admin/bill-onboarding/supplier-bill-onboarding'
          ).then(
            (m) => m.SupplierBillOnboardingComponent
          ),
      },

      {
        path: 'inventory/category/:categoryId',
        loadComponent: () =>
          import(
            './features/admin/products/category-products'
          ).then(
            (m) => m.CategoryProductsComponent
          ),
      },
    ],
  },

  // Unknown routes
  {
    path: '**',
    redirectTo: 'home',
  },
];
