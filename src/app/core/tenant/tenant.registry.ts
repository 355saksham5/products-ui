import { TenantConfig } from './tenant.model';

export const TENANT_REGISTRY: Record<string, TenantConfig> = {
  puneetTraders: {
    tenantKey: 'puneetTraders',
    tenantId: '0bf5d30b2-a102-f211-98e5-002248ed2517',
    apiBaseUrl: 'https://products-ui.lemonmushroom-889dee08.malaysiawest.azurecontainerapps.io/',
    displayName: 'Puneet Traders',
  },

  // Add other tenants here.
  // Each tenant gets its own API URL and tenant ID.
};
