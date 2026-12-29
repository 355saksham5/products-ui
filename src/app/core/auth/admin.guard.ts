import { inject } from '@angular/core';
import {
  CanActivateChildFn,
  Router,
  UrlTree,
} from '@angular/router';

import { PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { TokenService } from './token.service';
import { AuthorizationService } from './authorization.service';

export const adminGuard: CanActivateChildFn = (
  childRoute,
  state
): boolean | UrlTree => {
  const platformId = inject(PLATFORM_ID);
  const router = inject(Router);

  // Browser-only authentication state cannot be checked during SSR.
  // Allow SSR to render the requested route; the browser will
  // perform the actual authentication check after initialization.
  if (!isPlatformBrowser(platformId)) {
    return true;
  }

  const tokenService = inject(TokenService);
  const authorizationService = inject(AuthorizationService);

  // Preserve the requested URL when authentication is missing.
  if (!tokenService.hasSession()) {
    return router.createUrlTree(['/home'], {
      queryParams: {
        returnUrl: state.url,
      },
    });
  }

  // Only authorized administrators can access admin routes.
  if (!authorizationService.isAdmin()) {
    return router.createUrlTree(['/home']);
  }

  return true;
};
