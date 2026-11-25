/**
 * Purchase and Goods Receiving Data Transfer Models
 * FINZONE POS System
 * Reference: Implementation-Plans/Frontend/15-PURCHASES/PURCHASES-MASTER-PLAN.md
 * Invariants: DEC-05 (Globally unique invoice number), DEC-06 (Draft delete vs. Received cancel),
 * DEC-09 (Admin permissions), DEC-11 (Inventory initialization via confirmed receiving),
 * REQ-PUR-03 (Actual purchase unit prices frozen in line items).
 */

export type PurchaseStatus = 'Draft' | 'Received' | 'Cancelled';

export interface PurchaseItemInputDto {
  productId: number;
  quantity: number;
  actualPurchasePricePerUnit: number;
  productVariantId?: number | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  serialNumbers?: string[] | null;
}

export interface PurchaseInvoiceItemDto {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  actualPurchasePricePerUnit: number;
  lineTotal: number;
  barcodeNumber?: string | null;
  productVariantId?: number | null;
  variantLabel?: string | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  serialNumbers?: string[] | null;
}

export interface PurchaseInvoiceDto {
  id: number;
  invoiceNumber: string;
  supplierId: number;
  supplierName: string;
  invoiceDate: string;
  totalAmount: number;
  status: PurchaseStatus;
  receivedAtUtc?: string | null;
  cancelledAtUtc?: string | null;
  cancelledByUserId?: number | null;
  cancellationReason?: string | null;
  createdAtUtc: string;
  lastModifiedAtUtc?: string | null;
  items: PurchaseInvoiceItemDto[];
  recordedByUserId?: number | null;
  recordedByUserName?: string | null;
  receivedByUserId?: number | null;
  receivedByUserName?: string | null;
  cancelledByUserName?: string | null;
}

export interface PurchaseInvoiceSummaryDto {
  id: number;
  invoiceNumber: string;
  supplierId: number;
  supplierName: string;
  invoiceDate: string;
  totalAmount: number;
  status: PurchaseStatus;
  totalItemsCount: number;
  createdAtUtc: string;
  lastModifiedAtUtc?: string | null;
}

export interface CreatePurchaseInvoiceRequest {
  invoiceNumber: string;
  supplierId: number;
  invoiceDate: string;
  items: PurchaseItemInputDto[];
}

export interface UpdatePurchaseInvoiceRequest {
  supplierId: number;
  invoiceDate: string;
  items: PurchaseItemInputDto[];
  invoiceNumber?: string;
}

export interface PurchaseDraftLineItem {
  productId: number;
  productName: string;
  barcodeNumber: string | null;
  quantity: number | null;
  actualPurchasePricePerUnit: number;
  lineTotal: number;
  productVariantId?: number | null;
  variantLabel?: string | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  serialNumbersText?: string | null;
}

export interface PurchaseDraftSnapshot {
  draftId: number | null;
  invoiceNumber: string;
  supplierId: number | null;
  invoiceDate: string;
  items: PurchaseDraftLineItem[];
  savedAtUtc: string;
  version: number;
}

export interface CancelPurchaseInvoiceRequest {
  cancellationReason?: string | null;
}

export interface PurchaseFilterParams {
  supplierId?: number | null;
  invoiceNumber?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  status?: string | null;
}
