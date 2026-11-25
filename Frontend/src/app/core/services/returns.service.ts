import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ReturnableInvoiceLookupDto,
  ProcessSaleReturnRequest,
  SaleReturnResultDto,
  ReturnsListResponse,
  ReturnDetailsDto,
  ReturnReceiptDto,
  ExchangeFashionItemRequest,
  ExchangeFashionItemResultDto
} from '../models/returns.models';

/**
 * Returns & Customer Refunds Service
 * FINZONE POS System
 * Fully connected to Backend /api/v1/returns endpoints.
 */
@Injectable({
  providedIn: 'root'
})
export class ReturnsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/returns`;

  readonly isBackendReady = signal<boolean>(true);
  readonly selectedInvoice = signal<ReturnableInvoiceLookupDto | null>(null);
  readonly lastReturnResult = signal<SaleReturnResultDto | null>(null);
  readonly lastReceipt = signal<ReturnReceiptDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Look up original sales invoice and calculate return-eligible items
   */
  lookupOriginalInvoice(invoiceIdOrNumber: string | number): Observable<ReturnableInvoiceLookupDto> {
    this.isLoading.set(true);
    this.error.set(null);

    const param = encodeURIComponent(invoiceIdOrNumber.toString().trim());
    return this.http.get<ReturnableInvoiceLookupDto>(`${this.endpoint}/lookup-invoice/${param}`).pipe(
      tap((invoice) => {
        // Initialize UI returnQuantity, serial/disposition, and selected state
        const enhancedItems = (invoice.items || []).map((item) => ({
          ...item,
          returnQuantity: item.eligibleQuantity > 0 ? 1 : 0,
          selected: false,
          inputSerialNumber: item.serialNumber || '',
          disposition: item.isMenuDish ? ('Waste' as const) : ('Restock' as const)
        }));
        const enhancedInvoice: ReturnableInvoiceLookupDto = {
          ...invoice,
          items: enhancedItems
        };
        this.selectedInvoice.set(enhancedInvoice);
      }),
      catchError((err) => {
        const errorMsg = err?.error?.detail || err?.error?.message || 'تعذر العثور على الفاتورة المطلوبة أو أنها غير مكتملة.';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Process and record a sales return transaction
   */
  processReturn(request: ProcessSaleReturnRequest): Observable<SaleReturnResultDto> {
    this.isLoading.set(true);
    this.error.set(null);

    return this.http.post<SaleReturnResultDto>(this.endpoint, request).pipe(
      tap((result) => {
        this.lastReturnResult.set(result);
      }),
      catchError((err) => {
        const errorMsg = err?.error?.detail || err?.error?.message || 'فشلت عملية الإرجاع. يرجى التحقق من صحة البيانات.';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Direct Fashion Exchange (return original variant and issue replacement variant atomically)
   */
  exchangeFashionItem(request: ExchangeFashionItemRequest): Observable<ExchangeFashionItemResultDto> {
    this.isLoading.set(true);
    this.error.set(null);

    return this.http.post<ExchangeFashionItemResultDto>(`${this.endpoint}/exchange`, request).pipe(
      catchError((err) => {
        const errorMsg = err?.error?.detail || err?.error?.message || 'تعذر تنفيذ عملية الاستبدال المباشر.';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve historical returns list with optional filters
   */
  getReturnsList(params: {
    period?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {}): Observable<ReturnsListResponse> {
    this.isLoading.set(true);
    this.error.set(null);

    let httpParams = new HttpParams();
    if (params.period) httpParams = httpParams.set('period', params.period);
    if (params.date) httpParams = httpParams.set('date', params.date);
    if (params.startDate) httpParams = httpParams.set('startDate', params.startDate);
    if (params.endDate) httpParams = httpParams.set('endDate', params.endDate);
    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.pageSize) httpParams = httpParams.set('pageSize', params.pageSize.toString());

    return this.http.get<ReturnsListResponse>(this.endpoint, { params: httpParams }).pipe(
      catchError((err) => {
        const errorMsg = err?.error?.detail || 'تعذر تحميل سجل المرتجعات.';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve single return details
   */
  getReturnDetails(id: number): Observable<ReturnDetailsDto> {
    this.isLoading.set(true);
    this.error.set(null);

    return this.http.get<ReturnDetailsDto>(`${this.endpoint}/${id}`).pipe(
      catchError((err) => {
        const errorMsg = err?.error?.detail || 'تعذر تحميل تفاصيل المرتجع.';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve thermal receipt payload for printing
   */
  getReceipt(returnId: number): Observable<ReturnReceiptDto> {
    this.isLoading.set(true);
    this.error.set(null);

    return this.http.get<ReturnReceiptDto>(`${this.endpoint}/${returnId}/receipt`).pipe(
      tap((receipt) => {
        this.lastReceipt.set(receipt);
      }),
      catchError((err) => {
        const errorMsg = err?.error?.detail || 'تعذر توليد إيصال المرتجع.';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  clearSelection(): void {
    this.selectedInvoice.set(null);
    this.lastReturnResult.set(null);
    this.lastReceipt.set(null);
    this.error.set(null);
  }
}
