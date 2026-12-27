export const SITE_CONFIG = {
  brand: {
    name: 'Puneet Traders',
    homeUrl: '/',
    headerImage: '/assets/brand/header-branding-2x.png',
  },
  header: {
    searchLabel: 'Search',
    cartLabel: 'Shopping cart',
    accountLabel: 'My account',
  },
  api: {
    baseUrl: 'https://erp-api.proudglacier-c1af30a7.eastasia.azurecontainerapps.io',
    categories: '/api/v1/Product/Category',
  },
} as const;
