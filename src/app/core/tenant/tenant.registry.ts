import { TenantConfig } from './tenant.model';

export const TENANT_REGISTRY: Record<string, TenantConfig> = {
  puneetTraders: {
    tenantKey: 'puneetTraders',
    tenantId: 'e2f8f206-4af8-f111-82df-c8940247865c',
    apiBaseUrl: 'https://localhost:44394',
    displayName: 'Puneet Traders',
  },

  // Add other tenants here.
  // Each tenant gets its own API URL and tenant ID.
};
