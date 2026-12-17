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
    path: 'admin/inventory',
    loadComponent: () =>
      import('./features/admin/inventory/inventory').then(
        (m) => m.InventoryComponent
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
