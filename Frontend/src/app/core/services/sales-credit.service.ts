import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AddPaymentRequest,
  PaymentResultDto
} from '../models/sales-credit.models';
import {
  HistoricalSalesInvoiceDto,
  SalesInvoicesListResponse,
  SalesInvoiceDetailsDto
} from '../models/sales.models';
import { SimpleSalesReceiptDto } from '../models/pos.models';

/**
 * Sales Credit & Subsequent Invoice Payment Service
 * Orchestrates querying outstanding sales invoices (remainingAmount > 0),
 * posting subsequent payments against original completed invoices (DEC-04),
 * enforcing decoupled customer debt invariants (DEC-08), and reprinting updated thermal receipts (DEC-07).
 * Reference: Implementation-Plans/Frontend/09-SALES-CREDIT/SALES-CREDIT-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class SalesCreditService {
  private readonly http = inject(HttpClient);
  private readonly posEndpoint = `${environment.apiBaseUrl}/pos`;
  private readonly salesEndpoint = `${environment.apiBaseUrl}/sales`;

  readonly outstandingInvoices = signal<HistoricalSalesInvoiceDto[]>([]);
  readonly totalOutstandingAmount = signal<number>(0);
  readonly outstandingCount = signal<number>(0);
  readonly isLoading = signal<boolean>(false);
  readonly isSubmittingPayment = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Retrieve all completed sales invoices with outstanding balance (remainingAmount > 0)
   * Evaluated across custom wide period interval or query
   */
  getOutstandingInvoices(
    searchQuery: string = '',
    statusFilter: 'all' | 'PartiallyPaid' | 'Unpaid' = 'all'
  ): Observable<HistoricalSalesInvoiceDto[]> {
    this.isLoading.set(true);
    this.error.set(null);

    // Retrieve wide custom interval to inspect all completed invoices
    const params = new HttpParams()
      .set('period', 'custom')
      .set('startDate', '2024-01-01')
      .set('endDate', '2030-12-31')
      .set('pageSize', '100');

    return this.http.get<SalesInvoicesListResponse>(this.salesEndpoint, { params }).pipe(
      map((res) => {
        let list = (res.invoices || []).filter((inv) => (inv.remainingAmount || 0) > 0);

        if (statusFilter !== 'all') {
          list = list.filter((inv) => inv.paymentStatus === statusFilter);
        }

        if (searchQuery && searchQuery.trim().length > 0) {
          const q = searchQuery.trim().toLowerCase();
          list = list.filter(
            (inv) =>
              inv.invoiceNumber.toLowerCase().includes(q) ||
              (inv.customerName && inv.customerName.toLowerCase().includes(q))
          );
        }

        return list;
      }),
      tap((filtered) => {
        this.outstandingInvoices.set(filtered);
        this.outstandingCount.set(filtered.length);
        const total = filtered.reduce((acc, curr) => acc + (curr.remainingAmount || 0), 0);
        this.totalOutstandingAmount.set(total);
      }),
      catchError((err) => {
        const errorMsg = err.error?.detail || err.error?.message || 'فشل في جلب الفواتير الآجلة غير المسددة';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve single invoice snapshot details
   */
  getInvoiceDetails(id: number): Observable<SalesInvoiceDetailsDto> {
    return this.http.get<SalesInvoiceDetailsDto>(`${this.salesEndpoint}/${id}/details`);
  }

  /**
   * Record a subsequent payment against an unpaid or partially paid invoice (DEC-04 & DEC-08)
   */
  addPayment(invoiceId: number, request: AddPaymentRequest): Observable<PaymentResultDto> {
    this.isSubmittingPayment.set(true);

    return this.http.post<PaymentResultDto>(`${this.posEndpoint}/invoices/${invoiceId}/payments`, request).pipe(
      finalize(() => this.isSubmittingPayment.set(false))
    );
  }

  /**
   * Fetch updated 9-field thermal receipt reflecting newly recorded payment
   */
  getSimpleReceipt(invoiceId: number): Observable<SimpleSalesReceiptDto> {
    return this.http.get<SimpleSalesReceiptDto>(`${this.posEndpoint}/invoices/${invoiceId}/receipt`);
  }
}
