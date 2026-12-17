
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SITE_CONFIG } from '../config/site.config';

// ==========================================
// PRODUCT REQUEST / RESPONSE MODELS
// ==========================================

export interface CreateProductRequest {
  name: string;
  defaultMetric: string;
  possibleMetrics: string[];
  imagePath: string | null;
  reorderQuantity: number;
  isActive: boolean;
}

export interface CreatedProduct {
  productId: string;
  name: string;
  defaultMetric: number;
  possibleMetrics: number[];
  imagePath: string | null;
  reorderQuantity: number;
  tenantId: string;
  categoryId: string;
  productSaleTillDate: number;
  isActive: boolean;
  rowVersion: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

// ==========================================
// SERVICE
// ==========================================

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${SITE_CONFIG.api.baseUrl.replace(/\/+$/, '')}${SITE_CONFIG.api.categories.replace(/\/Category\/?$/, '')}`;

  /**
   * Creates a product inside the specified category.
   *
   * Product ID and Tenant ID are generated/resolved
   * by the backend.
   */
  createProduct(
    categoryId: string,
    request: CreateProductRequest
  ): Observable<ApiResponse<CreatedProduct>> {
    const encodedCategoryId = encodeURIComponent(categoryId);

    return this.http.post<ApiResponse<CreatedProduct>>(
      `${this.apiUrl}/Category/${encodedCategoryId}/Products`,
      request
    );
  }
}
