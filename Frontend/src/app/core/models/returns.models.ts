/**
 * Returns & Customer Refunds Models
 * FINZONE POS System
 */

export interface ReturnableInvoiceLookupDto {
  salesInvoiceId: number;
  invoiceNumber: string;
  invoiceDate: string;
  customerId?: number | null;
  customerName?: string | null;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: string;
  paymentStatus: string;
  items: ReturnableInvoiceItemDto[];
  daysSinceSale?: number;
  isReturnWindowExpired?: boolean;
  returnWindowDays?: number;
}

export interface ReturnableInvoiceItemDto {
  salesInvoiceItemId: number;
  productId: number;
  productName: string;
  quantitySold: number;
  previouslyReturnedQuantity: number;
  eligibleQuantity: number;
  sellingPricePerUnit: number;
  lineTotal: number;
  productVariantId?: number | null;
  variantLabel?: string | null;
  serialNumber?: string | null;
  batchNumber?: string | null;
  isMenuDish?: boolean;
  isColdChain?: boolean;
  requiresSerial?: boolean;
  // Local UI state
  returnQuantity?: number;
  selected?: boolean;
  inputSerialNumber?: string;
  disposition?: 'Restock' | 'Waste' | 'Defective' | 'Exchange';
}

export interface ReturnItemInput {
  salesInvoiceItemId: number;
  quantityReturned: number;
  productVariantId?: number | null;
  serialNumber?: string | null;
  disposition?: 'Restock' | 'Waste' | 'Defective' | 'Exchange';
}

export interface ProcessSaleReturnRequest {
  salesInvoiceId: number;
  refundPaymentMethod: 'Cash' | 'ElectronicWallet';
  reason?: string;
  items: ReturnItemInput[];
  managerOverride?: boolean;
}

export interface ExchangeFashionItemRequest {
  originalSalesInvoiceId: number;
  originalSalesInvoiceItemId: number;
  quantity: number;
  replacementProductId: number;
  replacementVariantId?: number | null;
  settlementPaymentMethod: 'Cash' | 'ElectronicWallet';
  reason?: string;
  allowExpiredWindowOverride?: boolean;
}

export interface ExchangeFashionItemResultDto {
  returnId: number;
  returnNumber: string;
  exchangeInvoiceId: number;
  exchangeInvoiceNumber: string;
  returnedValue: number;
  replacementValue: number;
  netDifferenceAmount: number;
  settlementDirection: 'CustomerPays' | 'StoreRefunds' | 'Even' | string;
  wasBeyondReturnWindow: boolean;
  daysSinceOriginalSale: number;
}

export interface SaleReturnResultDto {
  returnId: number;
  returnNumber: string;
  salesInvoiceId: number;
  salesInvoiceNumber: string;
  totalRefundAmount: number;
  cashRefundAmount: number;
  balanceReductionAmount: number;
  refundPaymentMethod: string;
  returnDateUtc: string;
  restoredItemsCount: number;
  reason?: string;
}

export interface ReturnSummaryDto {
  id: number;
  returnNumber: string;
  salesInvoiceId: number;
  salesInvoiceNumber: string;
  returnDateUtc: string;
  totalRefundAmount: number;
  refundPaymentMethod: string;
  reason?: string;
  processedByUserName: string;
  itemsCount: number;
}

export interface ReturnsListResponse {
  items: ReturnSummaryDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ReturnItemDetailsDto {
  id: number;
  salesInvoiceItemId: number;
  productId: number;
  productNameSnapshot: string;
  quantityReturned: number;
  unitRefundPrice: number;
  lineTotalRefund: number;
}

export interface ReturnDetailsDto {
  id: number;
  returnNumber: string;
  salesInvoiceId: number;
  salesInvoiceNumber: string;
  returnDateUtc: string;
  totalRefundAmount: number;
  refundPaymentMethod: string;
  reason?: string;
  processedByUserId: number;
  processedByUserName: string;
  items: ReturnItemDetailsDto[];
}

export interface ReturnReceiptItemDto {
  productName: string;
  quantityReturned: number;
  unitRefundPrice: number;
  lineTotalRefund: number;
}

export interface ReturnReceiptDto {
  storeName: string;
  storeSubtitle: string;
  receiptTitle: string;
  returnNumber: string;
  originalInvoiceNumber: string;
  returnDateTimeCairo: string;
  cashierName: string;
  refundPaymentMethod: string;
  reason?: string;
  items: ReturnReceiptItemDto[];
  totalRefundAmount: number;
  remainingInvoiceBalance: number;
}
