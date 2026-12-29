import {
  Component,
  HostListener,
  OnInit,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';

import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, finalize, forkJoin, takeUntil } from 'rxjs';

import {
  Category,
  CategoryService,
} from '../../../core/services/category.service';

import {
  ProductInventory,
  ProductBatchInventory,
  ProductInventoryService,
} from '../../../core/services/product-inventory.service';

import {
  CreateProductRequest,
  DeleteProductRequest,
  ProductService,
  ProductUnitConversion,
  UpdateProductInventoryRequest,
} from '../../../core/services/product.service';

import { SITE_CONFIG } from '../../../core/config/site.config';

type ProductStatusFilter = 'all' | 'active' | 'inactive';
type StockFilter = 'all' | 'low' | 'available';
type StatisticsRange = '7' | '30' | '90';

type InventoryColumnKey =
  | 'unit'
  | 'mrp'
  | 'cost'
  | 'stock'
  | 'reorder'
  | 'sales'
  | 'admin'
  | 'salesman'
  | 'diamond'
  | 'gold'
  | 'silver'
  | 'customer'
  | 'status'
  | 'actions';

interface InventoryColumn {
  key: InventoryColumnKey;
  label: string;
}

interface SalesChartPoint {
  label: string;
  value: number;
  x: number;
  y: number;
}

interface EditableProductBatch {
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

type EditableMarginKey =
  | 'marginAdmin'
  | 'marginSalesman'
  | 'marginDiamondRetailer'
  | 'marginGoldRetailer'
  | 'marginSilverRetailer'
  | 'marginCustomer';

type EditableBatchNumericKey =
  | 'weight'
  | 'mrp'
  | 'costPrice'
  | 'availableQuantity';

@Component({
  selector: 'app-category-products',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './category-products.html',
  styleUrl: './category-products.css',
})
export class CategoryProductsComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly categoryService = inject(CategoryService);
  private readonly inventoryService = inject(ProductInventoryService);
  private readonly productService = inject(ProductService);

  private readonly destroy$ = new Subject<void>();

  protected readonly config = SITE_CONFIG;

  // --------------------------------------------------
  // CATEGORY
  // --------------------------------------------------

  protected readonly categoryId = signal('');
  protected readonly categoryName = signal('Category Inventory');
  protected readonly categoryError = signal('');

  // --------------------------------------------------
  // PRODUCT INVENTORY
  // --------------------------------------------------

  protected readonly products = signal<ProductInventory[]>([]);
  protected readonly isLoadingProducts = signal(true);
  protected readonly productError = signal('');

  // --------------------------------------------------
  // PRODUCT ROW ACTION MENU
  // --------------------------------------------------

  protected readonly openActionMenuProductId = signal<string | null>(null);
  protected readonly actionMenuPosition = signal({ top: 0, left: 0 });

  // --------------------------------------------------
  // SEARCH AND FILTERS
  // --------------------------------------------------

  protected readonly searchTerm = signal('');
  protected readonly statusFilter = signal<ProductStatusFilter>('active');
  protected readonly stockFilter = signal<StockFilter>('all');
  protected readonly brandFilter = signal('all');

  protected readonly isColumnSettingsOpen = signal(false);

  protected readonly tableColumns: InventoryColumn[] = [
    { key: 'unit', label: 'Unit' },
    { key: 'mrp', label: 'MRP' },
    { key: 'cost', label: 'Cost Price' },
    { key: 'stock', label: 'Stock' },
    { key: 'reorder', label: 'Reorder' },
    { key: 'sales', label: 'Sales YTD' },
    { key: 'admin', label: 'Admin Margin' },
    { key: 'salesman', label: 'Salesman Margin' },
    { key: 'diamond', label: 'Diamond Margin' },
    { key: 'gold', label: 'Gold Margin' },
    { key: 'silver', label: 'Silver Margin' },
    { key: 'customer', label: 'Customer Margin' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions' },
  ];

  private readonly hiddenColumns = signal<InventoryColumnKey[]>([]);

  protected readonly filteredProducts = computed(() => {
    const search = this.searchTerm().trim().toLowerCase();
    const status = this.statusFilter();
    const stock = this.stockFilter();

    return this.products().filter((product) => {
      const matchesSearch =
        !search ||
        product.name?.toLowerCase().includes(search);

      const matchesStatus =
        status === 'all' ||
        (status === 'active' && product.isActive) ||
        (status === 'inactive' && !product.isActive);

      const matchesStock =
        stock === 'all' ||
        (stock === 'low' && this.isLowStock(product)) ||
        (stock === 'available' && !this.isLowStock(product));

      return matchesSearch && matchesStatus && matchesStock;
    });
  });

  protected readonly activeProductCount = computed(
    () => this.products().filter((product) => product.isActive).length
  );

  protected readonly inactiveProductCount = computed(
    () => this.products().filter((product) => !product.isActive).length
  );

  protected readonly lowStockCount = computed(
    () => this.products().filter((product) => this.isLowStock(product)).length
  );

  // --------------------------------------------------
  // STATISTICS
  // --------------------------------------------------

  protected readonly statisticsRange = signal<StatisticsRange>('30');

  protected readonly salesYtd = computed(() =>
    this.products().reduce(
      (total, product) => total + (Number(product.productSaleTillDate) || 0),
      0
    )
  );

  protected readonly stockValue = computed(() =>
    this.products().reduce((total, product) => {
      const quantity = Number(product.availableQuantity) || 0;
      const costPrice = Number(product.costPrice) || 0;

      return total + quantity * costPrice;
    }, 0)
  );

  protected readonly salesGrowthLabel = computed(() =>
    this.products().length
      ? 'Sales recorded across products'
      : 'No sales data available'
  );

  /**
   * The inventory API provides product-level sales-to-date,
   * not daily or monthly sales history.
   *
   * The chart therefore visualizes actual product sales values.
   * It does not invent a historical timeline.
   */
  protected readonly salesChartPoints = computed<SalesChartPoint[]>(() => {
    const salesProducts = [...this.products()]
      .filter((product) => Number(product.productSaleTillDate) > 0)
      .sort(
        (a, b) =>
          Number(b.productSaleTillDate) -
          Number(a.productSaleTillDate)
      )
      .slice(0, 7);

    if (!salesProducts.length) {
      return [];
    }

    const maxValue = Math.max(
      ...salesProducts.map((product) => Number(product.productSaleTillDate)),
      1
    );

    const chartWidth = 660;
    const chartHeight = 120;
    const horizontalPadding = 12;
    const verticalPadding = 10;

    return salesProducts.map((product, index) => {
      const x =
        salesProducts.length === 1
          ? chartWidth / 2
          : horizontalPadding +
            (index * (chartWidth - horizontalPadding * 2)) /
              (salesProducts.length - 1);

      const value = Number(product.productSaleTillDate);

      const y =
        chartHeight -
        verticalPadding -
        (value / maxValue) * (chartHeight - verticalPadding * 2);

      return {
        label: product.name,
        value,
        x,
        y,
      };
    });
  });

  protected readonly salesLinePath = computed(() => {
    const points = this.salesChartPoints();

    if (!points.length) {
      return '';
    }

    return points
      .map(
        (point, index) =>
          `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
      )
      .join(' ');
  });

  protected readonly salesAreaPath = computed(() => {
    const points = this.salesChartPoints();

    if (!points.length) {
      return '';
    }

    const first = points[0];
    const last = points[points.length - 1];

    return [
      `M ${first.x} 140`,
      ...points.map((point) => `L ${point.x} ${point.y}`),
      `L ${last.x} 140 Z`,
    ].join(' ');
  });

  protected readonly chartLabels = computed(() =>
    this.salesChartPoints().map((point) =>
      point.label.length > 10
        ? `${point.label.slice(0, 9)}…`
        : point.label
    )
  );

  // --------------------------------------------------
  // ADD PRODUCT
  // --------------------------------------------------

  protected readonly isAddProductOpen = signal(false);
  protected readonly isCreatingProduct = signal(false);
  protected readonly createProductError = signal('');
  protected readonly createProductSuccess = signal('');

  protected readonly newProductName = signal('');
  protected readonly newProductDefaultMetric = signal('pcs');
  protected readonly newProductPossibleMetrics = signal<string[]>(['pcs']);
  protected readonly newProductUnitConversions = signal<ProductUnitConversion[]>([]);
  protected readonly newProductReorderQuantity = signal('0');
  protected readonly newProductIsActive = signal(true);

  protected readonly metricOptions = [
    { label: 'Pieces (pcs)', value: 'pcs' },
    { label: 'Kilogram (kg)', value: 'kg' },
    { label: 'Gram (g)', value: 'g' },
    { label: 'Dozen', value: 'dozen' },
    { label: 'Petti', value: 'petti' },
    { label: 'Bag', value: 'bag' },
    { label: 'Box', value: 'box' },
    { label: 'Jar', value: 'jar' },
    { label: 'Laddi', value: 'laddi' },
    { label: 'Hanger', value: 'hanger' },
  ];

  // --------------------------------------------------
  // EDIT PRODUCT / INVENTORY
  // --------------------------------------------------

  protected readonly isEditProductOpen = signal(false);
  protected readonly isLoadingEditBatches = signal(false);
  protected readonly isSavingProduct = signal(false);
  protected readonly editProductError = signal('');
  protected readonly editProductSuccess = signal('');
  protected readonly editProduct = signal<ProductInventory | null>(null);
  protected readonly editProductName = signal('');
  protected readonly editDefaultMetric = signal('pcs');
  protected readonly editPossibleMetrics = signal<string[]>([]);
  protected readonly editProductUnitConversions = signal<ProductUnitConversion[]>([]);
  protected readonly editReorderQuantity = signal('0');
  protected readonly editProductIsActive = signal(true);
  protected readonly editMargins = signal({
    marginAdmin: null as number | null,
    marginSalesman: null as number | null,
    marginDiamondRetailer: null as number | null,
    marginGoldRetailer: null as number | null,
    marginSilverRetailer: null as number | null,
    marginCustomer: null as number | null,
  });
  protected readonly editBatches = signal<EditableProductBatch[]>([]);

  // --------------------------------------------------
  // DELETE PRODUCT
  // --------------------------------------------------

  protected readonly productPendingDelete = signal<ProductInventory | null>(null);
  protected readonly isDeletingProduct = signal(false);
  protected readonly deleteProductError = signal('');

  // --------------------------------------------------
  // SUPPLIER BILL ONBOARDING
  // --------------------------------------------------

  protected openUploadDialog(): void {
    this.router.navigate(['/admin/inventory/bill-onboarding']);
  }

  // --------------------------------------------------
  // BATCH DETAILS
  // --------------------------------------------------

  protected readonly selectedProduct = signal<ProductInventory | null>(null);
  protected readonly batches = signal<ProductBatchInventory[]>([]);

  protected readonly isBatchPanelOpen = signal(false);
  protected readonly isLoadingBatches = signal(false);
  protected readonly batchError = signal('');

  // --------------------------------------------------
  // LIFECYCLE
  // --------------------------------------------------

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntil(this.destroy$))
      .subscribe((params) => {
        const id = params.get('categoryId');

        if (!id) {
          this.categoryError.set('Category ID is missing.');
          this.isLoadingProducts.set(false);
          return;
        }

        this.categoryId.set(id);
        this.loadCategoryDetails();
        this.loadProducts();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // --------------------------------------------------
  // CATEGORY
  // --------------------------------------------------

  private loadCategoryDetails(): void {
    this.categoryError.set('');

    this.categoryService
      .getCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (categories: Category[]) => {
          const category = categories.find(
            (item) =>
              item.categoryId.toLowerCase() ===
              this.categoryId().toLowerCase()
          );

          if (category) {
            this.categoryName.set(category.name);
            return;
          }

          this.categoryName.set('Category Inventory');
          this.categoryError.set('Category details could not be found.');
        },
        error: (error: unknown) => {
          console.error('Failed to load category details:', error);

          this.categoryError.set(
            this.getErrorMessage(
              error,
              'Unable to load category details.'
            )
          );
        },
      });
  }

  // --------------------------------------------------
  // LOAD PRODUCTS
  // --------------------------------------------------

  protected loadProducts(): void {
    const id = this.categoryId();

    if (!id) {
      return;
    }

    this.isLoadingProducts.set(true);
    this.productError.set('');

    this.inventoryService
      .getCategoryInventory(id)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isLoadingProducts.set(false))
      )
      .subscribe({
        next: (response: ProductInventory[]) => {
          this.products.set(response ?? []);
        },
        error: (error: unknown) => {
          console.error('Failed to load category inventory:', error);

          this.productError.set(
            this.getErrorMessage(
              error,
              'Unable to load products for this category.'
            )
          );
        },
      });
  }

  // --------------------------------------------------
  // SEARCH AND FILTERS
  // --------------------------------------------------

  protected onSearchChange(value: string): void {
    this.searchTerm.set(value);
  }

  protected onStatusFilterChange(value: string): void {
    if (
      value === 'all' ||
      value === 'active' ||
      value === 'inactive'
    ) {
      this.statusFilter.set(value);
    }
  }

  protected onStockFilterChange(value: string): void {
    if (
      value === 'all' ||
      value === 'low' ||
      value === 'available'
    ) {
      this.stockFilter.set(value);
    }
  }

  protected onBrandFilterChange(value: string): void {
    this.brandFilter.set(value);
  }

  protected onStatisticsRangeChange(value: string): void {
    if (value === '7' || value === '30' || value === '90') {
      this.statisticsRange.set(value);
    }
  }

  protected toggleColumnSettings(): void {
    this.isColumnSettingsOpen.update((open) => !open);
  }

  protected isColumnVisible(key: InventoryColumnKey): boolean {
    return !this.hiddenColumns().includes(key);
  }

  protected onColumnVisibilityChange(
    key: InventoryColumnKey,
    visible: boolean
  ): void {
    this.hiddenColumns.update((current) =>
      visible
        ? current.filter((item) => item !== key)
        : [...new Set([...current, key])]
    );
  }

  // --------------------------------------------------
  // STOCK
  // --------------------------------------------------

  protected isLowStock(product: ProductInventory): boolean {
    return (
      Number(product.availableQuantity) <=
      Number(product.reorderQuantity)
    );
  }

  // --------------------------------------------------
  // ADD PRODUCT FORM
  // --------------------------------------------------

  protected openAddProduct(): void {
    this.resetAddProductForm();
    this.isAddProductOpen.set(true);
  }

  protected closeAddProduct(): void {
    if (this.isCreatingProduct()) {
      return;
    }

    this.isAddProductOpen.set(false);
    this.createProductError.set('');
  }

  protected onNewProductNameChange(value: string): void {
    this.newProductName.set(value);
  }

  protected onDefaultMetricChange(value: string): void {
    this.newProductDefaultMetric.set(value);

    const selected = this.newProductPossibleMetrics();

    if (!selected.includes(value)) {
      this.newProductPossibleMetrics.set([...selected, value]);
    }
  }

  protected onReorderQuantityChange(value: string): void {
    this.newProductReorderQuantity.set(value);
  }

  protected onProductActiveChange(value: boolean): void {
    this.newProductIsActive.set(value);
  }

  protected onPossibleMetricChange(
    metric: string,
    checked: boolean
  ): void {
    const current = this.newProductPossibleMetrics();

    if (checked) {
      if (!current.includes(metric)) {
        this.newProductPossibleMetrics.set([...current, metric]);
      }

      return;
    }

    if (metric === this.newProductDefaultMetric()) {
      return;
    }

    this.newProductPossibleMetrics.set(
      current.filter((item) => item !== metric)
    );
  }

  protected isMetricSelected(metric: string): boolean {
    return this.newProductPossibleMetrics().includes(metric);
  }

  protected addNewProductConversion(): void {
    const defaultMetric = this.newProductDefaultMetric();
    const availableMetric = this.metricOptions.find(
      (metric) => metric.value !== defaultMetric &&
        !this.newProductPossibleMetrics().includes(metric.value)
    )?.value;

    if (!availableMetric) {
      this.createProductError.set('Select another available unit before adding a conversion.');
      return;
    }

    this.newProductPossibleMetrics.update((current) => [...current, availableMetric]);
    this.newProductUnitConversions.update((current) => [
      ...current,
      {
        fromMetric: availableMetric,
        toMetric: defaultMetric,
        conversionRate: 1,
      },
    ]);
    this.createProductError.set('');
  }

  protected onNewProductConversionChange(
    index: number,
    key: keyof ProductUnitConversion,
    value: string
  ): void {
    this.newProductUnitConversions.update((current) =>
      current.map((conversion, conversionIndex) => {
        if (conversionIndex !== index) return conversion;
        if (key === 'conversionRate') {
          const rate = Number(value);
          return { ...conversion, conversionRate: Number.isFinite(rate) ? rate : 0 };
        }
        return { ...conversion, [key]: value };
      })
    );

    if (key === 'fromMetric' || key === 'toMetric') {
      const conversion = this.newProductUnitConversions()[index];
      if (conversion) {
        this.newProductPossibleMetrics.update((current) =>
          [...new Set([...current, conversion.fromMetric, conversion.toMetric])]
        );
      }
    }
  }

  protected removeNewProductConversion(index: number): void {
    this.newProductUnitConversions.update((current) =>
      current.filter((_, conversionIndex) => conversionIndex !== index)
    );
  }

  protected submitNewProduct(): void {
    if (this.isCreatingProduct()) {
      return;
    }

    const categoryId = this.categoryId();
    const name = this.newProductName().trim();
    const reorderQuantity = Number(this.newProductReorderQuantity());

    this.createProductError.set('');
    this.createProductSuccess.set('');

    if (!categoryId) {
      this.createProductError.set(
        'Category information is missing. Please refresh the page.'
      );
      return;
    }

    if (name.length < 2 || name.length > 200) {
      this.createProductError.set(
        'Product name must contain between 2 and 200 characters.'
      );
      return;
    }

    if (!Number.isFinite(reorderQuantity) || reorderQuantity < 0) {
      this.createProductError.set(
        'Please enter a valid non-negative reorder quantity.'
      );
      return;
    }

    const defaultMetric = this.newProductDefaultMetric();

    const possibleMetrics = [
      ...new Set([
        defaultMetric,
        ...this.newProductPossibleMetrics(),
        ...this.newProductUnitConversions().flatMap((conversion) => [
          conversion.fromMetric,
          conversion.toMetric,
        ]),
      ]),
    ];

    const unitConversions = this.newProductUnitConversions();
    const invalidConversion = unitConversions.find((conversion) =>
      !conversion.fromMetric ||
      !conversion.toMetric ||
      conversion.fromMetric === conversion.toMetric ||
      !Number.isFinite(conversion.conversionRate) ||
      conversion.conversionRate <= 0
    );

    if (invalidConversion) {
      this.createProductError.set('Each conversion must use two different units and a conversion rate greater than zero.');
      return;
    }

    const duplicateConversionKeys = new Set<string>();
    for (const conversion of unitConversions) {
      const key = `${conversion.fromMetric}->${conversion.toMetric}`;
      const reverseKey = `${conversion.toMetric}->${conversion.fromMetric}`;
      if (duplicateConversionKeys.has(key) || duplicateConversionKeys.has(reverseKey)) {
        this.createProductError.set('Duplicate or reverse conversion relationships are not allowed.');
        return;
      }
      duplicateConversionKeys.add(key);
    }

    const request: CreateProductRequest = {
      name,
      defaultMetric,
      possibleMetrics,
      unitConversions,
      imagePath: null,
      reorderQuantity,
      isActive: this.newProductIsActive(),
    };

    this.isCreatingProduct.set(true);

    this.productService
      .createProduct(categoryId, request)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isCreatingProduct.set(false))
      )
      .subscribe({
        next: (response) => {
          if (!response?.success || !response.data?.productId) {
            this.createProductError.set(
              response?.message || 'Product creation failed.'
            );
            return;
          }

          this.createProductSuccess.set(
            response.message || 'Product created successfully.'
          );

          this.isAddProductOpen.set(false);
          this.resetAddProductForm();
          this.loadProducts();
        },
        error: (error: unknown) => {
          console.error('Failed to create product:', error);

          this.createProductError.set(
            this.getErrorMessage(
              error,
              'Unable to create product. Please try again.'
            )
          );
        },
      });
  }

  private resetAddProductForm(): void {
    this.newProductName.set('');
    this.newProductDefaultMetric.set('pcs');
    this.newProductPossibleMetrics.set(['pcs']);
    this.newProductUnitConversions.set([]);
    this.newProductReorderQuantity.set('0');
    this.newProductIsActive.set(true);
    this.createProductError.set('');
  }

  // --------------------------------------------------
  // PRODUCT ROW ACTION MENU
  // --------------------------------------------------

  protected toggleProductActionMenu(productId: string, event: MouseEvent): void {
    event.stopPropagation();

    if (this.openActionMenuProductId() === productId) {
      this.closeProductActionMenu();
      return;
    }

    const trigger = event.currentTarget as HTMLElement | null;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const menuWidth = 184;
    const menuHeight = 142;
    const edgeGap = 10;
    const left = Math.max(
      edgeGap,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - edgeGap)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow >= menuHeight + 12
      ? rect.bottom + 6
      : Math.max(edgeGap, rect.top - menuHeight - 6);

    this.actionMenuPosition.set({ top, left });
    this.openActionMenuProductId.set(productId);
  }

  protected closeProductActionMenu(): void {
    this.openActionMenuProductId.set(null);
  }

  @HostListener('document:click')
  protected onDocumentClick(): void {
    this.closeProductActionMenu();
  }

  @HostListener('window:keydown.escape')
  protected onEscapeKey(): void {
    this.closeProductActionMenu();
  }

  @HostListener('window:resize')
  @HostListener('window:scroll')
  protected onViewportChange(): void {
    this.closeProductActionMenu();
  }

  // --------------------------------------------------
  // EDIT PRODUCT / INVENTORY ACTIONS
  // --------------------------------------------------

  protected openEditProduct(product: ProductInventory): void {
    this.closeProductActionMenu();
    if (!product?.productId) {
      return;
    }

    this.editProduct.set(product);
    this.editProductName.set(product.name);
    this.editDefaultMetric.set(product.defaultMetric);
    this.editPossibleMetrics.set([
      ...new Set([product.defaultMetric, ...(product.possibleMetrics ?? [])]),
    ]);
    this.editProductUnitConversions.set([]);
    this.editReorderQuantity.set(String(product.reorderQuantity ?? 0));
    this.editProductIsActive.set(product.isActive);
    this.editMargins.set({
      marginAdmin: product.margins?.marginAdmin ?? null,
      marginSalesman: product.margins?.marginSalesman ?? null,
      marginDiamondRetailer: product.margins?.marginDiamondRetailer ?? null,
      marginGoldRetailer: product.margins?.marginGoldRetailer ?? null,
      marginSilverRetailer: product.margins?.marginSilverRetailer ?? null,
      marginCustomer: product.margins?.marginCustomer ?? null,
    });
    this.editBatches.set([]);
    this.editProductError.set('');
    this.isEditProductOpen.set(true);
    this.isLoadingEditBatches.set(true);

    forkJoin({
      batches: this.inventoryService.getProductBatches(product.productId),
      conversions: this.productService.getProductUnitConversions(product.productId),
    })
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isLoadingEditBatches.set(false))
      )
      .subscribe({
        next: ({ batches, conversions }) => {
          // Ignore a late response if the user has opened a different product.
          if (this.editProduct()?.productId !== product.productId) {
            return;
          }

          this.editBatches.set((batches ?? []).map((batch) => ({
            batchId: batch.batchId,
            expiryDate: batch.expiryDate ? batch.expiryDate.slice(0, 10) : null,
            purchaseDate: batch.purchaseDate ? batch.purchaseDate.slice(0, 10) : '',
            weight: Number(batch.weight ?? 0),
            mrp: Number(batch.mrp ?? 0),
            costPrice: Number(batch.costPrice ?? 0),
            availableQuantity: Number(batch.availableQuantity ?? 0),
            rowVersion: batch.rowVersion,
            stockRowVersion: batch.stockRowVersion,
          })));

          if (!conversions?.success) {
            this.editProductError.set(
              conversions?.message || 'Unable to load product unit conversions.'
            );
            return;
          }

          const savedConversions = conversions.data ?? [];
          this.editProductUnitConversions.set(savedConversions);
          this.editPossibleMetrics.update((current) => [
            ...new Set([
              ...current,
              ...savedConversions.flatMap((conversion) => [
                conversion.fromMetric,
                conversion.toMetric,
              ]),
            ]),
          ]);
        },
        error: (error: unknown) => {
          console.error('Failed to load product details for editing:', error);
          this.editProductError.set(
            this.getErrorMessage(
              error,
              'Unable to load product batches and unit conversions. Please try again.'
            )
          );
        },
      });
  }

  protected closeEditProduct(): void {
    if (this.isSavingProduct()) {
      return;
    }

    this.isEditProductOpen.set(false);
    this.editProduct.set(null);
    this.editBatches.set([]);
    this.editProductUnitConversions.set([]);
    this.editProductError.set('');
  }

  protected onEditProductNameChange(value: string): void {
    this.editProductName.set(value);
  }

  protected onEditDefaultMetricChange(value: string): void {
    this.editDefaultMetric.set(value);
    this.editPossibleMetrics.update((current) =>
      current.includes(value) ? current : [...current, value]
    );
  }

  protected onEditPossibleMetricChange(metric: string, checked: boolean): void {
    if (checked) {
      this.editPossibleMetrics.update((current) =>
        current.includes(metric) ? current : [...current, metric]
      );
      return;
    }

    if (metric === this.editDefaultMetric()) {
      return;
    }

    const isUsedByConversion = this.editProductUnitConversions().some(
      (conversion) => conversion.fromMetric === metric || conversion.toMetric === metric
    );
    if (isUsedByConversion) {
      this.editProductError.set(
        'Remove or change the unit conversions using this metric before deselecting it.'
      );
      return;
    }

    this.editPossibleMetrics.update((current) =>
      current.filter((item) => item !== metric)
    );
    this.editProductError.set('');
  }

  protected isEditMetricSelected(metric: string): boolean {
    return this.editPossibleMetrics().includes(metric);
  }

  protected addEditProductConversion(): void {
    const defaultMetric = this.editDefaultMetric();
    const availableMetric = this.metricOptions.find(
      (metric) => metric.value !== defaultMetric &&
        !this.editProductUnitConversions().some(
          (conversion) => conversion.fromMetric === metric.value &&
            conversion.toMetric === defaultMetric
        )
    )?.value;

    if (!availableMetric) {
      this.editProductError.set('No additional unit is available for a new conversion.');
      return;
    }

    this.editPossibleMetrics.update((current) =>
      [...new Set([...current, availableMetric, defaultMetric])]
    );
    this.editProductUnitConversions.update((current) => [
      ...current,
      {
        fromMetric: availableMetric,
        toMetric: defaultMetric,
        conversionRate: 1,
      },
    ]);
    this.editProductError.set('');
  }

  protected onEditProductConversionChange(
    index: number,
    key: keyof ProductUnitConversion,
    value: string
  ): void {
    this.editProductUnitConversions.update((current) =>
      current.map((conversion, conversionIndex) => {
        if (conversionIndex !== index) return conversion;
        if (key === 'conversionRate') {
          const rate = Number(value);
          return {
            ...conversion,
            conversionRate: Number.isFinite(rate) ? rate : 0,
          };
        }
        return { ...conversion, [key]: value };
      })
    );

    const conversion = this.editProductUnitConversions()[index];
    if (conversion) {
      this.editPossibleMetrics.update((current) => [
        ...new Set([...current, conversion.fromMetric, conversion.toMetric]),
      ]);
    }
    this.editProductError.set('');
  }

  protected removeEditProductConversion(index: number): void {
    this.editProductUnitConversions.update((current) =>
      current.filter((_, conversionIndex) => conversionIndex !== index)
    );
    this.editProductError.set('');
  }

  protected onEditReorderQuantityChange(value: string): void {
    this.editReorderQuantity.set(value);
  }

  protected onEditProductActiveChange(value: boolean): void {
    this.editProductIsActive.set(value);
  }

  protected onEditMarginChange(key: EditableMarginKey, value: string): void {
    const parsed = value.trim() === '' ? null : Number(value);
    this.editMargins.update((current) => ({
      ...current,
      [key]: parsed === null || Number.isFinite(parsed) ? parsed : null,
    }));
  }

  protected onEditBatchDateChange(
    index: number,
    key: 'purchaseDate' | 'expiryDate',
    value: string
  ): void {
    this.editBatches.update((current) =>
      current.map((batch, batchIndex) =>
        batchIndex === index ? { ...batch, [key]: value || null } : batch
      )
    );
  }

  protected onEditBatchNumberChange(
    index: number,
    key: EditableBatchNumericKey,
    value: string
  ): void {
    const parsed = value.trim() === '' ? 0 : Number(value);
    this.editBatches.update((current) =>
      current.map((batch, batchIndex) =>
        batchIndex === index
          ? { ...batch, [key]: Number.isFinite(parsed) ? parsed : 0 }
          : batch
      )
    );
  }

  protected addEditBatch(): void {
    const today = new Date().toISOString().slice(0, 10);
    this.editBatches.update((current) => [
      ...current,
      {
        batchId: null,
        expiryDate: null,
        purchaseDate: today,
        weight: 0,
        mrp: 0,
        costPrice: 0,
        availableQuantity: 0,
        rowVersion: null,
        stockRowVersion: null,
      },
    ]);
  }

  protected saveProductInventory(): void {
    const product = this.editProduct();
    if (!product || this.isSavingProduct() || this.isLoadingEditBatches()) {
      return;
    }

    const name = this.editProductName().trim();
    const reorderQuantity = Number(this.editReorderQuantity());
    const unitConversions = this.editProductUnitConversions();
    const metrics = [...new Set([
      this.editDefaultMetric(),
      ...this.editPossibleMetrics(),
      ...unitConversions.flatMap((conversion) => [
        conversion.fromMetric,
        conversion.toMetric,
      ]),
    ])];

    if (name.length < 2 || name.length > 200) {
      this.editProductError.set('Product name must contain between 2 and 200 characters.');
      return;
    }

    if (!Number.isFinite(reorderQuantity) || reorderQuantity < 0) {
      this.editProductError.set('Enter a valid non-negative reorder quantity.');
      return;
    }

    if (!metrics.length) {
      this.editProductError.set('Select at least one product unit.');
      return;
    }

    const invalidConversion = unitConversions.find((conversion) =>
      !conversion.fromMetric ||
      !conversion.toMetric ||
      conversion.fromMetric === conversion.toMetric ||
      !Number.isFinite(conversion.conversionRate) ||
      conversion.conversionRate <= 0
    );

    if (invalidConversion) {
      this.editProductError.set(
        'Each conversion must use two different units and a conversion rate greater than zero.'
      );
      return;
    }

    const conversionKeys = new Set<string>();
    for (const conversion of unitConversions) {
      const key = `${conversion.fromMetric}->${conversion.toMetric}`;
      const reverseKey = `${conversion.toMetric}->${conversion.fromMetric}`;
      if (conversionKeys.has(key) || conversionKeys.has(reverseKey)) {
        this.editProductError.set(
          'Duplicate or reverse conversion relationships are not allowed.'
        );
        return;
      }
      conversionKeys.add(key);
    }

    const batches = this.editBatches();
    for (let index = 0; index < batches.length; index++) {
      const batch = batches[index];
      if (!batch.purchaseDate || batch.weight < 0 || batch.mrp < 0 ||
          batch.costPrice < 0 || batch.availableQuantity < 0) {
        this.editProductError.set(`Please check the details in batch ${index + 1}.`);
        return;
      }
    }

    const request: UpdateProductInventoryRequest = {
      product: {
        name,
        defaultMetric: this.editDefaultMetric(),
        possibleMetrics: metrics,
        unitConversions,
        imagePath: product.imagePath,
        reorderQuantity,
        isActive: this.editProductIsActive(),
        rowVersion: product.rowVersion,
      },
      margins: {
        ...this.editMargins(),
        rowVersion: product.margins?.rowVersion ?? null,
      },
      batches: batches.map((batch) => ({ ...batch })),
    };

    this.editProductError.set('');
    this.isSavingProduct.set(true);

    this.productService
      .updateProductInventory(product.productId, request)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isSavingProduct.set(false))
      )
      .subscribe({
        next: () => {
          // The save is successful, so release the saving guard before closing.
          this.isSavingProduct.set(false);
          this.closeEditProduct();
          this.loadProducts();
          if (this.selectedProduct()?.productId === product.productId) {
            this.closeProductDetails();
          }
        },
        error: (error: unknown) => {
          console.error('Failed to update product inventory:', error);
          this.editProductError.set(
            this.getErrorMessage(error, 'Unable to update product. Refresh and try again.')
          );
        },
      });
  }

  // --------------------------------------------------
  // DELETE PRODUCT ACTIONS
  // --------------------------------------------------

  protected openDeleteProduct(product: ProductInventory): void {
    this.closeProductActionMenu();
    this.deleteProductError.set('');
    this.productPendingDelete.set(product);
  }

  protected cancelDeleteProduct(): void {
    if (this.isDeletingProduct()) {
      return;
    }
    this.productPendingDelete.set(null);
    this.deleteProductError.set('');
  }

  protected confirmDeleteProduct(): void {
    const product = this.productPendingDelete();
    if (!product || this.isDeletingProduct()) {
      return;
    }

    const request: DeleteProductRequest = { rowVersion: product.rowVersion };
    this.deleteProductError.set('');
    this.isDeletingProduct.set(true);

    this.productService
      .deleteProduct(product.productId, request)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isDeletingProduct.set(false))
      )
      .subscribe({
        next: () => {
          this.productPendingDelete.set(null);
          if (this.selectedProduct()?.productId === product.productId) {
            this.closeProductDetails();
          }
          this.loadProducts();
        },
        error: (error: unknown) => {
          console.error('Failed to delete product:', error);
          this.deleteProductError.set(
            this.getErrorMessage(error, 'Unable to delete product. Refresh and try again.')
          );
        },
      });
  }

  // --------------------------------------------------
  // PRODUCT BATCH DETAILS
  // --------------------------------------------------

  protected openProductDetails(product: ProductInventory): void {
    this.closeProductActionMenu();
    if (!product?.productId) {
      return;
    }

    this.selectedProduct.set(product);
    this.batches.set([]);
    this.batchError.set('');
    this.isBatchPanelOpen.set(true);
    this.isLoadingBatches.set(true);

    this.inventoryService
      .getProductBatches(product.productId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isLoadingBatches.set(false))
      )
      .subscribe({
        next: (response: ProductBatchInventory[]) => {
          this.batches.set(response ?? []);
        },
        error: (error: unknown) => {
          console.error('Failed to load product batches:', error);

          this.batchError.set(
            this.getErrorMessage(
              error,
              'Unable to load batch details.'
            )
          );
        },
      });
  }

  protected closeProductDetails(): void {
    this.isBatchPanelOpen.set(false);
    this.selectedProduct.set(null);
    this.batches.set([]);
    this.batchError.set('');
  }

  // --------------------------------------------------
  // IMAGE URL
  // --------------------------------------------------

  protected getProductImageUrl(imagePath: string | null): string {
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

  // --------------------------------------------------
  // FORMATTING
  // --------------------------------------------------

  protected formatCurrency(
    value: number | null | undefined
  ): string {
    if (value === null || value === undefined) {
      return '—';
    }

    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(value);
  }

  protected formatNumber(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return '—';
    }

    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 2,
    }).format(value);
  }

  protected formatQuantity(
    quantity: number | null | undefined,
    metric: string
  ): string {
    if (quantity === null || quantity === undefined) {
      return '—';
    }

    return `${this.formatNumber(quantity)} ${metric}`;
  }

  protected formatDate(value: string | null | undefined): string {
    if (!value) {
      return '—';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return '—';
    }

    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  }

  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

  protected goBack(): void {
    this.router.navigate(['/admin/inventory']);
  }

  // --------------------------------------------------
  // ERROR HANDLING
  // --------------------------------------------------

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
        return body.message || body.detail || body.title || fallback;
      }

      if (error.status === 401) {
        return 'Your session has expired. Please log in again.';
      }

      if (error.status === 403) {
        return 'You do not have permission to perform this action.';
      }

      return fallback;
    }

    if (error instanceof Error) {
      return error.message;
    }

    return fallback;
  }
}
