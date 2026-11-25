/**
 * Sales History & Auditing Data Transfer Models
 * FINZONE POS System
 * Reference: Implementation-Plans/Frontend/08-SALES/SALES-MASTER-PLAN.md
 * Invariants: DEC-04 (Completed invoices only), DEC-07 (9-field thermal receipt),
 * DEC-08 (Decoupled customer balance), DEC-12 (Cairo local timezone Africa/Cairo).
 */

export interface HistoricalSalesInvoiceDto {
  id: number;
  invoiceNumber: string;
  invoiceDateTimeLocal: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: 'Paid' | 'PartiallyPaid' | 'Unpaid' | string;
  customerName?: string | null;
  recordedByUserName?: string | null;
  profit?: number | null;
  hasUndeterminedCost?: boolean;
}

export interface SalesInvoicesListResponse {
  totalCount: number;
  periodTotalAmount: number;
  invoices: HistoricalSalesInvoiceDto[];
  periodTotalProfit?: number;
  invoicesWithMissingCostCount?: number;
  hasAnyUndeterminedCost?: boolean;
}

export interface SalesInvoiceItemDetailDto {
  productId: number;
  productName: string;
  quantitySold: number;
  sellingPricePerUnit: number;
  lineTotal: number;
  unitPurchaseCost?: number | null;
  lineProfit?: number | null;
  quantityReturned?: number;
  netQuantity?: number;
  attributesJson?: string | null;
}

export interface SalesInvoiceDetailsDto {
  id: number;
  invoiceNumber: string;
  invoiceDateTimeLocal: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: string;
  paymentStatus: string;
  customerName?: string | null;
  items: SalesInvoiceItemDetailDto[];
  cashierUserName?: string | null;
  cashierPhoneNumber?: string | null;
  createdByUserId?: number | null;
  recordedByUserName?: string | null;
  completedByUserId?: number | null;
  completedByUserName?: string | null;
  lastModifiedByUserId?: number | null;
  lastModifiedByUserName?: string | null;
  totalProfit?: number | null;
  hasUndeterminedCost?: boolean;
  orderType?: string | null;
  notes?: string | null;
}

export type SalesPeriodFilter = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface SalesFilterParams {
  period?: SalesPeriodFilter;
  date?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  year?: number | null;
  month?: number | null;
  invoiceNumber?: string | null;
  page?: number;
  pageSize?: number;
}

export interface SalesReportInvoiceItemDto {
  productId: number;
  productName: string;
  quantitySold: number;
  quantityReturned: number;
  netQuantity: number;
  sellingPricePerUnit: number;
  unitPurchaseCost?: number | null;
  lineTotal: number;
  lineProfit?: number | null;
  hasUndeterminedCost: boolean;
}

export interface SalesReportInvoiceDto {
  id: number;
  invoiceNumber: string;
  invoiceDateTimeLocal: string;
  customerName?: string | null;
  itemsCount: number;
  totalQuantitySold: number;
  totalQuantityReturned: number;
  netQuantitySold: number;
  invoiceTotal: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  profit?: number | null;
  hasUndeterminedCost: boolean;
  hasReturns: boolean;
  totalRefundAmount: number;
  items: SalesReportInvoiceItemDto[];
}

export interface SalesReportDto {
  period: string;
  periodLabel: string;
  startDateCairo: string;
  endDateCairo: string;
  generatedAtCairo: string;
  totalSalesAmount: number;
  totalCollectedAmount: number;
  totalOutstandingAmount: number;
  totalProfit: number;
  totalInvoicesCount: number;
  totalItemsCount: number;
  totalUnitsSold: number;
  invoicesWithMissingCostCount: number;
  hasAnyUndeterminedCost: boolean;
  profitStatusMessage: string;
  invoices: SalesReportInvoiceDto[];
}
