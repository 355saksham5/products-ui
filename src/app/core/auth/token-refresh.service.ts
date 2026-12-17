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
   * Refreshes the access token.
   *
   * Concurrent requests share the same refresh operation,
   * preventing multiple refresh-token rotations.
   */
  refreshAccessToken(): Observable<string> {
    if (this.refreshInProgress$) {
      return this.refreshInProgress$;
    }

    this.refreshInProgress$ = this.authService.refreshToken().pipe(
      map((response) => {
        if (
          !response.success ||
          !response.data?.accessToken
        ) {
          throw new Error(
            response.message || 'Unable to refresh authentication session.'
          );
        }

        return response.data.accessToken;
      }),

      tap((accessToken) => {
        this.tokenService.setAccessToken(accessToken);
      }),

      finalize(() => {
        this.refreshInProgress$ = null;
      }),

      shareReplay({
        bufferSize: 1,
        refCount: false,
      })
    );

    return this.refreshInProgress$;
  }
}
