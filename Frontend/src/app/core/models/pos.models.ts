/**
 * Cashier POS Register & Sales Data Transfer Models
 * FINZONE POS System
 * Reference: Implementation-Plans/Frontend/08-SALES/SALES-MASTER-PLAN.md
 * Invariants: DEC-04 (Draft persistence & subsequent payments),
 * DEC-05 / REQ-POS-03 (Line aggregation), REQ-POS-04 (Zero sales tax),
 * DEC-07 (Strict 9-field thermal receipt), DEC-08 (Decoupled customer balance).
 */

import type { RestaurantModifierGroupDto } from '../services/industry-specialization.service';

export type RestaurantOrderType = 'DineIn' | 'Takeaway' | 'Delivery';

export interface DraftItemInput {
  productId: number;
  quantitySold: number;
  attributesJson?: string | null;
  unitSellingPriceOverride?: number | null;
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
  attributesJson?: string | null;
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
  orderType?: RestaurantOrderType | string | null;
  notes?: string | null;
}

export interface SalesInvoiceDraftSummaryDto {
  id: number;
  invoiceNumber: string;
  customerId?: number | null;
  customerName?: string | null;
  totalAmount: number;
  totalItems: number;
  createdAtUtc: string;
  orderType?: RestaurantOrderType | string | null;
}

export interface SaveSalesDraftRequest {
  customerId?: number | null;
  items: DraftItemInput[];
  orderType?: RestaurantOrderType | string | null;
  notes?: string | null;
  restaurantTableId?: number | null;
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
  attributesJson?: string | null;
}

export interface SimpleSalesReceiptDto {
  storeName: string;
  invoiceNumber: string;
  dateTimeLocal: string;
  items: ReceiptItemDto[];
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  orderType?: string | null;
  notes?: string | null;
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
  scannedQuantity?: number;
  isScaleBarcode?: boolean;
  attributesJson?: string | null;
}

export interface CustomerLookupDto {
  id: number;
  name: string;
  phoneNumber: string;
  outstandingBalance: number;
  allergies?: string | null;
  chronicConditions?: string | null;
  insuranceProvider?: string | null;
  discountRate?: number | null;
}

export interface PosCatalogCategoryDto {
  id: number;
  name: string;
}

export interface PosCatalogItemDto {
  id: number;
  name: string;
  categoryId: number | null;
  categoryName: string | null;
  sellingPrice: number;
  defaultPurchasePrice: number;
  barcodeNumber: string | null;
  barcodeFormat?: string | null;
  availableStock: number;
  isStockExempt: boolean;
  productKind: 'StockItem' | 'MenuDish' | 'Service' | string;
  allowOpenPrice: boolean;
  attributesJson?: string | null;
}

export interface PosCatalogDto {
  industryCode: string;
  categories: PosCatalogCategoryDto[];
  products: PosCatalogItemDto[];
  activeDrafts: SalesInvoiceDraftSummaryDto[];
  modifierGroups?: RestaurantModifierGroupDto[];
}

export interface CartLineItem {
  productId: number;
  productName: string;
  barcodeNumber?: string | null;
  sellingPrice: number;
  quantity: number;
  lineTotal: number;
  availableStock?: number;
  attributesJson?: string | null;
  isScaleItem?: boolean;
  isStockExempt?: boolean;
  requiresSerial?: boolean;
  stripsPerBox?: number;
}
