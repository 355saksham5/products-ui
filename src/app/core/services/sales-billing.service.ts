
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';

import { SITE_CONFIG } from '../config/site.config';
import {
  CreateSalesBillRequest,
  SalesBillResponse,
  SalesInvoicePrint,
  SalesBillingApiResponse,
  VoiceBillInterpretationRequest,
  VoiceBillInterpretationResult,
  VoiceBillMatchingRequest,
  VoiceBillMatchingResult,
} from '../models/sales-billing.models';

interface PagedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface TenantCustomer {
  id: string;
  tenantId: string;
  userId: string;
  userType: number;
  totalCreditAmount: number;
}

export interface UserDetails {
  mobNo: string;
  name: string;
  location: string;
}

export interface CustomerDisplay {
  id: string;
  mobileNumber: string;
  name: string;
  location: string;
  userType: number;
  totalCreditAmount: number;
}

export interface TenantInfo {
  name: string;
}

@Injectable({ providedIn: 'root' })
export class SalesBillingService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = SITE_CONFIG.api.baseUrl.replace(/\/+$/, '');
  private readonly billingUrl = `${this.apiBaseUrl}/api/v1/Billing/sales`;
  private readonly voiceInterpretUrl = `${this.apiBaseUrl}/api/v1/Billing/voice-interpret`;
  private readonly voiceMatchUrl = `${this.apiBaseUrl}/api/v1/Billing/voice-match`;
  private readonly tenantUrl = `${this.apiBaseUrl}/api/v1/Tenant`;
  private readonly userUrl = `${this.apiBaseUrl}/api/v1/User`;

  createBill(
    request: CreateSalesBillRequest
  ): Observable<SalesBillingApiResponse<SalesBillResponse>> {
    return this.http.post<SalesBillingApiResponse<SalesBillResponse>>(
      this.billingUrl,
      request
    );
  }

  getBill(id: string): Observable<SalesBillingApiResponse<SalesBillResponse>> {
    return this.http.get<SalesBillingApiResponse<SalesBillResponse>>(
      `${this.billingUrl}/${encodeURIComponent(id)}`
    );
  }

  getInvoiceForPrint(
    id: string
  ): Observable<SalesBillingApiResponse<SalesInvoicePrint>> {
    return this.http.get<SalesBillingApiResponse<SalesInvoicePrint>>(
      `${this.billingUrl}/${encodeURIComponent(id)}/print`
    );
  }

  interpretVoiceBill(
    request: VoiceBillInterpretationRequest
  ): Observable<SalesBillingApiResponse<VoiceBillInterpretationResult>> {
    return this.http.post<SalesBillingApiResponse<VoiceBillInterpretationResult>>(
      this.voiceInterpretUrl,
      request
    );
  }

  matchVoiceBill(
    request: VoiceBillMatchingRequest
  ): Observable<SalesBillingApiResponse<VoiceBillMatchingResult>> {
    return this.http.post<SalesBillingApiResponse<VoiceBillMatchingResult>>(
      this.voiceMatchUrl,
      request
    );
  }

  getTenantInfo(): Observable<TenantInfo> {
    return this.http.get<TenantInfo>(`${this.tenantUrl}/tenantInfo`);
  }

  getCustomers(page = 1, pageSize = 100): Observable<CustomerDisplay[]> {
    const params = new HttpParams()
      .set('page', page)
      .set('pageSize', pageSize);

    return this.http
      .get<PagedResponse<TenantCustomer>>(`${this.tenantUrl}/user/all`, {
        params,
      })
      .pipe(
        switchMap(response => {
          const tenantUsers = response?.items ?? [];

          if (!tenantUsers.length) {
            return of([] as CustomerDisplay[]);
          }

          const requests = tenantUsers.map(customer =>
            this.http
              .get<UserDetails>(
                `${this.userUrl}/${encodeURIComponent(customer.userId)}`
              )
              .pipe(
                catchError(error => {
                  console.warn(
                    `Unable to load details for user ${customer.userId}.`,
                    error
                  );

                  return of({
                    mobNo: customer.userId,
                    name: customer.userId,
                    location: '',
                  });
                }),
                map(user => ({
                  id: customer.id,
                  mobileNumber: user.mobNo || customer.userId,
                  name: user.name || customer.userId,
                  location: user.location || '',
                  userType: customer.userType,
                  totalCreditAmount: customer.totalCreditAmount,
                }))
              )
          );

          return forkJoin(requests);
        }),
        map(customers =>
          customers.sort((a, b) => a.name.localeCompare(b.name))
        )
      );
  }
}
