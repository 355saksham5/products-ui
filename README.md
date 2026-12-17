Puneet Traders – FMCG Wholesale & Distribution UI
A responsive Angular storefront UI for Puneet Traders, a wholesale and distribution business for FMCG products. The interface is built around a purple-and-yellow brand palette, a promotional banner area, product search, and category discovery.
This README documents the UI structure and setup based on the project details currently available. API credentials, backend endpoints, and production deployment values should be added when they are finalized.

UI preview
![alt text](image-1.png)

Main UI sections
- Header: Puneet Traders branding with search, cart, and account actions.
- Hero banner carousel: Promotional banners configured as data, with automatic circular movement, previous/next controls, and pagination dots.
- Search bar: Product, brand, and category search field with microphone and search icons. Voice input and backend search integration are separate implementation tasks unless already connected in the application.
- Category discovery: Four category tiles – Snacks & Munchies, Beverages & Drinks, Staples & Groceries, and Personal Care.
- Responsive layout: Shared page container and responsive spacing for desktop, tablet, and mobile layouts.
Technology
- Angular (standalone components)
- TypeScript
- CSS
- Angular Router
- Angular SSR configuration is retained in the application
Project structure
The UI follows a feature-oriented structure with shared presentation components and centralized configuration/data:
src/
├── app/
│   ├── core/
│   │   ├── config/
│   │   │   └── site.config.ts
│   │   ├── models/
│   │   │   └── banner.model.ts
│   │   └── services/
│   ├── features/
│   │   └── home/
│   │       └── data/
│   │           └── home-banners.data.ts
│   ├── shared/
│   │   ├── header/
│   │   ├── herobanner/
│   │   └── searchbar/
│   ├── app.html
│   ├── app.ts
│   └── app.css
├── index.html
└── styles.css
public/
└── assets/
    ├── brand/
    ├── categories/
    ├── hero/
    └── ui/
The exact contents may evolve as category cards, API services, and product listing features are added.
Getting started
Prerequisites
- Node.js (use a version supported by the Angular version in package.json)
- npm
Install dependencies
npm install
Start the development server
npm start
If the project does not define an npm start script, use the Angular CLI script available in package.json, commonly:
npx ng serve
Open the local URL printed by the Angular CLI (commonly http://localhost:4200).
Production build
npm run build
Use the scripts defined in the project's package.json as the source of truth for build and SSR commands.
Centralized design tokens
Global design values are maintained in src/styles.css so shared components can use the same palette, spacing, typography, radii, and shadows.

Key brand colors:
Token	Value	Usage
--color-primary	#8000b9	Main purple brand color
--color-primary-dark	#650091	Hover/deeper purple
--color-secondary	#ffdf45	Yellow brand accent
--color-page-bg	#fff8e8	Warm page background


Asset conventions
Place static assets under public/assets/ and reference them from the application using root-relative paths, for example:
/assets/brand/header-branding-2x.png
/assets/hero/homepage-hero-2x.png
/assets/categories/snacks-munchies.png
Keep assets grouped by purpose (brand, hero, categories, ui). Avoid duplicating the same image under multiple names. Use appropriately sized optimized images for display; retain high-resolution originals only when they are needed.
Data and API integration approach
- Keep banner metadata in the home feature data file rather than embedding banner paths throughout templates.
- Keep shared business/site settings in core/config.
- Define typed interfaces in core/models.
- Put HTTP requests and response mapping in services.
- When the ERP categories endpoint is connected, map its response into a stable frontend category model before rendering category cards.
- Keep API base URLs and environment-specific settings out of UI templates.
Development principles
- Prefer standalone, focused components with one clear responsibility.
- Reuse shared components rather than duplicating markup and styles.
- Keep configuration, data, models, and presentation separate.
- Keep templates declarative; place state transitions and interaction logic in the component or service layer.
- Preserve the Angular SSR setup when changing application configuration.
- Provide accessible labels for icon-only buttons and meaningful alternative text for images.
Current scope and follow-up work
- [x] Branded header and core visual identity
- [x] Promotional hero/banner assets
- [x] Product search UI shell
- [x] Category artwork
- [ ] Connect search to product/catalog API
- [ ] Connect ERP category endpoint and display live category/product counts
- [ ] Connect cart and account actions
- [ ] Add loading, empty, and error states for API-driven content
- [ ] Verify carousel behaviour and image loading across desktop and mobile
UI documentation images
All images embedded in this README are stored locally in [](docs/ui/) so the documentation remains viewable when the repository is cloned or viewed offline.