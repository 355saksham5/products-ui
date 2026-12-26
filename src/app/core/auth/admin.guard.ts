import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';

import { TokenService } from './token.service';
import { AuthorizationService } from './authorization.service';

export const adminGuard: CanActivateChildFn = () => {
  const tokenService = inject(TokenService);
  const authorizationService = inject(AuthorizationService);
  const router = inject(Router);

  // Block unauthenticated users.
  if (!tokenService.hasSession()) {
    return router.createUrlTree(['/home']);
  }

  // Block authenticated users without Admin privileges.
  if (!authorizationService.isAdmin()) {
    return router.createUrlTree(['/home']);
  }

  return true;
};
