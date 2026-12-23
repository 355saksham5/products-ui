import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SITE_CONFIG } from '../config/site.config';

// ==========================================
// API RESPONSE
// ==========================================

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

// ==========================================
// CREATE PRODUCT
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

// ==========================================
// UPDATE PRODUCT
// ==========================================

export interface UpdateProductRequest {
  name: string;
  defaultMetric: string;
  possibleMetrics: string[];
  imagePath: string | null;
  reorderQuantity: number;
  isActive: boolean;
  rowVersion: string;
}

// ==========================================
// UPDATE MARGINS
// ==========================================

export interface UpdateProductMarginsRequest {
  marginAdmin: number | null;
  marginSalesman: number | null;
  marginDiamondRetailer: number | null;
  marginGoldRetailer: number | null;
  marginSilverRetailer: number | null;
  marginCustomer: number | null;
  rowVersion: string | null;
}

// ==========================================
// UPDATE BATCHES
// ==========================================

export interface UpdateProductBatchRequest {
  batchId: string | null;
  expiryDate: string | null;
  purchaseDate: string;
  weight: number;
  mrp: number;
  costPrice: number;
  availableQuantity: number;
  rowVersion: string | null;
  stockRowVersion: string | null;
}

// ==========================================
// COMPLETE INVENTORY UPDATE
// ==========================================

export interface UpdateProductInventoryRequest {
  product: UpdateProductRequest;
  margins: UpdateProductMarginsRequest;
  batches: UpdateProductBatchRequest[];
}

// ==========================================
// DELETE PRODUCT
// ==========================================

export interface DeleteProductRequest {
  rowVersion: string;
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

  // ==========================================
  // CREATE PRODUCT
  // ==========================================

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

  // ==========================================
  // UPDATE PRODUCT + MARGINS + BATCHES
  // ==========================================

  updateProductInventory(
    productId: string,
    request: UpdateProductInventoryRequest
  ): Observable<void> {
    const encodedProductId = encodeURIComponent(productId);

    return this.http.put<void>(
      `${this.apiUrl}/${encodedProductId}/Inventory`,
      request
    );
  }

  // ==========================================
  // DELETE PRODUCT
  // ==========================================

  deleteProduct(
    productId: string,
    request: DeleteProductRequest
  ): Observable<void> {
    const encodedProductId = encodeURIComponent(productId);

    return this.http.delete<void>(
      `${this.apiUrl}/${encodedProductId}`,
      {
        body: request,
      }
    );
  }
}
