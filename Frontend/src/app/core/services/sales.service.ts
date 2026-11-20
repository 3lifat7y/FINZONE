import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  HistoricalSalesInvoiceDto,
  SalesInvoicesListResponse,
  SalesInvoiceDetailsDto,
  SalesFilterParams,
  SalesReportDto
} from '../models/sales.models';
import { SimpleSalesReceiptDto } from '../models/pos.models';

/**
 * Historical Sales & Cairo Auditing Service
 * Facilitates chronological interval filtering across Cairo local time (Africa/Cairo),
 * aggregate period calculations, frozen invoice details retrieval, and thermal receipt reprinting.
 * Reference: Implementation-Plans/Frontend/08-SALES/SALES-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class SalesService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/sales`;

  readonly invoices = signal<HistoricalSalesInvoiceDto[]>([]);
  readonly periodTotalAmount = signal<number>(0);
  readonly periodTotalProfit = signal<number>(0);
  readonly totalCount = signal<number>(0);
  readonly invoicesWithMissingCostCount = signal<number>(0);
  readonly hasAnyUndeterminedCost = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Retrieve completed sales invoices filtered by Cairo calendar intervals (Daily, Weekly, Monthly, Custom)
   */
  getSalesInvoices(params: SalesFilterParams = {}): Observable<SalesInvoicesListResponse> {
    this.isLoading.set(true);
    this.error.set(null);

    let httpParams = new HttpParams();

    if (params.period) {
      httpParams = httpParams.set('period', params.period);
    }
    if (params.date) {
      httpParams = httpParams.set('date', params.date);
    }
    if (params.startDate) {
      httpParams = httpParams.set('startDate', params.startDate);
    }
    if (params.endDate) {
      httpParams = httpParams.set('endDate', params.endDate);
    }
    if (params.year != null) {
      httpParams = httpParams.set('year', params.year.toString());
    }
    if (params.month != null) {
      httpParams = httpParams.set('month', params.month.toString());
    }
    if (params.invoiceNumber) {
      httpParams = httpParams.set('invoiceNumber', params.invoiceNumber.trim());
    }
    if (params.page != null) {
      httpParams = httpParams.set('page', params.page.toString());
    }
    if (params.pageSize != null) {
      httpParams = httpParams.set('pageSize', params.pageSize.toString());
    }

    return this.http.get<SalesInvoicesListResponse>(this.endpoint, { params: httpParams }).pipe(
      tap((res) => {
        this.invoices.set(res.invoices || []);
        this.periodTotalAmount.set(res.periodTotalAmount || 0);
        this.periodTotalProfit.set(res.periodTotalProfit ?? 0);
        this.totalCount.set(res.totalCount || 0);
        this.invoicesWithMissingCostCount.set(res.invoicesWithMissingCostCount ?? 0);
        this.hasAnyUndeterminedCost.set(res.hasAnyUndeterminedCost ?? false);
      }),
      catchError((err) => {
        const errorMsg = err.error?.detail || err.error?.message || 'فشل في جلب سجل المبيعات والتدقيق الزمني';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve frozen snapshot details of a single completed sales invoice (DEC-09)
   */
  getSalesInvoiceDetails(id: number): Observable<SalesInvoiceDetailsDto> {
    return this.http.get<SalesInvoiceDetailsDto>(`${this.endpoint}/${id}/details`);
  }

  /**
   * Fetch 9-field thermal receipt payload for reprinting (DEC-07)
   */
  printSalesReceipt(id: number): Observable<SimpleSalesReceiptDto> {
    return this.http.get<SimpleSalesReceiptDto>(`${this.endpoint}/${id}/print`);
  }

  /**
   * Retrieve comprehensive printable sales and profit report bounded by Cairo calendar periods.
   */
  getSalesReport(params: SalesFilterParams = {}): Observable<SalesReportDto> {
    let httpParams = new HttpParams();

    if (params.period) {
      httpParams = httpParams.set('period', params.period);
    }
    if (params.date) {
      httpParams = httpParams.set('date', params.date);
    }
    if (params.startDate) {
      httpParams = httpParams.set('startDate', params.startDate);
    }
    if (params.endDate) {
      httpParams = httpParams.set('endDate', params.endDate);
    }
    if (params.year != null) {
      httpParams = httpParams.set('year', params.year.toString());
    }
    if (params.month != null) {
      httpParams = httpParams.set('month', params.month.toString());
    }

    return this.http.get<SalesReportDto>(`${this.endpoint}/report`, { params: httpParams });
  }
}
