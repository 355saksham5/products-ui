// ==========================================
// SUPPLIER BILL IMPORT PREVIEW
// ==========================================

export interface BillImportPreview {
  importId: string;
  fileName: string;
  documentContext: BillImportDocumentContext;
  invoiceLines: BillImportInvoiceLine[];
  existingProducts: BillImportExistingProduct[];
  newProducts: BillImportNewProduct[];
  summary: BillImportSummary;
  validationMessages: BillImportValidationMessage[];
}

export interface BillImportDocumentContext {
  layoutSummary: string | null;
  tableHeaders: string[];
  sharedConventions: string[];
  relevantNotes: string[];
}

export interface BillImportInvoiceLine {
  lineNumber: number;
  productName: string;
  quantity: number;
  unit: string | null;
  purchaseDate: string | null;
  expiryDate: string | null;
  weight: number | null;
  weightUnit: string | null;
  categoryName: string | null;
  categoryConfidence: number | null;
  categoryEvidence: string | null;
  packQuantity: number | null;
  packUnit: string | null;
  metricRelationship: string | null;
  packagingEvidence: string | null;
  packagingConfidence: number | null;
  mrp: number | null;
  costPrice: number | null;
  warnings: string[];
}

export interface BillImportExistingProduct {
  itemId: string;
  productId: string;
  productName: string;
  /** Canonical inventory metric configured on the existing product. */
  defaultMetric: string;
  /** Canonical metrics supported by the existing product. */
  possibleMetrics: string[];
  matchStatus: string;
  matchConfidence: number | null;
  matchReason: string | null;
  matchAlternatives: BillImportProductMatchAlternative[];
  margins: BillImportMargin;
  batches: BillImportExistingBatch[];
  validationMessages: BillImportValidationMessage[];
}

export interface BillImportExistingBatch {
  itemId: string;
  existingBatchId: string | null;
  isNewBatch: boolean;
  invoiceLineNumber: number;
  invoiceProductName: string | null;

  beforeStockQuantity: number;
  invoiceQuantity: number;
  invoiceMetric: string | null;
  /** Canonical metric in which this product's stock is maintained. */
  inventoryMetric: string;
  /** Backend-calculated rate. Zero while conversion requires review. */
  conversionRateToInventoryMetric: number;
  /** Backend-calculated quantity. Zero while conversion requires review. */
  convertedQuantity: number;
  conversionStatus: 'Verified' | 'NotRequired' | 'RequiresReview' | string;
  afterStockQuantity: number;

  beforePurchaseDate: string | null;
  invoicePurchaseDate: string | null;
  afterPurchaseDate: string | null;

  beforeExpiryDate: string | null;
  invoiceExpiryDate: string | null;
  afterExpiryDate: string | null;

  beforeWeight: number | null;
  invoiceWeight: number | null;
  afterWeight: number | null;
  weightUnit: string | null;

  packQuantity: number | null;
  packUnit: string | null;
  metricRelationship: string | null;
  packagingEvidence: string | null;
  packagingConfidence: number | null;

  beforeMrp: number | null;
  invoiceMrp: number | null;
  afterMrp: number | null;

  beforeCostPrice: number | null;
  invoiceCostPrice: number | null;
  afterCostPrice: number | null;

  batchRowVersion: string | null;
  stockRowVersion: string | null;
  validationMessages: BillImportValidationMessage[];
}

export interface ProductUnitConversion {
  fromMetric: string;
  toMetric: string;
  conversionRate: number;
}

export interface BillImportNewProduct {
  itemId: string;
  invoiceLineNumber: number;
  extractedProductName: string;
  productName: string;
  defaultMetric: string;
  possibleMetrics: string[];
  unitConversions: ProductUnitConversion[];
  categoryName: string | null;
  categoryConfidence: number | null;
  categoryEvidence: string | null;
  categoryId: string | null;
  reorderQuantity: number;
  isActive: boolean;

  matchStatus: string;
  matchConfidence: number;
  suggestedCandidateKey: string | null;
  suggestedProductId: string | null;
  matchReason: string | null;
  matchAlternatives: BillImportProductMatchAlternative[];

  initialQuantity: number;
  initialMetric: string;
  initialConversionRateToDefaultMetric: number;
  convertedInitialQuantity: number;
  initialConversionStatus: 'Verified' | 'NotRequired' | 'RequiresReview' | string;
  weight: number | null;
  weightUnit: string | null;
  packQuantity: number | null;
  packUnit: string | null;
  metricRelationship: string | null;
  packagingEvidence: string | null;
  packagingConfidence: number | null;
  purchaseDate: string | null;
  expiryDate: string | null;
  mrp: number | null;
  costPrice: number;

  margins: BillImportMargin;
  validationMessages: BillImportValidationMessage[];
}

export interface BillImportProductMatchAlternative {
  candidateKey: string;
  productId: string;
  productName: string;
  /** Canonical inventory metric configured on this candidate product. */
  defaultMetric: string;
  /** Canonical metrics supported by this candidate product. */
  possibleMetrics: string[];
  confidence: number;
  reason: string;
}

export interface BillImportMargin {
  marginAdmin: number;
  marginSalesman: number;
  marginDiamondRetailer: number;
  marginGoldRetailer: number;
  marginSilverRetailer: number;
  marginCustomer: number;
}

export interface BillImportSummary {
  totalInvoiceItems: number;
  existingProducts: number;
  newProducts: number;
  newBatches: number;
  updatedBatches: number;
  itemsNeedingReview: number;
  validationErrors: number;
  validationWarnings: number;
}

export interface BillImportValidationMessage {
  code: string;
  severity: string;
  message: string;
  itemId: string | null;
  field: string | null;
}

// ==========================================
// CONFIRM IMPORT REQUEST
// ==========================================

export interface ConfirmBillImportRequest {
  importId: string;
  existingProducts: ConfirmExistingProductImport[];
  newProducts: ConfirmNewProductImport[];
}

export interface ConfirmExistingProductImport {
  itemId: string;
  productId: string;
  margins: BillImportMargin | null;
  /** Complete admin-approved metric list; existing metrics cannot be removed here. */
  possibleMetrics: string[];
  /** Only explicitly admin-approved rules are sent for persistence. */
  unitConversions: ProductUnitConversion[];
  batches: ConfirmBatchImport[];
}

export interface ConfirmBatchImport {
  itemId: string;
  existingBatchId: string | null;
  invoiceQuantity: number;
  invoiceMetric: string;
  purchaseDate: string | null;
  expiryDate: string | null;
  weight: number | null;
  mrp: number;
  costPrice: number;
  batchRowVersion: string | null;
  stockRowVersion: string | null;
}

export interface ConfirmNewProductImport {
  itemId: string;
  resolution: 'NewProduct' | 'ExistingProduct';
  selectedProductId: string | null;
  productName: string;
  defaultMetric: string;
  possibleMetrics: string[];
  unitConversions: ProductUnitConversion[];
  categoryId: string;
  reorderQuantity: number;
  isActive: boolean;
  initialQuantity: number;
  initialMetric: string;
  purchaseDate: string | null;
  expiryDate: string | null;
  weight: number | null;
  mrp: number;
  costPrice: number;
  margins: BillImportMargin;
}
