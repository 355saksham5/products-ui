import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SITE_CONFIG } from '../config/site.config';

import {
  BillImportPreview,
  ConfirmBillImportRequest,
} from '../models/bill-import.models';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

@Injectable({
  providedIn: 'root',
})
export class BillImportService {
  private readonly http = inject(HttpClient);

  private readonly baseUrl =
    `${SITE_CONFIG.api.baseUrl.replace(/\/+$/, '')}/api/v1/Billing/Import`;

  /**
   * Upload supplier invoice and generate editable preview.
   * No inventory changes are made at this stage.
   */
  createPreview(file: File): Observable<ApiResponse<BillImportPreview>> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.http.post<ApiResponse<BillImportPreview>>(
      `${this.baseUrl}/Preview`,
      formData
    );
  }

  /**
   * Retrieve an existing pending invoice preview.
   */
  getPreview(
    importId: string
  ): Observable<ApiResponse<BillImportPreview>> {
    return this.http.get<ApiResponse<BillImportPreview>>(
      `${this.baseUrl}/Preview/${encodeURIComponent(importId)}`
    );
  }

  /**
   * Confirm reviewed invoice and apply inventory changes.
   * Backend restricts this endpoint to Admin users.
   */
  confirmImport(
    importId: string,
    request: ConfirmBillImportRequest
  ): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(
      `${this.baseUrl}/Confirm/${encodeURIComponent(importId)}`,
      request
    );
  }
}
