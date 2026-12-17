
import {
  Component,
  EventEmitter,
  Input,
  Output,
  PLATFORM_ID,
  inject,
  signal,
} from '@angular/core';

import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';

import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';

import {
  finalize,
  timeout,
  TimeoutError,
} from 'rxjs';

import { SITE_CONFIG } from '../../core/config/site.config';
import { AuthService } from '../../core/auth/auth.service';
import { TokenService } from '../../core/auth/token.service';

import {
  AuthApiResponse,
  ApiResponse,
} from '../../core/auth/auth.model';

// ==========================================
// MODELS
// ==========================================

export interface CustomerRegistration {
  fullName: string;
  mobileNumber: string;
  city: string;
}

export interface OtpVerification {
  mobileNumber: string;
  otp: string;
}

type DialogStep = 'details' | 'otp';

type AuthOperation = 'send' | 'verify';

// ==========================================
// COMPONENT
// ==========================================

@Component({
  selector: 'app-login-dialog',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './login-dialog.html',
  styleUrl: './login-dialog.css',
})
export class LoginDialogComponent {

  // ==========================================
  // DEPENDENCIES
  // ==========================================

  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly tokenService = inject(TokenService);
  private readonly platformId = inject(PLATFORM_ID);

  protected readonly config = SITE_CONFIG;

  // ==========================================
  // INPUTS / OUTPUTS
  // ==========================================

  @Input() isOpen = false;

  @Output() closed = new EventEmitter<void>();

  @Output()
  otpRequested = new EventEmitter<CustomerRegistration>();

  @Output()
  otpSubmitted = new EventEmitter<OtpVerification>();

  @Output()
  authenticated = new EventEmitter<void>();

  // ==========================================
  // REACTIVE UI STATE
  // ==========================================

  protected readonly step = signal<DialogStep>('details');

  protected readonly isSendingOtp = signal(false);

  protected readonly isVerifyingOtp = signal(false);

  protected readonly serverError = signal('');

  // ==========================================
  // REGISTRATION FORM
  // ==========================================

  protected readonly registrationForm = this.fb.group({
    fullName: [
      '',
      [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(100),
        Validators.pattern(
          /^[\p{L}\p{M}][\p{L}\p{M}\s.'-]*$/u
        ),
        this.noWhitespaceValidator(),
      ],
    ],

    mobileNumber: [
      '',
      [
        Validators.required,
        Validators.pattern(/^[6-9]\d{9}$/),
      ],
    ],

    city: [
      '',
      [
        Validators.maxLength(150),
        Validators.pattern(
          /^[\p{L}\p{M}\p{N}\s,.'-]*$/u
        ),
      ],
    ],
  });

  // ==========================================
  // OTP FORM
  // ==========================================

  protected readonly otpForm = this.fb.group({
    otp: [
      '',
      [
        Validators.required,
        Validators.pattern(/^\d{6}$/),
      ],
    ],
  });

  // ==========================================
  // VALIDATORS
  // ==========================================

  private noWhitespaceValidator(): ValidatorFn {
    return (
      control: AbstractControl
    ): ValidationErrors | null => {

      const value = String(control.value ?? '');

      return value.trim().length > 0
        ? null
        : { whitespace: true };
    };
  }

  // ==========================================
  // STEP 1: REQUEST OTP
  // ==========================================

  protected continueWithOtp(): void {

    this.serverError.set('');

    if (this.registrationForm.invalid) {
      this.registrationForm.markAllAsTouched();
      return;
    }

    if (this.isSendingOtp()) {
      return;
    }

    const value = this.registrationForm.getRawValue();

    const registration: CustomerRegistration = {
      fullName: (value.fullName ?? '').trim(),
      mobileNumber: (value.mobileNumber ?? '').trim(),
      city: (value.city ?? '').trim(),
    };

    this.isSendingOtp.set(true);

    this.authService
      .requestOtp(registration.mobileNumber)
      .pipe(
        timeout({ first: 15000 }),

        finalize(() => {
          this.isSendingOtp.set(false);
        })
      )
      .subscribe({
        next: (response: ApiResponse) => {
          this.handleOtpRequestSuccess(
            response,
            registration
          );
        },

        error: (error: unknown) => {
          this.serverError.set(
            this.getApiErrorMessage(error, 'send')
          );
        },
      });
  }

  // ==========================================
  // HANDLE OTP REQUEST SUCCESS
  // ==========================================

  private handleOtpRequestSuccess(
    response: ApiResponse,
    registration: CustomerRegistration
  ): void {

    if (!response?.success) {
      this.serverError.set(
        response?.message ||
        'Unable to send OTP. Please try again.'
      );

      return;
    }

    this.serverError.set('');

    this.otpForm.reset();

    this.step.set('otp');

    this.otpRequested.emit(registration);
  }

  // ==========================================
  // STEP 2: VERIFY OTP
  // ==========================================

  protected verifyOtp(): void {

    this.serverError.set('');

    if (this.otpForm.invalid) {
      this.otpForm.markAllAsTouched();
      return;
    }

    if (this.isVerifyingOtp()) {
      return;
    }

    const registration = this.registrationForm.getRawValue();

    const mobileNumber =
      (registration.mobileNumber ?? '').trim();

    const fullName =
      (registration.fullName ?? '').trim();

    const otp =
      (this.otpForm.controls.otp.value ?? '').trim();

    this.isVerifyingOtp.set(true);

    this.authService
      .verifyOtp({
        mobileNumber,
        name: fullName,
        otp,
        deviceId: this.getDeviceId(),
        deviceName: this.getDeviceName(),
        platform: 'Web',
      })
      .pipe(
        timeout({ first: 15000 }),

        finalize(() => {
          this.isVerifyingOtp.set(false);
        })
      )
      .subscribe({
        next: (response: AuthApiResponse) => {
          this.handleVerificationSuccess(
            response,
            mobileNumber,
            otp
          );
        },

        error: (error: unknown) => {
          this.serverError.set(
            this.getApiErrorMessage(error, 'verify')
          );
        },
      });
  }

  // ==========================================
  // HANDLE VERIFICATION AND SAVE ACCESS TOKEN
  // ==========================================

  private handleVerificationSuccess(
    response: AuthApiResponse,
    mobileNumber: string,
    otp: string
  ): void {

    try {

      // Validate API response.
      if (!response?.success || !response.data) {
        throw new Error(
          response?.message || 'Login verification failed.'
        );
      }

      const authResponse = response.data;

      // Validate the access-token response.
      if (
        !authResponse.accessToken ||
        !authResponse.deviceId ||
        !authResponse.tenantId
      ) {
        throw new Error(
          'The authentication response is incomplete.'
        );
      }

      // Save access token in memory only.
      // Refresh token is managed by the HttpOnly cookie.
      this.tokenService.saveTokens(authResponse);

      // Verify that the access token is available in memory.
      if (
        this.tokenService.getAccessToken() !==
        authResponse.accessToken
      ) {
        throw new Error(
          'Unable to initialize the authenticated session.'
        );
      }

      // Notify parent components.
      this.otpSubmitted.emit({
        mobileNumber,
        otp,
      });

      this.authenticated.emit();

      // Reset and close dialog.
      this.resetDialog();

      this.closed.emit();

    } catch (error: unknown) {

      console.error(
        'Authentication completion failed:',
        error
      );

      this.serverError.set(
        error instanceof Error
          ? error.message
          : 'Your login could not be completed. Please try again.'
      );
    }
  }

  // ==========================================
  // API ERROR HANDLING
  // ==========================================

  private getApiErrorMessage(
    error: unknown,
    operation: AuthOperation
  ): string {

    if (error instanceof TimeoutError) {
      return 'The server is taking too long to respond. Please try again.';
    }

    if (error instanceof HttpErrorResponse) {

      if (error.status === 0) {
        return 'Login service is currently unavailable. Please try again later.';
      }

      const body = error.error;

      const apiMessage = this.extractApiMessage(body);

      const message = apiMessage.toLowerCase();

      if (
        message.includes('unknown tenant') ||
        message.includes('unknown issuer') ||
        message.includes('invalid issuer') ||
        message.includes('issuer not found')
      ) {
        return 'Login service is currently unavailable. Please try again later.';
      }

      switch (error.status) {

        case 400:
          return apiMessage ||
            (operation === 'verify'
              ? 'Invalid or expired OTP. Please try again.'
              : 'Unable to send OTP. Please try again.');

        case 401:
        case 422:
          return operation === 'verify'
            ? 'OTP verification failed. Please try again.'
            : 'Unable to send OTP. Please try again.';

        case 404:
          return 'Authentication service could not be found. Please try again later.';

        case 429:
          return 'Too many attempts. Please wait before trying again.';

        default:
          if (error.status >= 500) {
            return 'Our server is temporarily unavailable. Please try again later.';
          }
      }
    }

    if (error instanceof Error) {
      const message = error.message.toLowerCase();

      if (
        message.includes('unknown tenant') ||
        message.includes('unknown issuer') ||
        message.includes('invalid issuer')
      ) {
        return 'Login service is currently unavailable. Please try again later.';
      }
    }

    return operation === 'send'
      ? 'Unable to send OTP. Please try again.'
      : 'Unable to verify OTP. Please try again.';
  }

  private extractApiMessage(body: unknown): string {

    if (typeof body === 'string') {
      return body;
    }

    if (
      typeof body !== 'object' ||
      body === null ||
      Array.isArray(body)
    ) {
      return '';
    }

    const response = body as Record<string, unknown>;

    return [
      response['message'],
      response['title'],
      response['detail'],
      response['error'],
    ]
      .filter(
        (value): value is string =>
          typeof value === 'string'
      )
      .join(' ');
  }

  // ==========================================
  // DEVICE INFORMATION
  // ==========================================

  private getDeviceId(): string {

    if (!isPlatformBrowser(this.platformId)) {
      return 'server-render';
    }

    const storageKey = 'pt_device_id';

    try {

      let deviceId = localStorage.getItem(storageKey);

      if (!deviceId) {

        deviceId =
          typeof crypto !== 'undefined' &&
          typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `pt-${Date.now()}-${Math.random()
                .toString(36)
                .slice(2)}`;

        localStorage.setItem(storageKey, deviceId);
      }

      return deviceId;

    } catch {
      throw new Error(
        'Browser storage is unavailable. Please enable browser storage and try again.'
      );
    }
  }

  private getDeviceName(): string {

    return isPlatformBrowser(this.platformId)
      ? navigator.userAgent
      : 'Server';
  }

  // ==========================================
  // DIALOG CONTROLS
  // ==========================================

  protected backToDetails(): void {

    this.step.set('details');

    this.otpForm.reset();

    this.serverError.set('');
  }

  protected closeDialog(): void {

    this.resetDialog();

    this.closed.emit();
  }

  protected resetDialog(): void {

    this.step.set('details');

    this.registrationForm.reset();

    this.otpForm.reset();

    this.isSendingOtp.set(false);

    this.isVerifyingOtp.set(false);

    this.serverError.set('');
  }

  // ==========================================
  // FORM ACCESSORS
  // ==========================================

  protected get fullName() {
    return this.registrationForm.controls.fullName;
  }

  protected get mobileNumber() {
    return this.registrationForm.controls.mobileNumber;
  }

  protected get city() {
    return this.registrationForm.controls.city;
  }

  protected get otp() {
    return this.otpForm.controls.otp;
  }
}
