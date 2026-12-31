import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  NgZone,
  OnInit,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';

import {
  Category,
  CategoryService
} from '../../../core/services/category.service';

import {
  ProductInventory,
  ProductInventoryService
} from '../../../core/services/product-inventory.service';

import {
  SalesBillingService
} from '../../../core/services/sales-billing.service';

import {
  CreateSalesBillRequest,
  MetricEnum,
  METRIC_LABELS,
  SalesBillResponse,
  VoiceBillInterpretedLine,
  VoiceBillLineMatch
} from '../../../core/models/sales-billing.models';


interface BillingLine {
  productId: string;
  productSearch: string;
  productName: string;
  quantity: number;
  unit: MetricEnum;
  possibleMetrics: MetricEnum[];
  costPrice: number;
  marginPercent: number;
  sellingPrice: number;
  total: number;
  availableQuantity: number;
  stockExceeded: boolean;
  voiceWarning?: string;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEvent {
  results: SpeechRecognitionResult[];
}

interface SpeechRecognitionErrorEvent {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
}


@Component({
  selector: 'app-admin-billing',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    RouterLinkActive
  ],
  templateUrl: './billing.html',
  styleUrl: './billing.css',
})
export class BillingComponent implements OnInit {

  private readonly categoryService = inject(CategoryService);
  private readonly inventoryService = inject(ProductInventoryService);
  private readonly billingService = inject(SalesBillingService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly ngZone = inject(NgZone);

  readonly metricLabels = METRIC_LABELS;

  readonly customerTypes: Record<number, string> = {
    0: 'Admin',
    1: 'Salesman',
    2: 'Diamond',
    3: 'Gold',
    4: 'Silver',
    5: 'Customer',
  };

  categories: Category[] = [];

  products: ProductInventory[] = [];

  // Start with no product rows.
  billItems: BillingLine[] = [];

  customerName = '';
  selectedCustomerType = 5;

  tenantName = 'Loading...';

  billDate = this.getTodayDate();

  loadingCategories = false;
  loadingProducts = false;
  loadingTenant = false;

  savingBill = false;

  errorMessage = '';
  successMessage = '';

  savedBill: SalesBillResponse | null = null;

  activeMic: 'customer' | 'bill' | number | null = null;

  voiceProcessing = false;
  voiceTranscript = '';
  voiceTextInput = '';
  voiceLanguage: 'en-IN' | 'hi-IN' = 'hi-IN';
  voiceWarnings: string[] = [];

  private activeRecognition: SpeechRecognitionInstance | null = null;


  // --------------------------------------------------
  // INITIALIZATION
  // --------------------------------------------------

  ngOnInit(): void {
    // These requests start independently.
    // Tenant loading does not depend on product search or inventory.
    this.loadTenantInfo();
    this.loadCategoriesAndProducts();
  }


  // --------------------------------------------------
  // BILL CALCULATIONS
  // --------------------------------------------------

  get grandTotal(): number {
    return this.roundMoney(
      this.billItems.reduce(
        (sum, item) => sum + item.total,
        0
      )
    );
  }

  get populatedItemCount(): number {
    return this.billItems.filter(
      item => !!item.productId
    ).length;
  }

  get hasStockErrors(): boolean {
    return this.billItems.some(
      item => !!item.productId && (
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > item.availableQuantity
      )
    );
  }

  get billNumberDisplay(): string {
    return this.savedBill?.billSerialNumber || 'Generated on save';
  }


  // --------------------------------------------------
  // TENANT INFORMATION
  // --------------------------------------------------

  loadTenantInfo(): void {
    this.loadingTenant = true;
    this.tenantName = 'Loading...';

    this.billingService.getTenantInfo()
      .pipe(
        finalize(() => {
          this.loadingTenant = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: tenant => {
          this.ngZone.run(() => {
            this.tenantName = tenant?.name?.trim() || '—';
            this.cdr.detectChanges();
          });
        },

        error: error => {
          console.error(
            'Failed to load tenant information.',
            error
          );

          this.ngZone.run(() => {
            this.tenantName = 'Unable to load tenant';
            this.cdr.detectChanges();
          });
        }
      });
  }


  // --------------------------------------------------
  // INVENTORY LOADING
  // --------------------------------------------------

  loadCategoriesAndProducts(): void {
    this.loadingCategories = true;
    this.loadingProducts = true;

    this.categoryService.getCategories()
      .pipe(
        map(items =>
          (items ?? []).filter(
            item => item.isActive !== false
          )
        ),
        finalize(() => {
          this.loadingCategories = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: categories => {
          this.categories = categories;

          if (!categories.length) {
            this.products = [];
            this.loadingProducts = false;
            this.cdr.markForCheck();
            return;
          }

          forkJoin(
            categories.map(category =>
              this.inventoryService
                .getCategoryInventory(category.categoryId)
                .pipe(
                  catchError(error => {
                    console.error(
                      `Failed to load products for ${category.name}`,
                      error
                    );

                    return of([] as ProductInventory[]);
                  })
                )
            )
          )
            .pipe(
              finalize(() => {
                this.loadingProducts = false;
                this.cdr.markForCheck();
              })
            )
            .subscribe({
              next: results => {
                const uniqueProducts =
                  new Map<string, ProductInventory>();

                results.flat().forEach(product => {
                  if (
                    product.isActive &&
                    product.availableQuantity > 0
                  ) {
                    uniqueProducts.set(
                      product.productId,
                      product
                    );
                  }
                });

                this.products = [
                  ...uniqueProducts.values()
                ].sort(
                  (a, b) => a.name.localeCompare(b.name)
                );

                this.cdr.markForCheck();
              },

              error: error => {
                console.error(
                  'Failed to load inventory products.',
                  error
                );

                this.errorMessage =
                  'Unable to load inventory products.';
              }
            });
        },

        error: error => {
          console.error(
            'Failed to load categories.',
            error
          );

          this.loadingProducts = false;
          this.products = [];

          this.errorMessage =
            'Unable to load product categories.';

          this.cdr.markForCheck();
        }
      });
  }


  // --------------------------------------------------
  // PRODUCT SELECTION
  // --------------------------------------------------

  onProductSearch(
    item: BillingLine,
    value: string
  ): void {
    item.productSearch = value;

    const searchValue = value.trim().toLowerCase();

    const product = this.products.find(
      x => x.name.trim().toLowerCase() === searchValue
    );

    if (!product) {
      if (!searchValue) {
        this.resetLine(item);
      } else if (item.productId) {
        this.resetLine(item);
        item.productSearch = value;
      }

      return;
    }

    const duplicate = this.billItems.some(
      other =>
        other !== item &&
        other.productId === product.productId
    );

    if (duplicate) {
      this.errorMessage =
        `${product.name} is already added to this bill.`;

      this.resetLine(item);
      return;
    }

    const metrics = this.mapMetrics(
      product.possibleMetrics
    );

    if (!metrics.length) {
      this.errorMessage =
        `No valid units are configured for ${product.name}.`;

      this.resetLine(item);
      return;
    }

    this.errorMessage = '';

    const defaultUnit = this.mapMetric(
      product.defaultMetric
    );

    item.productId = product.productId;
    item.productName = product.name;
    item.productSearch = product.name;

    item.possibleMetrics = metrics;

    item.unit = defaultUnit !== null && metrics.includes(defaultUnit)
      ? defaultUnit
      : metrics[0];

    item.costPrice = Number(
      product.costPrice ?? 0
    );

    item.availableQuantity = Number(
      product.availableQuantity ?? 0
    );
    item.stockExceeded =
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > item.availableQuantity;

    item.marginPercent = this.getProductMargin(
      product,
      this.selectedCustomerType
    );

    this.recalculateLine(item);
  }


  // --------------------------------------------------
  // PRODUCT ROW MANAGEMENT
  // --------------------------------------------------

  addProductRow(): void {
    if (this.savingBill || this.savedBill) {
      return;
    }

    this.billItems = [
      ...this.billItems,
      this.createEmptyLine()
    ];
  }

  removeItem(index: number): void {
    if (this.savingBill || this.savedBill) {
      return;
    }

    this.billItems = this.billItems.filter(
      (_, itemIndex) => itemIndex !== index
    );
  }


  // --------------------------------------------------
  // CUSTOMER TYPE AND MARGINS
  // --------------------------------------------------

  onCustomerTypeChange(): void {
    this.billItems.forEach(item => {
      if (!item.productId) {
        return;
      }

      const product = this.products.find(
        x => x.productId === item.productId
      );

      if (!product) {
        return;
      }

      item.marginPercent = this.getProductMargin(
        product,
        this.selectedCustomerType
      );

      this.recalculateLine(item);
    });
  }


  // --------------------------------------------------
  // QUANTITY, MARGIN AND UNIT
  // --------------------------------------------------

  updateQuantity(item: BillingLine): void {
    if (
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0
    ) {
      item.quantity = 1;
    }

    item.stockExceeded =
      item.quantity > item.availableQuantity;

    if (item.stockExceeded) {
      this.errorMessage =
        `Only ${item.availableQuantity} available for ${item.productName}. Reduce the quantity to continue.`;
    } else if (!this.hasStockErrors) {
      this.errorMessage = '';
    }

    this.recalculateLine(item);
  }

  updateMargin(item: BillingLine): void {
    if (!Number.isFinite(item.marginPercent)) {
      item.marginPercent = 0;
    }

    item.marginPercent = Math.max(
      0,
      Math.min(100, item.marginPercent)
    );

    this.recalculateLine(item);
  }

  updateUnit(
    item: BillingLine,
    value: number
  ): void {
    if (
      item.possibleMetrics.includes(
        value as MetricEnum
      )
    ) {
      item.unit = value as MetricEnum;
    }
  }


  // --------------------------------------------------
  // VOICE INPUT
  // --------------------------------------------------

  startVoiceInput(
    target: 'customer' | 'product',
    item?: BillingLine,
    index?: number
  ): void {
    if (this.savingBill || this.savedBill || this.voiceProcessing) {
      return;
    }

    this.startSpeechRecognition(target, item, index);
  }

  /**
   * Captures one complete spoken bill. AI extracts product details,
   * then the matching endpoint resolves products against tenant inventory.
   */
  startSpeakBill(): void {
    if (
      this.savingBill ||
      this.savedBill ||
      this.voiceProcessing ||
      this.loadingProducts
    ) {
      return;
    }

    if (!this.products.length) {
      this.errorMessage = 'Inventory is not ready. Please wait for products to load.';
      return;
    }

    this.startSpeechRecognition('bill');
  }

  processTypedBill(): void {
    if (
      this.savingBill ||
      this.savedBill ||
      this.voiceProcessing ||
      this.loadingProducts
    ) {
      return;
    }

    const instruction = this.voiceTextInput.trim();

    if (!instruction) {
      this.errorMessage = 'Type the products, quantities and units you want to add.';
      return;
    }

    if (!this.products.length) {
      this.errorMessage = 'Inventory is not ready. Please wait for products to load.';
      return;
    }

    this.voiceTranscript = instruction;
    this.processVoiceBillTranscript(instruction);
  }

  private startSpeechRecognition(
    target: 'customer' | 'product' | 'bill',
    item?: BillingLine,
    index?: number
  ): void {
    const speechWindow = window as SpeechRecognitionWindow;
    const SpeechRecognition =
      speechWindow.SpeechRecognition ||
      speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      this.errorMessage =
        'Voice input is not supported in this browser. Please use Chrome or Edge.';
      return;
    }

    if (this.activeRecognition) {
      this.stopVoiceInput();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = this.voiceLanguage;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    this.activeRecognition = recognition;
    this.activeMic =
      target === 'customer'
        ? 'customer'
        : target === 'bill'
          ? 'bill'
          : (index ?? null);

    this.errorMessage = '';
    this.successMessage = '';

    recognition.onresult = event => {
      const transcript = this.cleanVoiceTranscript(event.results[0]?.[0]?.transcript ?? '');

      if (!transcript) {
        this.ngZone.run(() => {
          this.errorMessage = 'No speech was recognized. Please try again.';
          this.cdr.detectChanges();
        });
        return;
      }

      this.ngZone.run(() => {
        if (target === 'customer') {
          this.customerName = transcript;
        } else if (target === 'product' && item) {
          item.productSearch = transcript;
          this.onProductSearch(item, transcript);
        } else if (target === 'bill') {
          this.voiceTranscript = transcript;
          this.voiceTextInput = transcript;
          this.processVoiceBillTranscript(transcript);
        }

        this.cdr.detectChanges();
      });
    };

    recognition.onerror = event => {
      this.ngZone.run(() => {
        if (event.error === 'not-allowed') {
          this.errorMessage =
            'Please allow microphone access to use voice input.';
        } else if (event.error !== 'aborted') {
          this.errorMessage =
            'Could not recognize your voice. Please try again.';
        }

        this.activeMic = null;
        this.activeRecognition = null;
        this.cdr.detectChanges();
      });
    };

    recognition.onend = () => {
      this.ngZone.run(() => {
        this.activeMic = null;
        this.activeRecognition = null;
        this.cdr.detectChanges();
      });
    };

    try {
      recognition.start();
    } catch (error) {
      console.error('Unable to start speech recognition.', error);
      this.activeMic = null;
      this.activeRecognition = null;
      this.errorMessage = 'Unable to start voice input.';
    }
  }

  private processVoiceBillTranscript(transcript: string): void {
    if (this.voiceProcessing || this.savingBill || this.savedBill) {
      return;
    }

    this.voiceProcessing = true;
    this.voiceWarnings = [];
    this.errorMessage = '';
    this.successMessage = '';

    this.billingService
      .interpretVoiceBill({
        transcript,
        language: this.voiceLanguage
      })
      .pipe(
        switchMap(response => {
          if (!response?.success || !response.data) {
            throw new Error(
              response?.message || 'Unable to interpret the spoken bill.'
            );
          }

          const interpretedLines = response.data.items ?? [];
          this.voiceWarnings = [...(response.data.warnings ?? [])];

          if (!interpretedLines.length) {
            throw new Error(
              'No product lines were recognized. Please try speaking the bill again.'
            );
          }

          const matchingLines = interpretedLines
            .filter(line => !!line.productDescription?.trim())
            .map(line => ({
              lineNumber: line.lineNumber,
              productDescription: line.productDescription.trim(),
              quantity: line.quantity && line.quantity > 0 ? line.quantity : 1,
              unit: line.unit ?? null
            }));

          if (!matchingLines.length) {
            throw new Error('No product descriptions were recognized.');
          }

          return this.billingService.matchVoiceBill({
            items: matchingLines
          }).pipe(
            map(matchResponse => {
              if (!matchResponse?.success || !matchResponse.data) {
                throw new Error(
                  matchResponse?.message || 'Unable to match spoken products with inventory.'
                );
              }

              return {
                interpretedLines,
                matches: matchResponse.data.items ?? []
              };
            })
          );
        }),
        finalize(() => {
          this.voiceProcessing = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: result => {
          this.ngZone.run(() => {
            this.addInterpretedVoiceLines(
              result.interpretedLines,
              result.matches
            );
            this.cdr.detectChanges();
          });
        },
        error: error => {
          console.error('Voice bill processing failed.', error);
          this.ngZone.run(() => {
            this.errorMessage =
              error?.error?.message ||
              error?.message ||
              'Unable to process the spoken bill. Please try again.';
            this.cdr.detectChanges();
          });
        }
      });
  }

  private addInterpretedVoiceLines(
    interpretedLines: VoiceBillInterpretedLine[],
    matches: VoiceBillLineMatch[]
  ): void {
    const addedLines: BillingLine[] = [];

    for (const interpreted of interpretedLines) {
      const description = interpreted.productDescription?.trim();

      if (!description) {
        this.voiceWarnings.push(
          `Line ${interpreted.lineNumber}: product name could not be identified.`
        );
        continue;
      }

      const match = matches.find(
        item => item.lineNumber === interpreted.lineNumber
      );

      const matchedProduct = this.resolveMatchedInventoryProduct(match);
      const line = this.createEmptyLine();

      line.productSearch = description;
      line.quantity =
        interpreted.quantity && interpreted.quantity > 0
          ? interpreted.quantity
          : 1;

      if (!interpreted.quantity || interpreted.quantity <= 0) {
        line.voiceWarning = 'Please confirm the quantity.';
      }

      if (interpreted.warnings?.length) {
        line.voiceWarning = [
          line.voiceWarning,
          ...interpreted.warnings
        ].filter(Boolean).join(' ');
      }

      if (matchedProduct) {
        const duplicate = this.billItems.some(
          existing => existing.productId === matchedProduct.productId
        ) || addedLines.some(
          existing => existing.productId === matchedProduct.productId
        );

        if (duplicate) {
          line.voiceWarning = [
            line.voiceWarning,
            'This product is already present in the bill. Check whether the quantity should be combined.'
          ].filter(Boolean).join(' ');
        } else {
          this.onProductSearch(line, matchedProduct.name);
        }
      } else {
        const status = match?.match?.matchStatus;
        line.voiceWarning = [
          line.voiceWarning,
          status === 'NeedsReview'
            ? 'Product match needs review. Please select the correct inventory product.'
            : 'No inventory product matched. Please select the correct product.'
        ].filter(Boolean).join(' ');
      }

      if (interpreted.unit) {
        const requestedUnit = this.mapMetric(interpreted.unit);
        if (
          requestedUnit !== null &&
          line.possibleMetrics.includes(requestedUnit)
        ) {
          line.unit = requestedUnit;
        } else if (matchedProduct) {
          line.voiceWarning = [
            line.voiceWarning,
            `The spoken unit "${interpreted.unit}" is not configured for this product. Please confirm the unit.`
          ].filter(Boolean).join(' ');
        } else {
          line.voiceWarning = [
            line.voiceWarning,
            `Please confirm the unit "${interpreted.unit}" after selecting the product.`
          ].filter(Boolean).join(' ');
        }
      } else {
        line.voiceWarning = [
          line.voiceWarning,
          'Please confirm the unit.'
        ].filter(Boolean).join(' ');
      }

      this.recalculateLine(line);
      addedLines.push(line);
    }

    this.billItems = [...this.billItems, ...addedLines];

    if (addedLines.length) {
      this.successMessage =
        `${addedLines.length} spoken product line(s) added. Please review the details before saving.`;
    } else {
      this.errorMessage =
        'No usable product lines were added. Please review the transcript and try again.';
    }
  }

  private resolveMatchedInventoryProduct(
    lineMatch?: VoiceBillLineMatch
  ): ProductInventory | undefined {
    const result = lineMatch?.match;

    if (!result) {
      return undefined;
    }

    // Only auto-select a product when the backend matcher has explicitly
    // classified the result as high-confidence "Matched".
    // NeedsReview and NewProductCandidate must remain editable for admin review.
    if (result.matchStatus?.toLowerCase() !== 'matched') {
      return undefined;
    }

    const suggestedName = result.suggestedProductName
      ?.trim()
      .toLowerCase();

    if (!suggestedName) {
      return undefined;
    }

    return this.products.find(
      product => product.name.trim().toLowerCase() === suggestedName
    );
  }

  stopVoiceInput(): void {
    if (!this.activeRecognition) {
      return;
    }

    this.activeRecognition.stop();
    this.activeRecognition = null;
    this.activeMic = null;
  }

  isMicActive(
    target: 'customer' | 'product' | 'bill',
    index?: number
  ): boolean {
    return target === 'customer'
      ? this.activeMic === 'customer'
      : target === 'bill'
        ? this.activeMic === 'bill'
        : this.activeMic === index;
  }

  // --------------------------------------------------
  // CLEAR BILL
  // --------------------------------------------------

  clearBill(): void {
    if (this.savingBill) {
      return;
    }

    this.stopVoiceInput();

    this.billItems = [];

    this.customerName = '';
    this.selectedCustomerType = 5;

    this.billDate = this.getTodayDate();

    this.savedBill = null;
    this.voiceTranscript = '';
    this.voiceWarnings = [];

    this.errorMessage = '';
    this.successMessage = '';
  }


  // --------------------------------------------------
  // SAVE BILL
  // --------------------------------------------------

  saveBill(printAfterSave = false, printWindow: Window | null = null): void {
    this.errorMessage = '';
    this.successMessage = '';

    const customerName = this.customerName.trim();

    const items = this.billItems.filter(
      item => !!item.productId
    );

    if (!customerName) {
      this.errorMessage =
        'Please enter the customer name.';
      printWindow?.close();
      return;
    }

    if (!items.length) {
      this.errorMessage =
        'Please add at least one product.';
      printWindow?.close();
      return;
    }

    if (items.some(item =>
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      item.quantity > item.availableQuantity
    )) {
      this.billItems.forEach(item => {
        if (item.productId) {
          item.stockExceeded =
            !Number.isFinite(item.quantity) ||
            item.quantity <= 0 ||
            item.quantity > item.availableQuantity;
        }
      });
      this.errorMessage =
        'One or more quantities exceed available stock. Reduce the highlighted quantities before saving.';
      printWindow?.close();
      return;
    }

    if (items.some(item => !item.possibleMetrics.includes(item.unit))) {
      this.errorMessage =
        'Please select a valid unit for each product.';
      printWindow?.close();
      return;
    }

    const request: CreateSalesBillRequest = {
      requestId: this.createRequestId(),
      customerName,
      customerType: this.selectedCustomerType,
      billDate: this.billDate,

      items: items.map(item => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unit: item.unit,
        marginPercent: Number(item.marginPercent)
      }))
    };

    this.savingBill = true;

    this.billingService.createBill(request)
      .pipe(
        finalize(() => {
          this.savingBill = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: response => {
          if (!response?.success || !response.data) {
            this.errorMessage =
              response?.message ||
              'Unable to save the bill.';
            printWindow?.close();
            return;
          }

          this.savedBill = response.data;

          this.successMessage =
            `Bill ${response.data.billSerialNumber} saved successfully.`;

          this.cdr.markForCheck();

          // Print only after the backend confirms the bill was saved.
          // The save endpoint performs the stock deduction exactly once.
          if (printAfterSave) {
            this.loadAndPrintSavedBill(printWindow);
          }
        },

        error: error => {
          console.error(
            'Failed to save sales bill.',
            error
          );

          this.errorMessage =
            error?.error?.message ||
            'Unable to save the bill. Please try again.';

          printWindow?.close();
        }
      });
  }


  // --------------------------------------------------
  // PRINT SAVED BILL
  // --------------------------------------------------

  printSavedBill(): void {
    this.errorMessage = '';
    this.successMessage = '';

    // Open the print window synchronously from the button click.
    // Opening it after an HTTP response can be blocked by the browser.
    const printWindow = window.open('', '_blank', 'width=900,height=700');

    if (!printWindow) {
      this.errorMessage =
        'The print window was blocked. Please allow pop-ups for this site and try again.';
      return;
    }

    // First-time Print Bill saves first. Reprinting an existing bill
    // only retrieves the saved invoice and never creates another bill.
    if (!this.savedBill?.billingLogId) {
      this.saveBill(true, printWindow);
      return;
    }

    this.loadAndPrintSavedBill(printWindow);
  }

  private loadAndPrintSavedBill(printWindow: Window | null): void {
    const billingLogId = this.savedBill?.billingLogId;

    if (!billingLogId) {
      printWindow?.close();
      this.errorMessage =
        'The bill was not saved successfully. Please try again.';
      return;
    }

    this.billingService
      .getInvoiceForPrint(billingLogId)
      .subscribe({
        next: response => {
          if (!response?.success || !response.data) {
            printWindow?.close();
            this.errorMessage =
              response?.message ||
              'The bill was saved, but the invoice could not be prepared for printing.';
            return;
          }

          this.printInvoice(response.data, printWindow);
        },

        error: error => {
          printWindow?.close();
          console.error('Failed to load invoice for printing.', error);

          this.errorMessage =
            error?.error?.message ||
            'The bill was saved, but the invoice could not be prepared for printing.';
        }
      });
  }

  // --------------------------------------------------
  // UNIT LABEL
  // --------------------------------------------------

  getMetricLabel(metric: MetricEnum): string {
    return this.metricLabels[metric] ?? String(metric);
  }


  // --------------------------------------------------
  // INTERNAL BILLING HELPERS
  // --------------------------------------------------

  private createEmptyLine(): BillingLine {
    return {
      productId: '',
      productSearch: '',
      productName: '',
      quantity: 1,
      unit: MetricEnum.pcs,
      possibleMetrics: [MetricEnum.pcs],
      costPrice: 0,
      marginPercent: 0,
      sellingPrice: 0,
      total: 0,
      availableQuantity: 0,
      stockExceeded: false,
      voiceWarning: ''
    };
  }

  private resetLine(item: BillingLine): void {
    Object.assign(
      item,
      this.createEmptyLine()
    );
  }

  private recalculateLine(item: BillingLine): void {
    item.sellingPrice = this.roundMoney(
      Number(item.costPrice || 0) *
      (1 + Number(item.marginPercent || 0) / 100)
    );

    item.total = this.roundMoney(
      item.sellingPrice *
      Number(item.quantity || 0)
    );
  }

  private getProductMargin(
    product: ProductInventory,
    customerType: number
  ): number {
    const margins = product.margins;

    if (!margins) {
      return 0;
    }

    const values: Record<number, number | null> = {
      0: margins.marginAdmin,
      1: margins.marginSalesman,
      2: margins.marginDiamondRetailer,
      3: margins.marginGoldRetailer,
      4: margins.marginSilverRetailer,
      5: margins.marginCustomer
    };

    return Number(values[customerType] ?? 0);
  }

  private mapMetrics(
    metrics: string[] | null | undefined
  ): MetricEnum[] {
    if (!metrics?.length) {
      return [];
    }

    return [
      ...new Set(
        metrics
          .map(value => this.mapMetric(value))
          .filter((value): value is MetricEnum => value !== null)
      )
    ];
  }

  private mapMetric(
    value: string | number | null | undefined
  ): MetricEnum | null {
    const validMetrics = [
      MetricEnum.pcs,
      MetricEnum.kg,
      MetricEnum.g,
      MetricEnum.dozen,
      MetricEnum.petti,
      MetricEnum.bag,
      MetricEnum.box,
      MetricEnum.jar,
      MetricEnum.laddi,
      MetricEnum.hanger
    ];

    if (typeof value === 'number') {
      return Number.isInteger(value) &&
        validMetrics.includes(value as MetricEnum)
        ? value as MetricEnum
        : null;
    }

    const normalized = String(value ?? '').trim();

    const metricByName: Record<string, MetricEnum> = {
      pcs: MetricEnum.pcs,
      kg: MetricEnum.kg,
      g: MetricEnum.g,
      dozen: MetricEnum.dozen,
      petti: MetricEnum.petti,
      bag: MetricEnum.bag,
      box: MetricEnum.box,
      jar: MetricEnum.jar,
      laddi: MetricEnum.laddi,
      hanger: MetricEnum.hanger
    };

    return metricByName[normalized] ?? null;
  }

  private roundMoney(value: number): number {
    return Math.round(
      (value + Number.EPSILON) * 100
    ) / 100;
  }

  private getTodayDate(): string {
    const now = new Date();

    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  private createRequestId(): string {
    return globalThis.crypto.randomUUID();
  }


  // --------------------------------------------------
  // INVOICE PRINTING
  // --------------------------------------------------

  private printInvoice(invoice: {
    tenantName: string;
    billSerialNumber: string;
    billDate: string;
    customerName: string;
    items: {
      rowNumber: number;
      productName: string;
      quantity: number;
      unit: MetricEnum;
      sellingPrice: number;
      total: number;
    }[];
    grandTotal: number;
  }, targetWindow: Window | null = null): void {

    const rows = invoice.items.map(item => `
      <tr>
        <td>${item.rowNumber}</td>
        <td>${this.escapeHtml(item.productName)}</td>
        <td>${item.quantity}</td>
        <td>${this.escapeHtml(this.getMetricLabel(item.unit))}</td>
        <td>₹${item.sellingPrice.toFixed(2)}</td>
        <td>₹${item.total.toFixed(2)}</td>
      </tr>
    `).join('');

    const win = targetWindow ?? window.open(
      '',
      '_blank',
      'width=900,height=700'
    );

    if (!win) {
      this.errorMessage =
        'The print window was blocked. Please allow pop-ups and try again.';

      return;
    }

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>
            Invoice ${this.escapeHtml(invoice.billSerialNumber)}
          </title>

          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 32px;
              color: #302638;
            }

            h1 {
              color: #8000b9;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 24px;
            }

            th, td {
              border: 1px solid #ddd;
              padding: 10px;
              text-align: left;
            }

            th {
              background: #f3e5fb;
            }

            .total {
              text-align: right;
              margin-top: 24px;
              font-size: 20px;
              font-weight: bold;
            }
          </style>
        </head>

        <body>
          <h1>${this.escapeHtml(invoice.tenantName)}</h1>

          <h2>Sales Invoice</h2>

          <p>
            <b>Bill No:</b>
            ${this.escapeHtml(invoice.billSerialNumber)}
            <br>

            <b>Date:</b>
            ${this.escapeHtml(invoice.billDate)}
            <br>

            <b>Customer:</b>
            ${this.escapeHtml(invoice.customerName)}
          </p>

          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Product</th>
                <th>Qty</th>
                <th>Unit</th>
                <th>Price</th>
                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              ${rows}
            </tbody>
          </table>

          <div class="total">
            Grand Total: ₹${invoice.grandTotal.toFixed(2)}
          </div>

          <script>
            window.onload = () => window.print();
          </script>
        </body>
      </html>
    `);

    win.document.close();
  }


  private escapeHtml(value: string): string {
    return String(value ?? '').replace(
      /[&<>"']/g,
      character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[character] ?? character)
    );
  }

  private cleanVoiceTranscript(value: string): string {
  return value
    .replace(/[?？]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
}

