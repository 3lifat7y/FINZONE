/**
 * Operational Dashboard Models
 * FINZONE POS System
 * Reference: Implementation-Plans/Frontend/07-DASHBOARD/DASHBOARD-MASTER-PLAN.md
 * Invariants: DEC-04 (Draft persistence exclusion from metrics),
 * DEC-07 (Strict 9-field thermal receipt preview), DEC-12 (Cairo local calendar day boundaries).
 */

import { SalesInvoiceDraftSummaryDto } from './pos.models';

export interface DailySalesSummaryDto {
  dateLocal: string;
  totalSalesAmount: number;
  totalPaidAmount: number;
  totalRemainingAmount: number;
  totalInvoicesCount: number;
  cashPaymentsTotal: number;
  electronicWalletPaymentsTotal: number;
  totalCost?: number | null;
  totalProfit?: number | null;
  profitMarginPercentage?: number | null;
}

export interface TodaySalesInvoiceSummaryDto {
  id: number;
  invoiceNumber: string;
  invoiceDateUtc: string;
  dateTimeLocal: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: string;
  paymentStatus: 'Paid' | 'PartiallyPaid' | 'Unpaid' | string;
  cashierName: string;
  customerName?: string | null;
}

export interface LowStockAlertItemDto {
  productId: number;
  productName: string;
  availableQuantity: number;
  categoryName?: string | null;
  supplierName?: string | null;
  sellingPrice: number;
}

export interface DashboardData {
  summary: DailySalesSummaryDto | null;
  todayInvoices: TodaySalesInvoiceSummaryDto[];
  activeDrafts: SalesInvoiceDraftSummaryDto[];
  lowStockItems: LowStockAlertItemDto[];
}
