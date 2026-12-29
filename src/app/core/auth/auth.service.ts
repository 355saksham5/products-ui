
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { TenantContextService } from '../tenant/tenant-context.service';

import {
  ApiResponse,
  AuthApiResponse,
  RequestOtpRequest,
  VerifyOtpRequest,
} from './auth.model';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tenantContext = inject(TenantContextService);

  private get baseUrl(): string {
    return this.tenantContext
      .getCurrentTenant()
      .apiBaseUrl
      .replace(/\/+$/, '');
  }

  /**
   * Request OTP for the supplied mobile number.
   */
  requestOtp(mobileNumber: string): Observable<ApiResponse> {
    const tenant = this.tenantContext.getCurrentTenant();

    const request: RequestOtpRequest = {
      tenantId: tenant.tenantId,
      mobileNumber: mobileNumber.trim(),
    };

    return this.http.post<ApiResponse>(
      `${this.baseUrl}/api/v1/Auth/request-otp`,
      request
    );
  }

  /**
   * Verify OTP and create an authenticated session.
   * The backend sets the HttpOnly refresh-token cookie.
   */
  verifyOtp(
    data: Omit<VerifyOtpRequest, 'tenantId'>
  ): Observable<AuthApiResponse> {
    const tenant = this.tenantContext.getCurrentTenant();

    const request: VerifyOtpRequest = {
      ...data,
      tenantId: tenant.tenantId,
    };

    return this.http.post<AuthApiResponse>(
      `${this.baseUrl}/api/v1/Auth/verify-otp`,
      request,
      {
        withCredentials: true,
      }
    );
  }

  /**
   * Refresh the access token using the HttpOnly cookie.
   * The refresh token is never exposed to Angular.
   */
  refreshToken(): Observable<AuthApiResponse> {
    const tenant = this.tenantContext.getCurrentTenant();

    return this.http.post<AuthApiResponse>(
      `${this.baseUrl}/api/v1/Auth/refresh`,
      {
        tenantId: tenant.tenantId,
      },
      {
        withCredentials: true,
      }
    );
  }

  /**
   * Restore an existing session during application startup.
   */
  restoreSession(): Observable<AuthApiResponse> {
    return this.refreshToken();
  }

  /**
   * Clear the refresh-token cookie on the backend.
   */
  logout(): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(
      `${this.baseUrl}/api/v1/Auth/logout`,
      {},
      {
        withCredentials: true,
      }
    );
  }
}
