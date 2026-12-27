import { TenantConfig } from './tenant.model';

export const TENANT_REGISTRY: Record<string, TenantConfig> = {
  puneetTraders: {
    tenantKey: 'puneetTraders',
    tenantId: '8425b8e6-e500-f211-82e3-c8940247865c',
    apiBaseUrl: 'https://erp-api.proudglacier-c1af30a7.eastasia.azurecontainerapps.io',
    displayName: 'Puneet Traders',
  },

  // Add other tenants here.
  // Each tenant gets its own API URL and tenant ID.
};
