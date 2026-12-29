import { Injectable, computed, signal } from '@angular/core';

import { AuthResponse } from './auth.model';

@Injectable({
  providedIn: 'root',
})
export class TokenService {
  private readonly accessToken = signal<string | null>(null);

  readonly isAuthenticated = computed(
    () => !!this.accessToken()
  );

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

  clearTokens(): void {
    this.accessToken.set(null);
  }

  hasSession(): boolean {
    return this.isAuthenticated();
  }
}
