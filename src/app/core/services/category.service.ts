
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SITE_CONFIG } from '../config/site.config';

export interface Category {
  categoryId: string;
  tenantId: string;
  name: string;
  imagePath: string | null;
  productCount: number | null;
  isActive: boolean | null;
  rowVersion: string | null;
}

export interface CategoryImageUploadResponse {
  success: boolean;
  message: string;
  imagePath: string;
}

export interface UpdateCategoryRequest {
  name: string;
  imagePath: string | null;
  isActive: boolean;
  rowVersion: string;
}

export interface DeleteCategoryRequest {
  rowVersion: string;
}

@Injectable({
  providedIn: 'root',
})
export class CategoryService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    `${SITE_CONFIG.api.baseUrl.replace(/\/+$/, '')}${SITE_CONFIG.api.categories}`;

  /**
   * Retrieves all active categories for the current tenant.
   */
  getCategories(): Observable<Category[]> {
    return this.http.get<Category[]>(this.apiUrl);
  }

  /**
   * Uploads an actual category image to the backend.
   */
  uploadCategoryImage(
    image: File
  ): Observable<CategoryImageUploadResponse> {
    const formData = new FormData();

    formData.append('image', image, image.name);

    return this.http.post<CategoryImageUploadResponse>(
      `${this.apiUrl}/UploadImage`,
      formData
    );
  }

  /**
   * Creates a category using the uploaded image path.
   */
  createCategory(
    name: string,
    imagePath: string | null
  ): Observable<Category> {
    return this.http.post<Category>(
      this.apiUrl,
      {
        name: name.trim(),
        imagePath,
      }
    );
  }

  /**
   * Updates a category.
   * The existing category name is used to identify the record.
   */
  updateCategory(
    originalCategoryName: string,
    request: UpdateCategoryRequest
  ): Observable<void> {
    const encodedName = encodeURIComponent(originalCategoryName);

    return this.http.put<void>(
      `${this.apiUrl}/${encodedName}`,
      {
        name: request.name.trim(),
        imagePath: request.imagePath,
        isActive: request.isActive,
        rowVersion: request.rowVersion,
      }
    );
  }

  /**
   * Soft-deletes a category.
   * Backend prevents deletion if products exist.
   */
  deleteCategory(
    categoryName: string,
    rowVersion: string
  ): Observable<void> {
    const encodedName = encodeURIComponent(categoryName);

    return this.http.delete<void>(
      `${this.apiUrl}/${encodedName}`,
      {
        body: {
          rowVersion,
        } satisfies DeleteCategoryRequest,
      }
    );
  }
}
