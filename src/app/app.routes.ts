import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'home',
  },
  {
    path: 'home',
    loadComponent: () =>
      import('./features/home/home').then(
        (m) => m.HomeComponent
      ),
  },
  {
    path: 'admin/users',
    loadComponent: () =>
      import('./features/admin/users/users').then(
        (m) => m.UsersComponent
      ),
  },
  {
    path: 'admin/billing',
    loadComponent: () =>
      import('./features/admin/billing/billing').then(
        (m) => m.BillingComponent
      ),
  },
  {
    path: 'admin/inventory',
    loadComponent: () =>
      import('./features/admin/inventory/inventory').then(
        (m) => m.InventoryComponent
      ),
  },
  {
    path: 'admin/inventory/bill-onboarding',
    loadComponent: () =>
      import('./features/admin/bill-onboarding/supplier-bill-onboarding').then(
        (m) => m.SupplierBillOnboardingComponent
      ),
  },
  {
    path: 'admin/inventory/category/:categoryId',
    loadComponent: () =>
      import('./features/admin/products/category-products').then(
        (m) => m.CategoryProductsComponent
      ),
  },
  {
    path: '**',
    redirectTo: 'home',
  },
];
