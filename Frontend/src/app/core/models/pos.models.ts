/**
 * Cashier POS Register & Sales Data Transfer Models
 * Younes Perfumes & Cosmetics POS System
 * Reference: Implementation-Plans/Frontend/08-SALES/SALES-MASTER-PLAN.md
 * Invariants: DEC-04 (Draft persistence & subsequent payments),
 * DEC-05 / REQ-POS-03 (Line aggregation), REQ-POS-04 (Zero sales tax),
 * DEC-07 (Strict 9-field thermal receipt), DEC-08 (Decoupled customer balance).
 */

export interface DraftItemInput {
  productId: number;
  quantitySold: number;
}

export interface PaymentInput {
  amount: number;
  paymentMethod: 'Cash' | 'ElectronicWallet';
}

export interface SalesInvoiceDraftItemDto {
  productId: number;
  productName: string;
  quantitySold: number;
  sellingPricePerUnit: number;
  lineTotal: number;
  barcodeNumber?: string | null;
}

export interface SalesInvoiceDraftDto {
  id: number;
  invoiceNumber: string;
  customerId?: number | null;
  customerName?: string | null;
  customerPhoneNumber?: string | null;
  totalAmount: number;
  items: SalesInvoiceDraftItemDto[];
  createdAtUtc: string;
}

export interface SalesInvoiceDraftSummaryDto {
  id: number;
  invoiceNumber: string;
  customerId?: number | null;
  customerName?: string | null;
  totalAmount: number;
  totalItems: number;
  createdAtUtc: string;
}

export interface SaveSalesDraftRequest {
  customerId?: number | null;
  items: DraftItemInput[];
}

export interface CompleteSaleRequest {
  payments?: PaymentInput[];
}

export interface CompleteSaleResultDto {
  id: number;
  invoiceNumber: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: string;
  paymentStatus: 'Paid' | 'PartiallyPaid' | 'Unpaid';
  completedAtUtc: string;
}

export interface ReceiptItemDto {
  productName: string;
  quantity: number;
  unitSellingPrice: number;
}

export interface SimpleSalesReceiptDto {
  storeName: string;
  invoiceNumber: string;
  dateTimeLocal: string;
  items: ReceiptItemDto[];
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
}

export interface BarcodeLookupDto {
  productId: number;
  productName: string;
  categoryId: number | null;
  categoryName: string | null;
  supplierId: number | null;
  supplierName: string | null;
  sellingPrice: number;
  defaultPurchasePrice: number;
  barcodeNumber: string;
}

export interface CustomerLookupDto {
  id: number;
  name: string;
  phoneNumber: string;
  outstandingBalance: number;
}

export interface CartLineItem {
  productId: number;
  productName: string;
  barcodeNumber?: string | null;
  sellingPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock?: number;
}
