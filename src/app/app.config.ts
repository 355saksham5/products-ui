import {
  ApplicationConfig,
  PLATFORM_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';

import { isPlatformBrowser } from '@angular/common';
import { provideRouter } from '@angular/router';

import {
  provideHttpClient,
  withFetch,
  withInterceptors,
} from '@angular/common/http';

import { provideClientHydration } from '@angular/platform-browser';

import { HttpErrorResponse } from '@angular/common/http';
import { catchError, firstValueFrom, map, of } from 'rxjs';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { TokenRefreshService } from './core/auth/token-refresh.service';
import { TokenService } from './core/auth/token.service';

function initializeAuthentication(): Promise<void> {
  const platformId = inject(PLATFORM_ID);
  const tokenRefreshService = inject(TokenRefreshService);
  const tokenService = inject(TokenService);

  // Authentication restoration is only required in the browser.
  if (!isPlatformBrowser(platformId)) {
    return Promise.resolve();
  }

  return firstValueFrom(
    tokenRefreshService.refreshAccessToken().pipe(
      map(() => undefined),

      catchError((error: unknown) => {
        // Clear the session when the refresh cookie is invalid
        // or the user is not authorized.
        if (
          error instanceof HttpErrorResponse &&
          (error.status === 401 || error.status === 403)
        ) {
          tokenService.clearTokens();
        }

        // A failed refresh must not prevent the application
        // from starting.
        return of(undefined);
      })
    )
  );
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),

    provideRouter(routes),

    provideHttpClient(
      withFetch(),
      withInterceptors([authInterceptor])
    ),

    provideClientHydration(),

    provideAppInitializer(initializeAuthentication),
  ],
};
