import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Admin pages must be rendered in the browser.
  // This ensures authentication is restored before
  // protected routes are activated.
  {
    path: 'admin/users',
    renderMode: RenderMode.Client,
  },
  {
    path: 'admin/billing',
    renderMode: RenderMode.Client,
  },
  {
    path: 'admin/inventory',
    renderMode: RenderMode.Client,
  },
  {
    path: 'admin/inventory/bill-onboarding',
    renderMode: RenderMode.Client,
  },
  {
    path: 'admin/inventory/category/:categoryId',
    renderMode: RenderMode.Client,
  },

  // Public pages continue using server-side rendering.
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
