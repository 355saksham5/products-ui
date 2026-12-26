import { Injectable, computed, signal } from '@angular/core';

import { AuthResponse } from './auth.model';

@Injectable({
  providedIn: 'root',
})
export class TokenService {
  /**
   * Access tokens are intentionally stored only in memory.
   * They are never persisted in localStorage or sessionStorage.
   *
   * Signal keeps authentication-dependent UI reactive.
   */
  private readonly accessToken = signal<string | null>(null);

  /**
   * Reactive authentication state for components.
   */
  readonly isAuthenticated = computed(
    () => !!this.accessToken()
  );

  /**
   * Saves the access token received after OTP verification
   * or automatic token refresh.
   *
   * The refresh token is deliberately not accepted or stored here.
   */
  saveTokens(response: Pick<AuthResponse, 'accessToken'>): void {
    this.setAccessToken(response.accessToken);
  }

  setAccessToken(token: string): void {
    if (!token || !token.trim()) {
      throw new Error('A valid access token is required.');
    }

    this.accessToken.set(token);
  }

  getAccessToken(): string | null {
    return this.accessToken();
  }

  /**
   * Refresh tokens are stored in an HttpOnly cookie by the backend.
   * Angular must never read them through JavaScript.
   */
  clearTokens(): void {
    this.accessToken.set(null);
  }

  /**
   * Indicates whether an access token is currently available
   * in application memory.
   */
  hasSession(): boolean {
    return this.isAuthenticated();
  }
}
