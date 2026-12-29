import { Injectable, inject } from '@angular/core';

import {
  Observable,
  catchError,
  finalize,
  map,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';

import { AuthService } from './auth.service';
import { TokenService } from './token.service';

@Injectable({
  providedIn: 'root',
})
export class TokenRefreshService {
  private readonly authService = inject(AuthService);
  private readonly tokenService = inject(TokenService);

  private refreshInProgress$: Observable<string> | null = null;

  /**
   * Refreshes the access token using the backend-managed
   * HttpOnly refresh-token cookie.
   *
   * Concurrent requests share the same refresh operation
   * to prevent multiple refresh-token rotations.
   */
  refreshAccessToken(): Observable<string> {
    if (this.refreshInProgress$) {
      return this.refreshInProgress$;
    }

    const refreshRequest$ = this.authService.refreshToken().pipe(
      map((response) => {
        if (
          !response.success ||
          !response.data?.accessToken
        ) {
          throw new Error(
            response.message ||
              'Unable to refresh authentication session.'
          );
        }

        return response.data.accessToken;
      }),

      tap((accessToken) => {
        this.tokenService.setAccessToken(accessToken);
      }),

      catchError((error: unknown) => {
        return throwError(() => error);
      }),

      finalize(() => {
        this.refreshInProgress$ = null;
      }),

      shareReplay({
        bufferSize: 1,
        refCount: false,
      })
    );

    this.refreshInProgress$ = refreshRequest$;

    return refreshRequest$;
  }
}
