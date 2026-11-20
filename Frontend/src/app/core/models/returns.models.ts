/**
 * Returns & Customer Refunds Models
 * Younes Perfumes & Cosmetics POS System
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
  // Local UI state
  returnQuantity?: number;
  selected?: boolean;
}

export interface ReturnItemInput {
  salesInvoiceItemId: number;
  quantityReturned: number;
}

export interface ProcessSaleReturnRequest {
  salesInvoiceId: number;
  refundPaymentMethod: 'Cash' | 'ElectronicWallet';
  reason?: string;
  items: ReturnItemInput[];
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
