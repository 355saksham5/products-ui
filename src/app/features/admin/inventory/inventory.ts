import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  inject,
} from '@angular/core';

import { HttpErrorResponse } from '@angular/common/http';
import {
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';

import {
  finalize,
  switchMap,
  throwError,
} from 'rxjs';

import {
  Category,
  CategoryService,
} from '../../../core/services/category.service';

import { SITE_CONFIG } from '../../../core/config/site.config';

@Component({
  selector: 'app-admin-inventory',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './inventory.html',
  styleUrl: './inventory.css',
})
export class InventoryComponent implements OnInit, OnDestroy {
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);

  protected readonly config = SITE_CONFIG;

  // ==========================================
  // CATEGORY LIST
  // ==========================================

  protected readonly categories = signal<Category[]>([]);
  protected readonly isLoadingCategories = signal(true);
  protected readonly categoryError = signal('');

  protected readonly failedCategoryImages = signal<Set<string>>(new Set());

  // ==========================================
  // CATEGORY NAVIGATION
  // ==========================================

  protected openCategory(category: Category): void {
    if (!category?.categoryId) {
      console.error('Cannot open category: category ID is missing.');
      return;
    }

    this.router.navigate([
      '/admin/inventory/category',
      category.categoryId,
    ]);
  }

  // ==========================================
  // CATEGORY DIALOG
  // ==========================================

  protected readonly isCategoryDialogOpen = signal(false);
  protected readonly categoryName = signal('');
  protected readonly selectedCategoryImage = signal<File | null>(null);
  protected readonly categoryImagePreview = signal('');

  protected readonly isCreatingCategory = signal(false);
  protected readonly createCategoryError = signal('');
  protected readonly createCategorySuccess = signal('');

  // ==========================================
  // EDIT CATEGORY
  // ==========================================

  protected readonly editingCategory = signal<Category | null>(null);
  protected readonly isEditingCategory = signal(false);
  protected readonly isUpdatingCategory = signal(false);
  protected readonly updateCategoryError = signal('');
  protected readonly updateCategorySuccess = signal('');

  // ==========================================
  // DELETE CATEGORY
  // ==========================================

  protected readonly deletingCategory = signal<Category | null>(null);
  protected readonly isDeleteDialogOpen = signal(false);
  protected readonly isDeletingCategory = signal(false);
  protected readonly deleteCategoryError = signal('');

  // ==========================================
  // UPLOAD BILL DIALOG
  // ==========================================

  protected readonly isUploadDialogOpen = signal(false);
  protected readonly selectedFile = signal<File | null>(null);

  // ==========================================
  // LIFECYCLE
  // ==========================================

  ngOnInit(): void {
    this.loadCategories();
  }

  ngOnDestroy(): void {
    this.clearCategoryImagePreview();
  }

  // ==========================================
  // LOAD CATEGORIES
  // ==========================================

  private loadCategories(): void {
    this.isLoadingCategories.set(true);
    this.categoryError.set('');

    this.categoryService.getCategories()
      .pipe(
        finalize(() => {
          this.isLoadingCategories.set(false);
        })
      )
      .subscribe({
        next: (response) => {
          this.categories.set(response ?? []);
          this.failedCategoryImages.set(new Set());
        },
        error: (error: unknown) => {
          console.error('Failed to load ERP categories:', error);

          this.categoryError.set(
            this.getErrorMessage(
              error,
              'Unable to load categories. Please check the ERP API connection.'
            )
          );
        },
      });
  }

  // ==========================================
  // CATEGORY IMAGE URL
  // ==========================================

  protected getCategoryImageUrl(imagePath: string | null): string {
    if (!imagePath) {
      return '';
    }

    if (/^https?:\/\//i.test(imagePath)) {
      return imagePath;
    }

    const baseUrl = SITE_CONFIG.api.baseUrl.replace(/\/+$/, '');
    const normalizedPath = imagePath.startsWith('/')
      ? imagePath
      : `/${imagePath}`;

    return `${baseUrl}${normalizedPath}`;
  }

  protected onCategoryImageError(categoryId: string): void {
    this.failedCategoryImages.update((current) => {
      const updated = new Set(current);
      updated.add(categoryId);
      return updated;
    });
  }

  // ==========================================
  // CREATE CATEGORY DIALOG
  // ==========================================

  protected openCategoryDialog(): void {
    this.resetCategoryForm();
    this.isEditingCategory.set(false);
    this.editingCategory.set(null);
    this.isCategoryDialogOpen.set(true);
  }

  protected closeCategoryDialog(): void {
    if (this.isCreatingCategory() || this.isUpdatingCategory()) {
      return;
    }

    this.isCategoryDialogOpen.set(false);
    this.resetCategoryForm();
  }

  // ==========================================
  // EDIT CATEGORY DIALOG
  // ==========================================

  protected openEditCategoryDialog(category: Category): void {
    if (this.isCreatingCategory() || this.isUpdatingCategory()) {
      return;
    }

    this.resetCategoryForm();

    this.editingCategory.set(category);
    this.isEditingCategory.set(true);
    this.categoryName.set(category.name);

    this.updateCategoryError.set('');
    this.updateCategorySuccess.set('');

    this.isCategoryDialogOpen.set(true);
  }

  // ==========================================
  // CATEGORY NAME
  // ==========================================

  protected onCategoryNameChange(value: string): void {
    this.categoryName.set(value);
    this.createCategoryError.set('');
    this.updateCategoryError.set('');
    this.createCategorySuccess.set('');
    this.updateCategorySuccess.set('');
  }

  // ==========================================
  // CATEGORY IMAGE SELECTION
  // ==========================================

  protected onCategoryImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.createCategoryError.set('');
    this.updateCategoryError.set('');

    if (!file) {
      this.clearCategoryImagePreview();
      this.selectedCategoryImage.set(null);
      return;
    }

    const allowedTypes = [
      'image/png',
      'image/jpeg',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      this.setImageSelectionError(
        'Please select a PNG, JPG or WEBP image.'
      );

      input.value = '';
      this.clearCategoryImagePreview();
      this.selectedCategoryImage.set(null);
      return;
    }

    const maxSize = 5 * 1024 * 1024;

    if (file.size > maxSize) {
      this.setImageSelectionError(
        'Image size must be less than 5 MB.'
      );

      input.value = '';
      this.clearCategoryImagePreview();
      this.selectedCategoryImage.set(null);
      return;
    }

    this.clearCategoryImagePreview();

    this.selectedCategoryImage.set(file);
    this.categoryImagePreview.set(URL.createObjectURL(file));
  }

  private setImageSelectionError(message: string): void {
    if (this.isEditingCategory()) {
      this.updateCategoryError.set(message);
    } else {
      this.createCategoryError.set(message);
    }
  }

  // ==========================================
  // CREATE CATEGORY
  // ==========================================

  protected createCategory(): void {
    const name = this.categoryName().trim();
    const image = this.selectedCategoryImage();

    this.createCategoryError.set('');
    this.createCategorySuccess.set('');

    if (name.length < 2 || name.length > 150) {
      this.createCategoryError.set(
        'Category name must be between 2 and 150 characters.'
      );
      return;
    }

    if (this.isCreatingCategory()) {
      return;
    }

    this.isCreatingCategory.set(true);

    const createCategoryRequest$ = image
      ? this.categoryService.uploadCategoryImage(image).pipe(
          switchMap((uploadResponse) => {
            if (!uploadResponse?.success || !uploadResponse.imagePath) {
              return throwError(
                () => new Error(
                  uploadResponse?.message || 'Image upload failed.'
                )
              );
            }

            return this.categoryService.createCategory(
              name,
              uploadResponse.imagePath
            );
          })
        )
      : this.categoryService.createCategory(name, null);

    createCategoryRequest$
      .pipe(
        finalize(() => {
          this.isCreatingCategory.set(false);
        })
      )
      .subscribe({
        next: () => {
          this.createCategorySuccess.set(
            'Category created successfully.'
          );

          this.isCategoryDialogOpen.set(false);
          this.resetCategoryForm();
          this.loadCategories();
        },
        error: (error: unknown) => {
          console.error('Failed to create ERP category:', error);

          this.createCategoryError.set(
            this.getErrorMessage(
              error,
              'Unable to create category. Please try again.'
            )
          );
        },
      });
  }

  // ==========================================
  // UPDATE CATEGORY
  // ==========================================

  protected updateCategory(): void {
    const category = this.editingCategory();
    const name = this.categoryName().trim();
    const image = this.selectedCategoryImage();

    this.updateCategoryError.set('');
    this.updateCategorySuccess.set('');

    if (!category) {
      this.updateCategoryError.set(
        'No category selected for updating.'
      );
      return;
    }

    if (name.length < 2 || name.length > 150) {
      this.updateCategoryError.set(
        'Category name must be between 2 and 150 characters.'
      );
      return;
    }

    if (!category.rowVersion) {
      this.updateCategoryError.set(
        'Category version is missing. Please refresh the page and try again.'
      );
      return;
    }

    if (this.isUpdatingCategory()) {
      return;
    }

    this.isUpdatingCategory.set(true);

    const updateRequest$ = image
      ? this.categoryService.uploadCategoryImage(image).pipe(
          switchMap((uploadResponse) => {
            if (!uploadResponse?.success || !uploadResponse.imagePath) {
              return throwError(
                () => new Error(
                  uploadResponse?.message || 'Image upload failed.'
                )
              );
            }

            return this.categoryService.updateCategory(
              category.name,
              {
                name,
                imagePath: uploadResponse.imagePath,
                isActive: category.isActive ?? true,
                rowVersion: category.rowVersion!,
              }
            );
          })
        )
      : this.categoryService.updateCategory(
          category.name,
          {
            name,
            imagePath: category.imagePath,
            isActive: category.isActive ?? true,
            rowVersion: category.rowVersion,
          }
        );

    updateRequest$
      .pipe(
        finalize(() => {
          this.isUpdatingCategory.set(false);
        })
      )
      .subscribe({
        next: () => {
          this.updateCategorySuccess.set(
            'Category updated successfully.'
          );

          this.isCategoryDialogOpen.set(false);
          this.resetCategoryForm();
          this.editingCategory.set(null);
          this.isEditingCategory.set(false);

          this.loadCategories();
        },
        error: (error: unknown) => {
          console.error('Failed to update category:', error);

          this.updateCategoryError.set(
            this.getErrorMessage(
              error,
              'Unable to update category. Please try again.'
            )
          );
        },
      });
  }

  // ==========================================
  // DELETE CATEGORY
  // ==========================================

  protected openDeleteCategoryDialog(category: Category): void {
    this.deleteCategoryError.set('');
    this.deletingCategory.set(category);
    this.isDeleteDialogOpen.set(true);
  }

  protected closeDeleteCategoryDialog(): void {
    if (this.isDeletingCategory()) {
      return;
    }

    this.isDeleteDialogOpen.set(false);
    this.deletingCategory.set(null);
    this.deleteCategoryError.set('');
  }

  protected confirmDeleteCategory(): void {
    const category = this.deletingCategory();

    this.deleteCategoryError.set('');

    if (!category) {
      this.deleteCategoryError.set(
        'No category selected for deletion.'
      );
      return;
    }

    if ((category.productCount ?? 0) > 0) {
      this.deleteCategoryError.set(
        `This category contains ${category.productCount} product(s) and cannot be deleted.`
      );
      return;
    }

    if (!category.rowVersion) {
      this.deleteCategoryError.set(
        'Category version is missing. Please refresh the page and try again.'
      );
      return;
    }

    if (this.isDeletingCategory()) {
      return;
    }

    this.isDeletingCategory.set(true);

    this.categoryService.deleteCategory(
      category.name,
      category.rowVersion
    )
      .pipe(
        finalize(() => {
          this.isDeletingCategory.set(false);
        })
      )
      .subscribe({
        next: () => {
          this.isDeleteDialogOpen.set(false);
          this.deletingCategory.set(null);
          this.deleteCategoryError.set('');

          this.loadCategories();
        },
        error: (error: unknown) => {
          console.error('Failed to delete category:', error);

          this.deleteCategoryError.set(
            this.getErrorMessage(
              error,
              'Unable to delete category. Please try again.'
            )
          );
        },
      });
  }

  // ==========================================
  // ERROR HANDLING
  // ==========================================

  private getErrorMessage(
    error: unknown,
    fallback: string
  ): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Unable to connect to the ERP server. Please try again.';
      }

      const body = error.error;

      if (typeof body === 'string' && body.trim()) {
        return body;
      }

      if (body && typeof body === 'object') {
        return (
          body.message ||
          body.detail ||
          body.title ||
          fallback
        );
      }

      if (error.status === 409) {
        return 'This category has changed or cannot be deleted. Refresh the categories and try again.';
      }

      return fallback;
    }

    if (error instanceof Error) {
      return error.message;
    }

    return fallback;
  }

  // ==========================================
  // RESET CATEGORY FORM
  // ==========================================

  private resetCategoryForm(): void {
    this.categoryName.set('');
    this.selectedCategoryImage.set(null);

    this.clearCategoryImagePreview();

    this.createCategoryError.set('');
    this.updateCategoryError.set('');
  }

  // ==========================================
  // IMAGE PREVIEW CLEANUP
  // ==========================================

  private clearCategoryImagePreview(): void {
    const preview = this.categoryImagePreview();

    if (preview.startsWith('blob:')) {
      URL.revokeObjectURL(preview);
    }

    this.categoryImagePreview.set('');
  }

  // ==========================================
  // UPLOAD BILL DIALOG
  // ==========================================

  protected openUploadDialog(): void {
    this.selectedFile.set(null);
    this.isUploadDialogOpen.set(true);
  }

  protected closeUploadDialog(): void {
    this.selectedFile.set(null);
    this.isUploadDialogOpen.set(false);
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;

    this.selectedFile.set(
      input.files?.[0] ?? null
    );
  }

  protected finishSelection(): void {
    this.closeUploadDialog();
  }
}
