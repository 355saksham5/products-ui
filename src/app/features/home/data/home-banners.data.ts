import { Banner } from '../../../core/config/models/banner.model';

export const HOME_BANNERS: readonly Banner[] = [
  {
    id: 'everyday-essentials',
    image: '/assets/hero/homepage-hero-2x.png',
    alt: 'Puneet Traders - Everyday Essentials at Great Prices',
    active: true,
    order: 1,
  },
  {
    id: 'grocery-collection',
    image: '/assets/hero/homepage-banner-2.png',
    alt: 'Puneet Traders - Dhari Maa blessings and daily essentials',
    active: true,
    order: 2,
  },
  {
    id: 'dhari-maa',
    image: '/assets/hero/homepage-banner-3.png',
    alt: 'Puneet Traders - Govardhan Ghee',
    active: true,
    order: 3,
  },
];
