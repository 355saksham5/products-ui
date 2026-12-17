import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SITE_CONFIG } from '../config/site.config';

// ==========================================
// PRODUCT INVENTORY MODELS
// ==========================================

export interface ProductMargins {
  marginAdmin: number | null;
  marginSalesman: number | null;
  marginDiamondRetailer: number | null;
  marginGoldRetailer: number | null;
  marginSilverRetailer: number | null;
  marginCustomer: number | null;
  rowVersion: string | null;
}

export interface ProductInventory {
  productId: string;
  name: string;
  imagePath: string | null;
  defaultMetric: string;
  reorderQuantity: number;
  productSaleTillDate: number;
  availableQuantity: number;
  mrp: number | null;
  costPrice: number | null;
  isActive: boolean;
  rowVersion: string;
  margins: ProductMargins;
}

export interface ProductBatchInventory {
  batchId: string;
  expiryDate: string | null;
  purchaseDate: string;
  weight: number;
  mrp: number;
  costPrice: number;
  availableQuantity: number;
  rowVersion: string;
}

// ==========================================
// SERVICE
// ==========================================

@Injectable({
  providedIn: 'root',
})
export class ProductInventoryService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${SITE_CONFIG.api.baseUrl.replace(/\/+$/, '')}${SITE_CONFIG.api.categories.replace(/\/Category\/?$/, '')}`;

  // ==========================================
  // CATEGORY INVENTORY
  // ==========================================

  /**
   * Retrieves products belonging to a category.
   *
   * Available quantity is aggregated across batches.
   * MRP and cost price come from the oldest purchased batch.
   */
  getCategoryInventory(
    categoryId: string
  ): Observable<ProductInventory[]> {
    const encodedCategoryId = encodeURIComponent(categoryId);

    return this.http.get<ProductInventory[]>(
      `${this.apiUrl}/Category/${encodedCategoryId}/Inventory`
    );
  }

  // ==========================================
  // PRODUCT BATCH DETAILS
  // ==========================================

  /**
   * Retrieves all batches belonging to a product.
   */
  getProductBatches(
    productId: string
  ): Observable<ProductBatchInventory[]> {
    const encodedProductId = encodeURIComponent(productId);

    return this.http.get<ProductBatchInventory[]>(
      `${this.apiUrl}/${encodedProductId}/Batches`
    );
  }
}
