
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

import { TENANT_REGISTRY } from './tenant.registry';
import { TenantConfig } from './tenant.model';

@Injectable({
  providedIn: 'root',
})
export class TenantContextService {
  private readonly router = inject(Router);

  private readonly defaultTenantKey = 'puneetTraders';

  /**
   * Returns the tenant associated with the current route.
   *
   * Explicit tenant-prefixed routes take priority.
   * All other routes use the configured default tenant.
   */
  getCurrentTenant(): TenantConfig {
    const url = this.router.url || '/';

    const segments = url
      .split('?')[0]
      .split('#')[0]
      .split('/')
      .filter(Boolean);

    const firstSegment = segments[0];

    // Case 1: Explicit tenant key.
    // Example: /puneetTraders/home
    if (firstSegment && TENANT_REGISTRY[firstSegment]) {
      return TENANT_REGISTRY[firstSegment];
    }

    // Case 2: Default tenant for non-prefixed routes.
    // Examples: /, /home, /admin/inventory, /products
    const defaultTenant = TENANT_REGISTRY[this.defaultTenantKey];

    if (defaultTenant) {
      return defaultTenant;
    }

    throw new Error(
      `Default tenant configuration '${this.defaultTenantKey}' was not found in TENANT_REGISTRY.`
    );
  }

  getTenantKey(): string {
    return this.getCurrentTenant().tenantKey;
  }
}
