import { TenantConfig } from './tenant.model';

export const TENANT_REGISTRY: Record<string, TenantConfig> = {
  puneetTraders: {
    tenantKey: 'puneetTraders',
    tenantId: '0ae9db83-f001-f211-98e6-002248199b97',
    apiBaseUrl: 'https://erp-api.proudglacier-c1af30a7.eastasia.azurecontainerapps.io',
    displayName: 'Puneet Traders',
  },

  // Add other tenants here.
  // Each tenant gets its own API URL and tenant ID.
};
