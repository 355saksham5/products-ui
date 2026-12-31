import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, finalize, takeUntil } from 'rxjs';

import { BillImportService } from '../../../core/services/bill-import.service';
import {
  Category,
  CategoryService,
} from '../../../core/services/category.service';

import { MetricEnum, METRIC_LABELS } from '../../../core/models/sales-billing.models';

import {
  BillImportExistingBatch,
  BillImportInvoiceLine,
  BillImportNewProduct,
  BillImportPreview,
  ConfirmBillImportRequest,
  ProductUnitConversion,
} from '../../../core/models/bill-import.models';

type PreviewTab = 'all' | 'existing' | 'new';

type ProductResolution = 'ExistingProduct' | 'NewProduct';

type EditableInvoiceField =
  | 'productName'
  | 'quantity'
  | 'unit'
  | 'purchaseDate'
  | 'expiryDate'
  | 'weight'
  | 'mrp'
  | 'costPrice';

@Component({
  selector: 'app-supplier-bill-onboarding',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './supplier-bill-onboarding.html',
  styleUrl: './supplier-bill-onboarding.css',
})
export class SupplierBillOnboardingComponent
  implements OnInit, OnDestroy
{
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly billImportService = inject(BillImportService);
  private readonly categoryService = inject(CategoryService);

  private readonly destroy$ = new Subject<void>();

  // --------------------------------------------------
  // PAGE STATE
  // --------------------------------------------------

  protected readonly isUploading = signal(false);
  protected readonly isConfirming = signal(false);

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly preview = signal<BillImportPreview | null>(null);

  protected readonly activeTab = signal<PreviewTab>('all');
  protected readonly expandedBatchItemId = signal<string | null>(null);

  protected readonly uploadError = signal('');
  protected readonly confirmError = signal('');
  protected readonly successMessage = signal('');

  protected readonly categories = signal<Category[]>([]);
  protected readonly categoriesLoading = signal(false);

  protected readonly resolutions = signal<
    Record<string, ProductResolution>
  >({});

  protected readonly selectedProducts = signal<Record<string, string>>({});

  /** Explicit admin-entered conversions, keyed by preview item ID. */
  protected readonly conversionDrafts = signal<Record<string, ProductUnitConversion[]>>({});

  protected readonly searchTerm = signal('');

  /**
   * Canonical metric values accepted by the backend.
   * Keep option values as lowercase enum names because invoice preview APIs
   * return metric names (for example, "box"), not display labels or numbers.
   */
  protected readonly metricOptions: Array<{ value: string; label: string }> = [
    { value: 'pcs', label: METRIC_LABELS[MetricEnum.pcs] },
    { value: 'kg', label: METRIC_LABELS[MetricEnum.kg] },
    { value: 'g', label: METRIC_LABELS[MetricEnum.g] },
    { value: 'dozen', label: METRIC_LABELS[MetricEnum.dozen] },
    { value: 'petti', label: 'Petti (CBB / Carton)' },
    { value: 'bag', label: METRIC_LABELS[MetricEnum.bag] },
    { value: 'box', label: METRIC_LABELS[MetricEnum.box] },
    { value: 'jar', label: METRIC_LABELS[MetricEnum.jar] },
    { value: 'laddi', label: METRIC_LABELS[MetricEnum.laddi] },
    { value: 'hanger', label: METRIC_LABELS[MetricEnum.hanger] },
  ];

  protected readonly metricPickerValues = signal<Record<string, string>>({});

  /** Admin-approved metric additions for invoice lines mapped to existing products. */
  protected readonly existingProductPossibleMetrics = signal<Record<string, string[]>>({});

  // --------------------------------------------------
  // COMPUTED SUMMARY
  // --------------------------------------------------

  protected readonly totalItems = computed(
    () => this.preview()?.summary.totalInvoiceItems ?? 0
  );

  protected readonly existingProductCount = computed(
    () => this.preview()?.summary.existingProducts ?? 0
  );

  protected readonly newProductCount = computed(
    () => this.preview()?.summary.newProducts ?? 0
  );

  protected readonly reviewCount = computed(
    () => this.preview()?.summary.itemsNeedingReview ?? 0
  );

  protected readonly filteredInvoiceLines = computed(() => {
    const preview = this.preview();

    if (!preview) {
      return [];
    }

    const search = this.searchTerm().trim().toLowerCase();

    let lines = preview.invoiceLines;

    if (this.activeTab() === 'existing') {
      const existingLineNumbers = new Set(
        preview.existingProducts.flatMap((product) =>
          product.batches.map((batch) => batch.invoiceLineNumber)
        )
      );

      lines = lines.filter((line) =>
        existingLineNumbers.has(line.lineNumber)
      );
    }

    if (this.activeTab() === 'new') {
      const newLineNumbers = new Set(
        preview.newProducts.map((product) => product.invoiceLineNumber)
      );

      lines = lines.filter((line) =>
        newLineNumbers.has(line.lineNumber)
      );
    }

    if (search) {
      lines = lines.filter((line) =>
        line.productName.toLowerCase().includes(search)
      );
    }

    return lines;
  });

  // --------------------------------------------------
  // INITIALIZATION
  // --------------------------------------------------

  ngOnInit(): void {
    this.loadCategories();

    const importId = this.route.snapshot.queryParamMap.get('importId');

    if (importId) {
      this.loadExistingPreview(importId);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // --------------------------------------------------
  // CATEGORY DATA
  // --------------------------------------------------

  private loadCategories(): void {
    this.categoriesLoading.set(true);

    this.categoryService
      .getCategories()
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.categoriesLoading.set(false))
      )
      .subscribe({
        next: (categories) => {
          this.categories.set(
            (categories ?? []).filter((category) => category.isActive !== false)
          );
        },
        error: (error: unknown) => {
          console.error('Unable to load categories:', error);
        },
      });
  }

  // --------------------------------------------------
  // FILE UPLOAD
  // --------------------------------------------------

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.uploadError.set('');

    if (!file) {
      this.selectedFile.set(null);
      return;
    }

    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      this.uploadError.set(
        'Please upload a PDF, JPG, PNG or WebP invoice.'
      );
      input.value = '';
      this.selectedFile.set(null);
      return;
    }

    const maximumSize = 10 * 1024 * 1024;

    if (file.size > maximumSize) {
      this.uploadError.set('The invoice file must not exceed 10 MB.');
      input.value = '';
      this.selectedFile.set(null);
      return;
    }

    this.selectedFile.set(file);
  }

  protected removeSelectedFile(): void {
    if (this.isUploading()) {
      return;
    }

    this.selectedFile.set(null);
    this.uploadError.set('');
  }

  protected uploadAndGeneratePreview(): void {
    const file = this.selectedFile();

    if (!file || this.isUploading()) {
      return;
    }

    this.uploadError.set('');
    this.successMessage.set('');
    this.isUploading.set(true);

    this.billImportService
      .createPreview(file)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isUploading.set(false))
      )
      .subscribe({
        next: (response) => {
          if (!response?.success || !response.data) {
            this.uploadError.set(
              response?.message || 'Unable to generate the invoice preview.'
            );
            return;
          }

          this.setPreview(response.data);
          this.selectedFile.set(null);

          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {
              importId: response.data.importId,
            },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        },
        error: (error: unknown) => {
          console.error('Bill preview generation failed:', error);

          this.uploadError.set(
            this.getErrorMessage(
              error,
              'Unable to process this invoice. Please try again.'
            )
          );
        },
      });
  }

  // --------------------------------------------------
  // LOAD EXISTING PREVIEW
  // --------------------------------------------------

  private loadExistingPreview(importId: string): void {
    this.isUploading.set(true);
    this.uploadError.set('');

    this.billImportService
      .getPreview(importId)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isUploading.set(false))
      )
      .subscribe({
        next: (response) => {
          if (!response?.success || !response.data) {
            this.uploadError.set(
              response?.message || 'Unable to retrieve the saved preview.'
            );
            return;
          }

          this.setPreview(response.data);
        },
        error: (error: unknown) => {
          console.error('Unable to retrieve bill preview:', error);

          this.uploadError.set(
            this.getErrorMessage(
              error,
              'Unable to retrieve the invoice preview.'
            )
          );
        },
      });
  }

  private setPreview(preview: BillImportPreview): void {
    const today = this.getTodayDate();

    // Missing dates receive safe defaults. Dates extracted from the invoice
    // are retained and are never overwritten by the default calculation.
    const invoiceLines = preview.invoiceLines.map((line) => {
      const purchaseDate = line.purchaseDate || today;
      return {
        ...line,
        unit: this.normalizeMetric(line.unit) || null,
        purchaseDate,
        expiryDate: line.expiryDate || this.addMonthsToDate(purchaseDate, 2),
      };
    });

    const purchaseDateByLine = new Map(
      invoiceLines.map((line) => [line.lineNumber, line.purchaseDate])
    );
    const expiryDateByLine = new Map(
      invoiceLines.map((line) => [line.lineNumber, line.expiryDate])
    );

    const existingProducts = preview.existingProducts.map((product) => ({
      ...product,
      batches: product.batches.map((batch) => {
        const purchaseDate =
          batch.invoicePurchaseDate ||
          purchaseDateByLine.get(batch.invoiceLineNumber) ||
          today;
        return {
          ...batch,
          invoicePurchaseDate: purchaseDate,
          invoiceMetric: this.normalizeMetric(batch.invoiceMetric) || null,
          invoiceExpiryDate:
            batch.invoiceExpiryDate ||
            expiryDateByLine.get(batch.invoiceLineNumber) ||
            this.addMonthsToDate(purchaseDate, 2),
        };
      }),
    }));

    const newProducts = preview.newProducts.map((product) => {
      const purchaseDate =
        product.purchaseDate ||
        purchaseDateByLine.get(product.invoiceLineNumber) ||
        today;
      const defaultMetric = this.normalizeMetric(product.defaultMetric);
      const initialMetric = this.normalizeMetric(product.initialMetric);
      const possibleMetrics = this.uniqueMetrics([
        defaultMetric,
        initialMetric,
        ...(product.possibleMetrics ?? []),
      ]);

      return {
        ...product,
        defaultMetric,
        possibleMetrics,
        initialMetric,
        // The selected product default metric is the single source of truth
        // for conversion targets. Normalize stale draft/API targets on load.
        unitConversions: (product.unitConversions ?? []).map((conversion) => ({
          ...conversion,
          fromMetric: this.normalizeMetric(conversion.fromMetric),
          toMetric: defaultMetric,
        })),
        purchaseDate,
        expiryDate:
          product.expiryDate ||
          expiryDateByLine.get(product.invoiceLineNumber) ||
          this.addMonthsToDate(purchaseDate, 2),
      };
    });

    this.preview.set({
      ...preview,
      invoiceLines,
      existingProducts,
      newProducts,
    });

    this.activeTab.set('all');
    this.expandedBatchItemId.set(null);
    this.confirmError.set('');
    this.resolutions.set({});
    this.selectedProducts.set({});
    this.metricPickerValues.set({});
    this.existingProductPossibleMetrics.set({});
    this.conversionDrafts.set({});
  }

  /** Adds calendar months and clamps month-end dates (for example, 31 Jan). */
  private addMonthsToDate(dateValue: string, months: number): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
    if (!match) {
      return dateValue;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return dateValue;
    }

    const targetMonthIndex = month - 1 + months;
    const targetYear = year + Math.floor(targetMonthIndex / 12);
    const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const targetDay = Math.min(day, lastDayOfTargetMonth);

    return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
  }

  private metricToApiValue(metric: MetricEnum): string {
    // Keep API string values identical to the lowercase backend enum names.
    return String(MetricEnum[metric]);
  }

  protected normalizeMetric(metric: string | number | null | undefined): string {
    if (metric === null || metric === undefined || metric === '') {
      return '';
    }

    // Numeric enum values are accepted, but string values must be exact
    // lowercase backend enum names. No aliases or inferred unit conversions.
    if (typeof metric === 'number') {
      return Number.isInteger(metric) && Object.prototype.hasOwnProperty.call(METRIC_LABELS, metric)
        ? this.metricToApiValue(metric as MetricEnum)
        : '';
    }

    const value = metric.trim();
    if (!value) {
      return '';
    }

    if (/^\d+$/.test(value)) {
      const enumValue = Number(value);
      return Object.prototype.hasOwnProperty.call(METRIC_LABELS, enumValue)
        ? this.metricToApiValue(enumValue as MetricEnum)
        : '';
    }

    // AI extraction and API serializers may return enum names with different
    // casing (for example, "KG" or "Kg"). Normalize casing only; do not
    // infer aliases or map unsupported packaging terms to an enum value.
    const normalizedValue = value.toLowerCase();

    return this.metricOptions.some((option) => option.value === normalizedValue)
      ? normalizedValue
      : '';
  }

  private uniqueMetrics(metrics: Array<string | null | undefined>): string[] {
    return [...new Set(metrics
      .map((metric) => this.normalizeMetric(metric))
      .filter((metric) => metric.length > 0))];
  }

  protected availableMetrics(product: BillImportNewProduct): Array<{ value: string; label: string }> {
    const selected = new Set(this.uniqueMetrics(product.possibleMetrics ?? []));
    return this.metricOptions.filter((metric) => !selected.has(metric.value));
  }

  protected setMetricPickerValue(itemId: string, value: string): void {
    this.metricPickerValues.update((current) => ({ ...current, [itemId]: value }));
  }

  protected addPossibleMetric(itemId: string): void {
    const product = this.preview()?.newProducts.find((item) => item.itemId === itemId);
    const metric = this.normalizeMetric(this.metricPickerValues()[itemId]);
    if (!product || !metric) {
      return;
    }

    this.updateNewProductField(
      itemId,
      'possibleMetrics',
      this.uniqueMetrics([...(product.possibleMetrics ?? []), product.defaultMetric, metric])
    );
    this.metricPickerValues.update((current) => ({ ...current, [itemId]: '' }));
  }

  protected removePossibleMetric(itemId: string, metric: string): void {
    const product = this.preview()?.newProducts.find((item) => item.itemId === itemId);
    const normalizedMetric = this.normalizeMetric(metric);
    if (!product || !normalizedMetric || normalizedMetric === this.normalizeMetric(product.defaultMetric)) {
      return;
    }

    this.updateNewProductField(
      itemId,
      'possibleMetrics',
      this.uniqueMetrics((product.possibleMetrics ?? []).filter(
        (item) => this.normalizeMetric(item) !== normalizedMetric
      ))
    );
  }

  protected onNewProductMetricChange(
    itemId: string,
    field: 'defaultMetric' | 'initialMetric',
    value: string
  ): void {
    const metric = this.normalizeMetric(value);
    if (!metric) {
      return;
    }

    const product = this.preview()?.newProducts.find((item) => item.itemId === itemId);
    if (!product) {
      return;
    }

    this.updateNewProductField(itemId, field, metric);
    if (field === 'defaultMetric') {
      this.updateNewProductField(
        itemId,
        'possibleMetrics',
        this.uniqueMetrics([metric, ...(product.possibleMetrics ?? [])])
      );
      // Conversion targets are always the product's default inventory metric.
      this.updateNewProductField(
        itemId,
        'unitConversions',
        (product.unitConversions ?? []).map((conversion) => ({
          ...conversion,
          toMetric: metric,
        }))
      );
    }
  }

  private getTodayDate(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  // --------------------------------------------------
  // SPREADSHEET EDITING
  // --------------------------------------------------

  protected updateInvoiceField(
    lineNumber: number,
    field: EditableInvoiceField,
    rawValue: string
  ): void {
    const preview = this.preview();

    if (!preview) {
      return;
    }

    const numericFields: EditableInvoiceField[] = [
      'quantity',
      'weight',
      'mrp',
      'costPrice',
    ];

    let value: string | number | null = rawValue;

    if (numericFields.includes(field)) {
      if (rawValue.trim() === '') {
        value = null;
      } else {
        const parsed = Number(rawValue);

        if (!Number.isFinite(parsed) || parsed < 0) {
          return;
        }

        value = parsed;
      }
    } else if (field === 'purchaseDate' || field === 'expiryDate') {
      value = rawValue.trim() || null;
    } else {
      value = rawValue.trim();
    }

    if (field === 'productName' && !String(value).trim()) {
      return;
    }

    const updatedLines = preview.invoiceLines.map((line) => {
      if (line.lineNumber !== lineNumber) {
        return line;
      }

      const updated = { ...line, [field]: value } as BillImportInvoiceLine;
      if (field === 'unit') {
        updated.unit = this.normalizeMetric(String(value)) || null;
      }

      if (field === 'purchaseDate' && updated.purchaseDate) {
        const previousDefaultExpiry = line.purchaseDate
          ? this.addMonthsToDate(line.purchaseDate, 2)
          : null;
        if (!line.expiryDate || line.expiryDate === previousDefaultExpiry) {
          updated.expiryDate = this.addMonthsToDate(updated.purchaseDate, 2);
        }
      }

      return updated;
    });

    const editedLine = updatedLines.find(
      (line) => line.lineNumber === lineNumber
    );

    if (!editedLine) {
      return;
    }

    const updatedExistingProducts = preview.existingProducts.map((product) => ({
      ...product,
      batches: product.batches.map((batch) =>
        batch.invoiceLineNumber === lineNumber
          ? this.updateBatchFromInvoiceLine(batch, editedLine)
          : batch
      ),
    }));

    const updatedNewProducts = preview.newProducts.map((product) =>
      product.invoiceLineNumber === lineNumber
        ? this.updateNewProductFromInvoiceLine(product, editedLine)
        : product
    );

    this.preview.set({
      ...preview,
      invoiceLines: updatedLines,
      existingProducts: updatedExistingProducts,
      newProducts: updatedNewProducts,
    });

    this.confirmError.set('');
  }

  private updateBatchFromInvoiceLine(
    batch: BillImportExistingBatch,
    line: BillImportInvoiceLine
  ): BillImportExistingBatch {
    return {
      ...batch,
      invoiceProductName: line.productName,
      invoiceQuantity: line.quantity,
      invoiceMetric: line.unit,
      // Stock impact is calculated by the backend using the product's saved conversion graph.
      // Never add an invoice-unit quantity directly to default-unit stock in the browser.
      afterStockQuantity: batch.afterStockQuantity,
      invoicePurchaseDate: line.purchaseDate,
      invoiceExpiryDate: line.expiryDate,
      invoiceWeight: line.weight,
      invoiceMrp: line.mrp,
      invoiceCostPrice: line.costPrice,
    };
  }

  private updateNewProductFromInvoiceLine(
    product: BillImportNewProduct,
    line: BillImportInvoiceLine
  ): BillImportNewProduct {
    return {
      ...product,
      extractedProductName: line.productName,
      // Keep the editable new-product name in sync with the invoice line.
      productName: line.productName,
      initialQuantity: line.quantity,
      initialMetric: line.unit ?? product.initialMetric,
      purchaseDate: line.purchaseDate,
      expiryDate: line.expiryDate,
      weight: line.weight,
      mrp: line.mrp,
      costPrice: line.costPrice ?? product.costPrice,
    };
  }

  // --------------------------------------------------
  // PRODUCT RESOLUTION
  // --------------------------------------------------

  protected setResolution(
    itemId: string,
    resolution: ProductResolution
  ): void {
    this.resolutions.update((current) => ({
      ...current,
      [itemId]: resolution,
    }));

    this.confirmError.set('');
  }

  protected getResolution(itemId: string): ProductResolution | null {
    return this.resolutions()[itemId] ?? null;
  }

  protected setSelectedProduct(itemId: string, productId: string): void {
    this.selectedProducts.update((current) => ({
      ...current,
      [itemId]: productId,
    }));

    this.conversionDrafts.update((current) => ({
      ...current,
      [itemId]: [],
    }));
    const candidate = this.getSelectedCandidate(itemId);
    if (candidate) {
      this.existingProductPossibleMetrics.update((current) => ({
        ...current,
        [itemId]: this.uniqueMetrics([candidate.defaultMetric, ...(candidate.possibleMetrics ?? [])]),
      }));
    }
    this.confirmError.set('');
  }

  protected getSelectedProduct(itemId: string): string {
    return this.selectedProducts()[itemId] ?? '';
  }

  protected getExistingProduct(itemId: string) {
    return this.preview()?.existingProducts.find((item) => item.itemId === itemId) ?? null;
  }

  protected getSelectedCandidate(itemId: string) {
    const product = this.preview()?.newProducts.find((item) => item.itemId === itemId);
    const selectedProductId = this.getSelectedProduct(itemId);
    return product?.matchAlternatives.find((candidate) => candidate.productId === selectedProductId) ?? null;
  }

  protected getConversionDrafts(itemId: string): ProductUnitConversion[] {
    return this.conversionDrafts()[itemId] ?? [];
  }

  protected getExistingProductMetrics(itemId: string, defaultMetric: string, possibleMetrics: string[] = []): string[] {
    return this.uniqueMetrics(
      this.existingProductPossibleMetrics()[itemId] ?? [defaultMetric, ...(possibleMetrics ?? [])]
    );
  }

  protected availableExistingProductMetrics(itemId: string, defaultMetric: string, possibleMetrics: string[] = []): Array<{ value: string; label: string }> {
    const supported = new Set(this.getExistingProductMetrics(itemId, defaultMetric, possibleMetrics));
    return this.metricOptions.filter((option) => !supported.has(option.value));
  }

  protected addExistingProductMetric(itemId: string, defaultMetric: string, possibleMetrics: string[] = []): void {
    const metric = this.normalizeMetric(this.metricPickerValues()[itemId]);
    if (!metric) return;

    const supported = this.getExistingProductMetrics(itemId, defaultMetric, possibleMetrics);
    if (supported.includes(metric)) return;

    this.existingProductPossibleMetrics.update((current) => ({
      ...current,
      [itemId]: this.uniqueMetrics([...supported, metric]),
    }));

    // Add a blank, explicit approval row when the added metric is the invoice unit.
    const invoiceMetric = this.getInvoiceMetricForMappedItem(itemId);
    if (invoiceMetric === metric && metric !== this.normalizeMetric(defaultMetric)) {
      const conversions = this.getConversionDrafts(itemId);
      if (!conversions.some((conversion) => this.normalizeMetric(conversion.fromMetric) === metric)) {
        this.setConversionDrafts(itemId, [...conversions, { fromMetric: metric, toMetric: this.normalizeMetric(defaultMetric), conversionRate: 0 }]);
      }
    }

    this.metricPickerValues.update((current) => ({ ...current, [itemId]: '' }));
  }

  private getInvoiceMetricForMappedItem(itemId: string): string {
    const product = this.preview()?.newProducts.find((item) => item.itemId === itemId);
    return this.normalizeMetric(product?.initialMetric);
  }

  protected addExistingProductConversion(itemId: string, defaultMetric: string): void {
    const conversions = this.getConversionDrafts(itemId);
    this.setConversionDrafts(itemId, [
      ...conversions,
      { fromMetric: '', toMetric: defaultMetric, conversionRate: 0 },
    ]);
  }

  protected updateExistingProductConversion(
    itemId: string,
    index: number,
    field: keyof ProductUnitConversion,
    rawValue: string
  ): void {
    const conversions = [...this.getConversionDrafts(itemId)];
    const current = conversions[index];
    if (!current) return;

    let value: string | number = rawValue.trim();
    if (field === 'conversionRate') {
      if (rawValue.trim() === '') {
        value = 0;
      } else {
        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed) || parsed < 0) return;
        value = parsed;
      }
    } else {
      const metric = this.normalizeMetric(rawValue);
      if (!metric) return;
      value = metric;
    }

    conversions[index] = { ...current, [field]: value } as ProductUnitConversion;
    this.setConversionDrafts(itemId, conversions);
  }

  protected removeExistingProductConversion(itemId: string, index: number): void {
    this.setConversionDrafts(
      itemId,
      this.getConversionDrafts(itemId).filter((_, currentIndex) => currentIndex !== index)
    );
  }

  protected availableConversionMetrics(possibleMetrics: string[], defaultMetric: string): Array<{ value: string; label: string }> {
    const supported = new Set(this.uniqueMetrics(possibleMetrics));
    return this.metricOptions.filter(
      (option) => supported.has(option.value) && option.value !== defaultMetric
    );
  }

  private setConversionDrafts(itemId: string, conversions: ProductUnitConversion[]): void {
    this.conversionDrafts.update((current) => ({ ...current, [itemId]: conversions }));
    this.confirmError.set('');
  }

  private validateApprovedConversions(
    itemName: string,
    defaultMetricValue: string,
    possibleMetricValues: string[],
    requiredInvoiceMetrics: string[],
    conversions: ProductUnitConversion[]
  ): string | null {
    const defaultMetric = this.normalizeMetric(defaultMetricValue);
    const supportedMetrics = new Set(this.uniqueMetrics([...possibleMetricValues, defaultMetric]));
    const seenSources = new Set<string>();

    for (const conversion of conversions) {
      const fromMetric = this.normalizeMetric(conversion.fromMetric);
      const toMetric = this.normalizeMetric(conversion.toMetric);

      if (!fromMetric || !toMetric) {
        return `Select valid units for every conversion of "${itemName}".`;
      }
      if (fromMetric === defaultMetric || !supportedMetrics.has(fromMetric) || toMetric !== defaultMetric) {
        return `Conversions for "${itemName}" must use a supported non-default source metric and target "${defaultMetric}".`;
      }
      if (!Number.isFinite(conversion.conversionRate) || conversion.conversionRate <= 0) {
        return `Enter a conversion rate greater than zero for "${itemName}".`;
      }
      if (seenSources.has(fromMetric)) {
        return `Only one conversion can be entered from "${fromMetric}" for "${itemName}".`;
      }
      seenSources.add(fromMetric);
    }

    for (const invoiceMetricValue of requiredInvoiceMetrics) {
      const invoiceMetric = this.normalizeMetric(invoiceMetricValue);
      if (invoiceMetric && invoiceMetric !== defaultMetric && !seenSources.has(invoiceMetric)) {
        return `Add the admin-approved conversion from "${invoiceMetric}" to "${defaultMetric}" for "${itemName}".`;
      }
    }

    return null;
  }

  protected addUnitConversion(itemId: string): void {
    const product = this.preview()?.newProducts.find(
      (item) => item.itemId === itemId
    );

    if (!product) {
      return;
    }

    const conversions: ProductUnitConversion[] = [
      ...(product.unitConversions ?? []),
      {
        fromMetric: '',
        toMetric: this.normalizeMetric(product.defaultMetric),
        conversionRate: 0,
      },
    ];

    this.updateNewProductField(itemId, 'unitConversions', conversions);
  }

  protected removeUnitConversion(itemId: string, index: number): void {
    const product = this.preview()?.newProducts.find(
      (item) => item.itemId === itemId
    );

    if (!product) {
      return;
    }

    const conversions = (product.unitConversions ?? []).filter(
      (_, conversionIndex) => conversionIndex !== index
    );

    this.updateNewProductField(itemId, 'unitConversions', conversions);
  }

  protected updateUnitConversion(
    itemId: string,
    index: number,
    field: keyof ProductUnitConversion,
    rawValue: string
  ): void {
    const product = this.preview()?.newProducts.find(
      (item) => item.itemId === itemId
    );

    if (!product) {
      return;
    }

    const conversions = [...(product.unitConversions ?? [])];
    const current = conversions[index];

    if (!current) {
      return;
    }

    let value: string | number = rawValue.trim();

    if (field === 'conversionRate') {
      const parsed = Number(rawValue);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return;
      }
      value = parsed;
    } else if (field === 'fromMetric') {
      const normalizedMetric = this.normalizeMetric(rawValue);
      if (!normalizedMetric) {
        return;
      }
      value = normalizedMetric;
    } else if (field === 'toMetric') {
      // The target is always the selected default metric, never user-editable.
      value = this.normalizeMetric(product.defaultMetric);
    }

    conversions[index] = {
      ...current,
      [field]: value,
      toMetric: this.normalizeMetric(product.defaultMetric),
    } as ProductUnitConversion;

    this.updateNewProductField(itemId, 'unitConversions', conversions);
  }

  protected updateNewProductField<K extends keyof BillImportNewProduct>(
    itemId: string,
    field: K,
    value: BillImportNewProduct[K]
  ): void {
    const preview = this.preview();

    if (!preview) {
      return;
    }

    this.preview.set({
      ...preview,
      newProducts: preview.newProducts.map((product) => {
        if (product.itemId !== itemId) {
          return product;
        }

        const updated = { ...product, [field]: value } as BillImportNewProduct;
        if (field === 'defaultMetric') {
          const defaultMetric = this.normalizeMetric(String(value));
          updated.defaultMetric = defaultMetric;
          updated.possibleMetrics = this.uniqueMetrics([
            defaultMetric,
            ...(product.possibleMetrics ?? []),
          ]);
          updated.unitConversions = (product.unitConversions ?? []).map((conversion) => ({
            ...conversion,
            toMetric: defaultMetric,
          }));
        }
        if (field === 'purchaseDate' && typeof value === 'string' && value) {
          const previousDefaultExpiry = product.purchaseDate
            ? this.addMonthsToDate(product.purchaseDate, 2)
            : null;
          if (!product.expiryDate || product.expiryDate === previousDefaultExpiry) {
            updated.expiryDate = this.addMonthsToDate(value, 2);
          }
        }

        return updated;
      }),
    });

    this.confirmError.set('');
  }

  // --------------------------------------------------
  // EXPANDED PRODUCT DETAILS
  // --------------------------------------------------

  protected toggleBatchDetails(itemId: string): void {
    this.expandedBatchItemId.update((current) =>
      current === itemId ? null : itemId
    );
  }

  protected isBatchExpanded(itemId: string): boolean {
    return this.expandedBatchItemId() === itemId;
  }

  // --------------------------------------------------
  // FINAL VALIDATION
  // --------------------------------------------------

  private validateBeforeConfirmation(
    preview: BillImportPreview
  ): string | null {
    for (const product of preview.existingProducts) {
      for (const batch of product.batches) {
        if (!Number.isFinite(batch.invoiceQuantity) || batch.invoiceQuantity <= 0) {
          return `Enter a valid quantity for invoice line ${batch.invoiceLineNumber}.`;
        }

        if (!this.normalizeMetric(batch.invoiceMetric)) {
          return `Select a valid invoice unit for line ${batch.invoiceLineNumber}.`;
        }

          if (batch.invoiceMrp == null || batch.invoiceMrp <= 0) {
          return `Enter a valid MRP for invoice line ${batch.invoiceLineNumber}.`;
        }

        if (batch.invoiceCostPrice == null || batch.invoiceCostPrice <= 0) {
          return `Enter a valid cost price for invoice line ${batch.invoiceLineNumber}.`;
        }
      }

      const requiredMetrics = product.batches
        .filter((batch) => batch.conversionStatus === 'RequiresReview')
        .map((batch) => batch.invoiceMetric ?? '')
        .filter(Boolean);
      const conversionError = this.validateApprovedConversions(
        product.productName,
        product.defaultMetric,
        product.possibleMetrics ?? [],
        requiredMetrics,
        this.getConversionDrafts(product.itemId)
      );
      if (conversionError) return conversionError;
    }

    for (const product of preview.newProducts) {
      const resolution = this.getResolution(product.itemId);

      if (!resolution) {
        return `Choose how to handle "${product.extractedProductName}".`;
      }

      if (resolution === 'ExistingProduct') {
        if (!this.getSelectedProduct(product.itemId)) {
          return `Select an existing product for "${product.extractedProductName}".`;
        }

        // Product setup fields are not required when importing into an
        // existing inventory product. The invoice's critical batch values
        // are still validated below.
        if (!Number.isFinite(product.initialQuantity) || product.initialQuantity <= 0) {
          return `Enter a valid quantity for "${product.extractedProductName}".`;
        }

        if (!this.normalizeMetric(product.initialMetric)) {
          return `Select a valid invoice unit for "${product.extractedProductName}".`;
        }

        if (product.mrp == null || !Number.isFinite(product.mrp) || product.mrp <= 0) {
          return `Enter a valid MRP for "${product.extractedProductName}".`;
        }

        if (!Number.isFinite(product.costPrice) || product.costPrice <= 0) {
          return `Enter a valid cost price for "${product.extractedProductName}".`;
        }

        const candidate = this.getSelectedCandidate(product.itemId);
        if (!candidate) {
          return `The selected product metrics for "${product.extractedProductName}" are unavailable. Select a listed product candidate again.`;
        }

        const conversionError = this.validateApprovedConversions(
          candidate.productName,
          candidate.defaultMetric,
          this.getExistingProductMetrics(product.itemId, candidate.defaultMetric, candidate.possibleMetrics ?? []),
          product.initialMetric && product.initialMetric !== candidate.defaultMetric
            ? [product.initialMetric]
            : [],
          this.getConversionDrafts(product.itemId)
        );
        if (conversionError) return conversionError;

        continue;
      }

      // Setup fields are required only when creating a new inventory product.
      if (!product.productName.trim()) {
        return 'Enter a product name for every new product.';
      }

      if (!product.categoryId) {
        return `Select a category for "${product.productName}".`;
      }

      const defaultMetric = this.normalizeMetric(product.defaultMetric);
      if (!defaultMetric) {
        return `Select a valid default metric for "${product.productName}".`;
      }
      const configuredMetrics = new Set(
        this.uniqueMetrics(product.possibleMetrics ?? [])
      );
      configuredMetrics.add(defaultMetric);

      const conversionRows = product.unitConversions ?? [];
      for (const conversion of conversionRows) {
        const fromMetric = this.normalizeMetric(conversion.fromMetric);
        const toMetric = this.normalizeMetric(conversion.toMetric);
        if (!fromMetric || !toMetric) {
          return `Select valid units for every conversion of "${product.productName}".`;
        }
        if (!configuredMetrics.has(fromMetric) || toMetric !== defaultMetric) {
          return `Conversion units must use configured metrics and convert to the default metric for "${product.productName}".`;
        }

        if (!Number.isFinite(conversion.conversionRate) || conversion.conversionRate <= 0) {
          return `Enter a conversion rate greater than zero for "${product.productName}".`;
        }

        if (conversion.toMetric.trim().toLowerCase() !== defaultMetric) {
          return `Every additional unit must convert directly to the default metric "${product.defaultMetric}" for "${product.productName}".`;
        }
      }

      const conversionSources = new Set(
        conversionRows.map((conversion) => conversion.fromMetric.trim().toLowerCase())
      );
      const invoiceMetric = this.normalizeMetric(product.initialMetric);
      if (!invoiceMetric) {
        return `Select a valid invoice unit for "${product.productName}".`;
      }

      if (invoiceMetric !== defaultMetric && !conversionSources.has(invoiceMetric)) {
        return `Add a conversion from invoice unit "${product.initialMetric}" to "${product.defaultMetric}" for "${product.productName}".`;
      }

      for (const metric of configuredMetrics) {
        if (metric === defaultMetric) {
          continue;
        }

        if (!conversionSources.has(metric)) {
          return `Add a conversion starting from "${metric}" for "${product.productName}".`;
        }
      }

      if (!Number.isFinite(product.initialQuantity) || product.initialQuantity <= 0) {
        return `Enter a valid quantity for "${product.productName}".`;
      }

      if (!this.normalizeMetric(product.initialMetric)) {
        return `Select a valid invoice unit for "${product.productName}".`;
      }

      if (product.mrp == null || !Number.isFinite(product.mrp) || product.mrp <= 0) {
        return `Enter a valid MRP for "${product.productName}".`;
      }

      if (!Number.isFinite(product.costPrice) || product.costPrice <= 0) {
        return `Enter a valid cost price for "${product.productName}".`;
      }
    }

    if (preview.validationMessages.some(
      (message) => message.severity.toLowerCase() === 'error'
    )) {
      return 'Resolve all invoice validation errors before approval.';
    }

    return null;
  }

  // --------------------------------------------------
  // CONFIRM IMPORT
  // --------------------------------------------------

  protected confirmImport(): void {
    const preview = this.preview();

    if (!preview || this.isConfirming()) {
      return;
    }

    this.confirmError.set('');

    const validationError = this.validateBeforeConfirmation(preview);

    if (validationError) {
      this.confirmError.set(validationError);
      return;
    }

    const request: ConfirmBillImportRequest = {
      importId: preview.importId,

      existingProducts: preview.existingProducts.map((product) => ({
        itemId: product.itemId,
        productId: product.productId,

        // Existing product margins are never modified by bill onboarding.
        margins: null,
        possibleMetrics: this.uniqueMetrics([product.defaultMetric, ...(product.possibleMetrics ?? [])]),
        unitConversions: this.getConversionDrafts(product.itemId),

        batches: product.batches.map((batch) => ({
          itemId: batch.itemId,

          // Existing batches are never updated. Backend creates a new batch.
          existingBatchId: null,

          invoiceQuantity: batch.invoiceQuantity,
          invoiceMetric: batch.invoiceMetric || '',
          purchaseDate: batch.invoicePurchaseDate,
          expiryDate: batch.invoiceExpiryDate,
          weight: batch.invoiceWeight,
          mrp: batch.invoiceMrp!,
          costPrice: batch.invoiceCostPrice!,

          batchRowVersion: batch.batchRowVersion,
          stockRowVersion: batch.stockRowVersion,
        })),
      })),

      newProducts: preview.newProducts.map((product) => {
        const resolution = this.getResolution(product.itemId)!;

        return {
          itemId: product.itemId,
          resolution,
          selectedProductId:
            resolution === 'ExistingProduct'
              ? this.getSelectedProduct(product.itemId)
              : null,

          productName: product.productName,
          defaultMetric: resolution === 'ExistingProduct'
            ? this.getSelectedCandidate(product.itemId)?.defaultMetric ?? product.defaultMetric
            : product.defaultMetric,
          possibleMetrics: resolution === 'ExistingProduct'
            ? this.getExistingProductMetrics(
                product.itemId,
                this.getSelectedCandidate(product.itemId)?.defaultMetric ?? product.defaultMetric,
                this.getSelectedCandidate(product.itemId)?.possibleMetrics ?? []
              )
            : product.possibleMetrics?.length
              ? product.possibleMetrics
              : [product.defaultMetric],

          categoryId: product.categoryId ?? '',
          reorderQuantity: product.reorderQuantity,
          isActive: product.isActive,

          initialQuantity: product.initialQuantity,
          initialMetric: product.initialMetric || product.defaultMetric,
          unitConversions: resolution === 'ExistingProduct'
            ? this.getConversionDrafts(product.itemId)
            : product.unitConversions ?? [],
          purchaseDate: product.purchaseDate ?? null,
          expiryDate: product.expiryDate,
          weight: product.weight,
          mrp: product.mrp!,
          costPrice: product.costPrice,
          margins: product.margins,
        };
      }),
    };

    this.isConfirming.set(true);

    this.billImportService
      .confirmImport(preview.importId, request)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => this.isConfirming.set(false))
      )
      .subscribe({
        next: (response) => {
          if (!response?.success) {
            this.confirmError.set(
              response?.message || 'Unable to approve this supplier bill.'
            );
            return;
          }

          this.successMessage.set(
            'Supplier bill successfully onboarded into inventory.'
          );

          this.preview.set(null);
          this.selectedFile.set(null);

          void this.router.navigate(['/admin/inventory']);
        },
        error: (error: unknown) => {
          console.error('Supplier bill confirmation failed:', error);

          this.confirmError.set(
            this.getErrorMessage(
              error,
              'Unable to approve this supplier bill. Please review and try again.'
            )
          );
        },
      });
  }

  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

  protected goBack(): void {
    if (this.isUploading() || this.isConfirming()) {
      return;
    }

    void this.router.navigate(['/admin/inventory']);
  }

  // --------------------------------------------------
  // DISPLAY HELPERS
  // --------------------------------------------------

  protected formatConfidence(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(Number(value))) {
      return 'Not available';
    }

    return `${Math.round(Number(value) * 100)}%`;
  }

  protected formatNumber(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(Number(value))) {
      return '—';
    }

    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 3,
    }).format(Number(value));
  }

  protected formatCurrency(value: number | null | undefined): string {
    if (value == null || !Number.isFinite(Number(value))) {
      return '—';
    }

    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value));
  }

  protected getFileSize(file: File): string {
    if (file.size < 1024 * 1024) {
      return `${(file.size / 1024).toFixed(1)} KB`;
    }

    return `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
  }

  protected getErrorMessage(
    error: unknown,
    fallback: string
  ): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;

      if (typeof body === 'string' && body.trim()) {
        return body;
      }

      if (body?.message) {
        return body.message;
      }

      if (body?.title) {
        return body.title;
      }
    }

    if (error instanceof Error && error.message) {
      return error.message;
    }

    return fallback;
  }
}
