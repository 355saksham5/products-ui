export enum MetricEnum {
  pcs = 0,
  kg = 1,
  g = 2,
  dozen = 3,
  petti = 4,
  bag = 5,
  box = 6,
  jar = 7,
  laddi = 8,
  hanger = 9,
}

export interface CreateSalesBillRequest {
  requestId: string;
  customerName: string;
  customerType: number;
  billDate: string;
  items: CreateSalesBillItemRequest[];
}

export interface CreateSalesBillItemRequest {
  productId: string;
  quantity: number;
  unit: MetricEnum;
  marginPercent: number | null;
}

export interface SalesBillResponse {
  billingLogId: string;
  billSerialNumber: string;
  tenantName: string;
  customerName: string;
  customerType: string;
  billDate: string;
  items: SalesBillItemResponse[];
  grandTotal: number;
  createdAt: string;
}

export interface SalesBillItemResponse {
  rowNumber: number;
  productId: string;
  productName: string;
  quantity: number;
  unit: MetricEnum;
  costPrice: number;
  marginPercent: number;
  sellingPrice: number;
  total: number;
  batchAllocations: SalesBillBatchAllocation[];
}

export interface SalesBillBatchAllocation {
  batchId: string;
  purchaseDate: string;
  quantity: number;
  costPrice: number;
}

export interface SalesInvoicePrint {
  tenantName: string;
  billSerialNumber: string;
  billDate: string;
  customerName: string;
  items: SalesInvoicePrintItem[];
  grandTotal: number;
}

export interface SalesInvoicePrintItem {
  rowNumber: number;
  productName: string;
  quantity: number;
  unit: MetricEnum;
  sellingPrice: number;
  total: number;
}

export interface SalesBillingApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface VoiceBillInterpretationRequest {
  transcript: string;
  language: string;
}

export interface VoiceBillInterpretedLine {
  lineNumber: number;
  productDescription: string;
  quantity: number | null;
  unit: string | null;
  warnings: string[];
}

export interface VoiceBillInterpretationResult {
  items: VoiceBillInterpretedLine[];
  warnings: string[];
}

export interface VoiceBillMatchingRequest {
  items: VoiceBillMatchingLineRequest[];
}

export interface VoiceBillMatchingLineRequest {
  lineNumber: number;
  productDescription: string;
  quantity: number;
  unit: string | null;
}

export interface VoiceBillMatchingResult {
  items: VoiceBillLineMatch[];
}

export interface VoiceBillLineMatch {
  lineNumber: number;
  spokenProductDescription: string;
  quantity: number;
  requestedUnit: string | null;
  match: BillProductMatchResult;
}

export interface BillProductMatchResult {
  invoiceLineIndex: number;
  invoiceProductName: string;
  suggestedCandidateKey: string | null;
  suggestedProductName: string | null;
  confidence: number;
  matchStatus: string;
  matchReason: string;
  alternatives: BillProductMatchAlternative[];
}

export interface BillProductMatchAlternative {
  candidateKey: string;
  productId: string;
  productName: string;
  confidence: number;
  reason: string;
}

export const METRIC_LABELS: Record<MetricEnum, string> = {
  [MetricEnum.pcs]: 'Pcs',
  [MetricEnum.kg]: 'Kg',
  [MetricEnum.g]: 'Gram',
  [MetricEnum.dozen]: 'Dozen',
  [MetricEnum.petti]: 'Petti',
  [MetricEnum.bag]: 'Bag',
  [MetricEnum.box]: 'Box',
  [MetricEnum.jar]: 'Jar',
  [MetricEnum.laddi]: 'Laddi',
  [MetricEnum.hanger]: 'Hanger',
};
