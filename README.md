
# Multi-Tenant FMCG Wholesale & Distribution Platform

A modern, responsive Angular-based frontend for a multi-tenant FMCG wholesale and distribution management platform. The application provides a customer-facing storefront alongside administrative interfaces for category management, product inventory, authentication, and ERP integration.

The platform is designed with a modular architecture, centralized configuration, reusable components, and tenant-aware API communication.

## Overview

The application combines an e-commerce storefront with administrative inventory management capabilities.

It follows a purple-and-yellow visual identity, with a warm background, responsive layouts, promotional banners, product discovery, and dedicated administrative workflows.

The frontend communicates with an ASP.NET Core Web API for authentication, category management, product inventory, and other ERP operations.

## Key Features

### 1. Customer Storefront
- Responsive storefront interface.
- Dynamic promotional hero banner carousel.
- Automatic circular banner sliding with navigation controls and pagination.
- Product search interface.
- Category-based product discovery.
- Shared header with search, cart, and account actions.
- Responsive desktop, tablet, and mobile layouts.

### 2. Authentication & Security
- Mobile number-based OTP authentication.
- OTP request and verification.
- Access-token-based authentication.
- Access tokens maintained in application memory.
- Refresh tokens managed through secure HttpOnly cookies by the backend.
- Automatic access-token refresh.
- Shared refresh requests to prevent concurrent token rotation.
- HTTP interceptor for attaching authentication tokens to protected API requests.
- Session restoration through the refresh endpoint.

### 3. Multi-Tenant Architecture
- Tenant-aware application configuration.
- Centralized tenant registry.
- Tenant-specific identifiers and API configuration.
- Tenant context resolution.
- Support for tenant-specific branding and configuration.
- Tenant-aware API communication.

### 4. Admin & Inventory Management
- Administrative inventory dashboard.
- Category listing and management.
- Create and edit categories.
- Category image upload.
- Category soft deletion.
- Product-count validation before category deletion.
- Row-version-based concurrency handling.
- Category-wise product inventory.
- Product search and filtering.
- Stock availability and low-stock indicators.
- Product status management.
- Configurable inventory table columns.
- Product statistics and sales visualization.
- Product batch details.

### 5. API Integration
The frontend uses Angular HttpClient and dedicated services for backend communication.

Integrated service areas include:
- Authentication services.
- Token refresh services.
- Category management services.
- Product inventory services.
- Product management services.
- Tenant configuration and context services.

## Technology Stack

| Technology | Purpose |
|---|---|
| Angular | Frontend framework |
| TypeScript | Application development |
| Angular Signals | Reactive state management |
| RxJS | Asynchronous operations |
| Angular Router | Application navigation |
| Angular HttpClient | REST API communication |
| HTML5 | Application markup |
| CSS3 | Responsive styling |
| ASP.NET Core Web API | Backend integration |
| SQL Server | Database |

Angular SSR configuration is retained in the application.

## Getting Started

### Prerequisites
- Node.js (version compatible with the Angular project)
- npm
- Angular CLI (if required)

### Installation

Clone the repository and navigate to the project directory.

Install dependencies:

```bash
npm install
```

### Run Development Server

```bash
npm start
```

Alternatively, use Angular CLI:

```bash
npx ng serve
```

Open the application at:

```text
http://localhost:4200
```

### Production Build

```bash
npm run build
```

Refer to `package.json` for the available build and SSR scripts.

## Configuration

The application uses centralized configuration to maintain shared site and API settings.

Important configuration areas include:

- Site configuration.
- Tenant registry.
- Tenant context.
- API base URL.
- Authentication configuration.
- Shared design tokens.

Each tenant can be configured with its own tenant identifier, display name, and API configuration.

Environment-specific API URLs should be configured before deployment.

## Design System

The application follows a centralized design-token approach to maintain consistency across components.

| Design Token | Value | Purpose |
|---|---|---|
| Primary | `#8000b9` | Main brand colour |
| Primary Dark | `#650091` | Hover and darker states |
| Secondary | `#ffdf45` | Accent and action colour |
| Page Background | `#fff8e8` | Main page background |
| Font | Poppins | Typography |

Shared styling is maintained centrally to avoid duplicated styles and inconsistent UI behaviour.

## UI Screenshots

### Customer Storefront

![Customer Storefront](docs/ui/storefront.png)

### Promotional Hero Banner

![Hero Banner](docs/ui/hero-banner.png)

### OTP Authentication

![OTP Login](docs/ui/otp-authentication.png)

### Admin Inventory Dashboard

![Inventory Dashboard](docs/ui/inventory-dashboard.png)

### Category Management

![Category Management](docs/ui/category-management.png)

### Product Inventory

![Product Inventory](docs/ui/product-inventory.png)

*Add the corresponding application screenshots at these paths to display them in the GitHub README.*

## Architecture & Development Principles

- Follow modular and feature-oriented development.
- Prefer standalone Angular components.
- Maintain separation between components, services, models, and configuration.
- Use Angular Signals for reactive component state.
- Use RxJS for asynchronous workflows.
- Keep API communication inside dedicated services.
- Maintain typed API request and response models.
- Avoid hardcoded configuration values in templates.
- Follow reusable component design.
- Implement loading, success, empty, and error states.
- Maintain tenant isolation through backend-enforced authorization and tenant context.
- Preserve Angular SSR compatibility.
- Follow SOLID principles and maintainable coding practices.

## Current Development Status

- [x] Responsive customer storefront
- [x] Branded header and navigation
- [x] Promotional hero carousel
- [x] Product search interface
- [x] Category discovery interface
- [x] OTP authentication
- [x] Access-token management
- [x] Automatic token refresh workflow
- [x] Tenant configuration and context services
- [x] Category listing and management
- [x] Category image upload
- [x] Category editing and deletion
- [x] Product inventory integration
- [x] Product batch retrieval
- [x] Inventory search and filters
- [x] Inventory statistics and configurable columns
- [ ] Complete end-to-end customer storefront API integration
- [ ] Complete cart and checkout integration
- [ ] Final production deployment configuration
- [ ] Add final UI screenshots

## Future Enhancements

- Advanced product search and filtering.
- Complete shopping cart and checkout workflows.
- Customer order management.
- Expanded tenant-specific customization.
- Enhanced reporting and analytics.
- Production monitoring and performance optimization.

---

**Project:** Multi-Tenant FMCG Wholesale & Distribution Platform  
**Frontend:** Angular  
**Backend:** ASP.NET Core Web API  
**Architecture:** Modular, Service-Oriented, Multi-Tenant
