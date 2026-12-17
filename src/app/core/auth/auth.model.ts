export interface ApiResponse<T = never> {
  success: boolean;
  message: string;
  data?: T;
}

export interface RequestOtpRequest {
  tenantId: string;
  mobileNumber: string;
}

export interface VerifyOtpRequest {
  tenantId: string;
  mobileNumber: string;
  name: string;
  otp: string;
  deviceId: string;
  deviceName: string;
  platform: string;
}

/**
 * Access-token payload returned after successful
 * OTP verification or session refresh.
 *
 * Refresh token is stored in an HttpOnly cookie
 * and is intentionally not exposed to Angular.
 */
export interface AuthResponse {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  deviceId: string;
  tenantId: string;
}

/**
 * Standard API response for authentication operations.
 */
export type AuthApiResponse = ApiResponse<AuthResponse>;
