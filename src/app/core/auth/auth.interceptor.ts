import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';

import { inject } from '@angular/core';

import {
  catchError,
  switchMap,
  throwError,
} from 'rxjs';

import { TenantContextService } from '../tenant/tenant-context.service';
import { TokenService } from './token.service';
import { TokenRefreshService } from './token-refresh.service';

const AUTH_ENDPOINT_PATTERN =
  /\/api\/v1\/auth\/(request-otp|verify-otp|refresh|logout)(?:[/?]|$)/i;

function isApiRequest(
  requestUrl: string,
  apiBaseUrl: string
): boolean {
  try {
    const apiUrl = new URL(apiBaseUrl);
    const request = new URL(requestUrl, apiUrl);

    return (
      request.origin === apiUrl.origin &&
      request.pathname.startsWith('/api/v1/')
    );
  } catch {
    return false;
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokenService = inject(TokenService);
  const refreshService = inject(TokenRefreshService);
  const tenantContext = inject(TenantContextService);

  const apiBaseUrl = tenantContext
    .getCurrentTenant()
    .apiBaseUrl
    .replace(/\/+$/, '');

  // Ignore requests outside the current tenant API.
  if (!isApiRequest(req.url, apiBaseUrl)) {
    return next(req);
  }

  // Authentication endpoints use their own cookie/session flow.
  if (AUTH_ENDPOINT_PATTERN.test(req.urlWithParams)) {
    return next(req);
  }

  const accessToken = tokenService.getAccessToken();

  // Do not refresh or retry requests without an access token.
  if (!accessToken) {
    return next(req);
  }

  const authenticatedRequest = req.clone({
    setHeaders: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  return next(authenticatedRequest).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401
      ) {
        return throwError(() => error);
      }

      return refreshService.refreshAccessToken().pipe(
        catchError((refreshError: unknown) => {
          if (
            refreshError instanceof HttpErrorResponse &&
            (refreshError.status === 401 ||
              refreshError.status === 403)
          ) {
            tokenService.clearTokens();
          }

          return throwError(() => refreshError);
        }),

        switchMap((newAccessToken) => {
          const retryRequest = req.clone({
            setHeaders: {
              Authorization: `Bearer ${newAccessToken}`,
            },
          });

          return next(retryRequest);
        })
      );
    })
  );
};
