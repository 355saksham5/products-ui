import { Injectable, inject } from '@angular/core';

import { TokenService } from './token.service';

type JwtClaims = Record<string, unknown>;

@Injectable({
  providedIn: 'root',
})
export class AuthorizationService {
  private readonly tokenService = inject(TokenService);

  /**
   * Checks whether the currently authenticated user
   * has the specified role.
   */
  hasRole(requiredRole: string): boolean {
    if (!requiredRole?.trim()) {
      return false;
    }

    const claims = this.getTokenClaims();

    if (!claims) {
      return false;
    }

    const roleClaim =
      claims['role'] ??
      claims['roles'] ??
      claims[
        'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'
      ];

    const roles: unknown[] = Array.isArray(roleClaim)
      ? roleClaim
      : typeof roleClaim === 'string'
        ? [roleClaim]
        : [];

    return roles.some(
      (role) =>
        typeof role === 'string' &&
        role.trim().toLowerCase() ===
          requiredRole.trim().toLowerCase()
    );
  }

  /**
   * Returns the authenticated user's first name from JWT claims.
   */
  getFirstName(): string | null {
    const claims = this.getTokenClaims();

    if (!claims) {
      return null;
    }

    // Prefer an explicitly provided first-name claim.
    const firstName =
      this.getClaimString(claims, [
        'firstName',
        'first_name',
        'given_name',
        'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname',
      ]);

    if (firstName) {
      return firstName.split(/\s+/)[0] || null;
    }

    // Fall back to the full-name claim.
    const fullName = this.getClaimString(claims, [
      'name',
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name',
      'unique_name',
    ]);

    return fullName?.split(/\s+/)[0] || null;
  }

  /**
   * Checks whether the current user is an administrator.
   */
  isAdmin(): boolean {
    return this.hasRole('Admin');
  }

  /**
   * Decodes the current access token's JWT payload.
   */
  private getTokenClaims(): JwtClaims | null {
    const token = this.tokenService.getAccessToken();

    if (!token) {
      return null;
    }

    try {
      const payload = token.split('.')[1];

      if (!payload) {
        return null;
      }

      const normalizedPayload = payload
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      const paddedPayload = normalizedPayload.padEnd(
        normalizedPayload.length +
          (4 - (normalizedPayload.length % 4)) % 4,
        '='
      );

      const binaryPayload = atob(paddedPayload);

      const bytes = Uint8Array.from(
        binaryPayload,
        (character) => character.charCodeAt(0)
      );

      const decodedPayload = new TextDecoder().decode(bytes);
      const claims: unknown = JSON.parse(decodedPayload);

      if (
        !claims ||
        typeof claims !== 'object' ||
        Array.isArray(claims)
      ) {
        return null;
      }

      return claims as JwtClaims;
    } catch {
      return null;
    }
  }

  /**
   * Returns the first non-empty string from the supplied claims.
   */
  private getClaimString(
    claims: JwtClaims,
    claimNames: string[]
  ): string | null {
    for (const claimName of claimNames) {
      const value = claims[claimName];

      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }

    return null;
  }
}
