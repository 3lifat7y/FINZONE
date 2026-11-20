import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  PurchaseInvoiceDto,
  PurchaseInvoiceSummaryDto,
  CreatePurchaseInvoiceRequest,
  UpdatePurchaseInvoiceRequest,
  CancelPurchaseInvoiceRequest,
  PurchaseFilterParams
} from '../models/purchase.models';

/**
 * Purchases and Goods Receiving Service
 * Manages supplier invoice intake, line item management, receiving confirmation,
 * and Admin-only reversible cancellation.
 * Reference: Implementation-Plans/Frontend/15-PURCHASES/PURCHASES-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class PurchasesService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/purchases`;

  readonly purchases = signal<PurchaseInvoiceSummaryDto[]>([]);
  readonly purchaseInvoices = this.purchases;
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  // Dedicated pending drafts state (Requirement 6: strict state separation)
  readonly pendingPurchaseDrafts = signal<PurchaseInvoiceSummaryDto[]>([]);
  readonly isDraftsLoading = signal<boolean>(false);
  readonly draftsError = signal<string | null>(null);

  /**
   * Retrieve purchase invoices with optional filtering by supplier, invoice number, date range, or status
   */
  getPurchases(filters?: PurchaseFilterParams): Observable<PurchaseInvoiceSummaryDto[]> {
    this.isLoading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (filters?.supplierId !== undefined && filters?.supplierId !== null) {
      params = params.set('supplierId', filters.supplierId.toString());
    }
    if (filters?.invoiceNumber && filters.invoiceNumber.trim()) {
      params = params.set('invoiceNumber', filters.invoiceNumber.trim());
    }
    if (filters?.fromDate) {
      params = params.set('fromDate', filters.fromDate);
    }
    if (filters?.toDate) {
      params = params.set('toDate', filters.toDate);
    }
    if (filters?.status && filters.status.trim()) {
      params = params.set('status', filters.status.trim());
    }

    return this.http.get<PurchaseInvoiceSummaryDto[]>(this.endpoint, { params }).pipe(
      tap((data) => this.purchases.set(data)),
      catchError((err) => {
        const errorMsg = err.parsedError?.detail || 'فشل في تحميل فواتير المشتريات';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve resumable pending purchase drafts from the backend without mutating the main purchases list.
   * Enforces strict state separation between main purchase invoices and pending drafts (Requirement 6).
   */
  getPendingDrafts(): Observable<PurchaseInvoiceSummaryDto[]> {
    this.isDraftsLoading.set(true);
    this.draftsError.set(null);

    const params = new HttpParams().set('status', 'Draft');
    return this.http.get<PurchaseInvoiceSummaryDto[]>(this.endpoint, { params }).pipe(
      tap((data) => this.pendingPurchaseDrafts.set(data)),
      catchError((err) => {
        const errorMsg = err.parsedError?.detail || 'فشل في تحميل مسودات المشتريات المعلقة';
        this.draftsError.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isDraftsLoading.set(false))
    );
  }

  /**
   * Retrieve full details of a single purchase invoice by ID
   */
  getPurchaseById(id: number): Observable<PurchaseInvoiceDto> {
    return this.http.get<PurchaseInvoiceDto>(`${this.endpoint}/${id}`);
  }

  /**
   * Create a new purchase invoice in Draft status (DEC-05: globally unique invoice number)
   */
  createPurchase(request: CreatePurchaseInvoiceRequest): Observable<PurchaseInvoiceDto> {
    this.isLoading.set(true);
    return this.http.post<PurchaseInvoiceDto>(this.endpoint, request).pipe(
      tap((created) => {
        const summary: PurchaseInvoiceSummaryDto = {
          id: created.id,
          invoiceNumber: created.invoiceNumber,
          supplierId: created.supplierId,
          supplierName: created.supplierName,
          invoiceDate: created.invoiceDate,
          totalAmount: created.totalAmount,
          status: created.status,
          totalItemsCount: created.items?.length || 0,
          createdAtUtc: created.createdAtUtc,
          lastModifiedAtUtc: created.lastModifiedAtUtc ?? created.createdAtUtc
        };
        this.purchases.update((prev) => [summary, ...prev.filter((d) => d.id !== summary.id)]);
        if (created.status === 'Draft') {
          this.pendingPurchaseDrafts.update((prev) => [summary, ...prev.filter((d) => d.id !== summary.id)]);
        }
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Admin-only modification of a purchase invoice with atomic stock delta adjustments (DEC-06 & DEC-09)
   */
  updatePurchase(id: number, request: UpdatePurchaseInvoiceRequest): Observable<PurchaseInvoiceDto> {
    this.isLoading.set(true);
    return this.http.put<PurchaseInvoiceDto>(`${this.endpoint}/${id}`, request).pipe(
      tap((updated) => {
        const summary: PurchaseInvoiceSummaryDto = {
          id: updated.id,
          invoiceNumber: updated.invoiceNumber,
          supplierId: updated.supplierId,
          supplierName: updated.supplierName,
          invoiceDate: updated.invoiceDate,
          totalAmount: updated.totalAmount,
          status: updated.status,
          totalItemsCount: updated.items?.length || 0,
          createdAtUtc: updated.createdAtUtc,
          lastModifiedAtUtc: updated.lastModifiedAtUtc ?? new Date().toISOString()
        };
        this.purchases.update((prev) =>
          prev.map((p) => (p.id === id ? summary : p))
        );
        if (updated.status === 'Draft') {
          this.pendingPurchaseDrafts.update((prev) => {
            const exists = prev.some((d) => d.id === id);
            return exists ? prev.map((d) => (d.id === id ? summary : d)) : [summary, ...prev];
          });
        } else {
          this.pendingPurchaseDrafts.update((prev) => prev.filter((d) => d.id !== id));
        }
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Confirm goods receiving for a purchase invoice, initializing or incrementing physical inventory (DEC-11)
   */
  confirmReceiving(id: number): Observable<PurchaseInvoiceDto> {
    this.isLoading.set(true);
    return this.http.post<PurchaseInvoiceDto>(`${this.endpoint}/${id}/confirm-receiving`, {}).pipe(
      tap((received) => {
        this.purchases.update((prev) =>
          prev.map((p) => (p.id === id ? { ...p, status: 'Received' } : p))
        );
        this.pendingPurchaseDrafts.update((prev) => prev.filter((d) => d.id !== id));
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Admin-only cancellation of a received purchase invoice with atomic inventory reversal (DEC-06 & DEC-09)
   */
  cancelPurchase(id: number, request?: CancelPurchaseInvoiceRequest): Observable<PurchaseInvoiceDto> {
    this.isLoading.set(true);
    return this.http.post<PurchaseInvoiceDto>(`${this.endpoint}/${id}/cancel`, request || {}).pipe(
      tap((cancelled) => {
        this.purchases.update((prev) =>
          prev.map((p) => (p.id === id ? { ...p, status: 'Cancelled' } : p))
        );
        this.pendingPurchaseDrafts.update((prev) => prev.filter((d) => d.id !== id));
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Delete a draft purchase invoice (DEC-06: strictly rejected for received or cancelled invoices)
   */
  deletePurchase(id: number): Observable<void> {
    this.isLoading.set(true);
    return this.http.delete<void>(`${this.endpoint}/${id}`).pipe(
      tap(() => {
        this.purchases.update((prev) => prev.filter((p) => p.id !== id));
        this.pendingPurchaseDrafts.update((prev) => prev.filter((p) => p.id !== id));
      }),
      finalize(() => this.isLoading.set(false))
    );
  }
}
