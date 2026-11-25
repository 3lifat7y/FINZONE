import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  SalesInvoiceDraftDto,
  SalesInvoiceDraftSummaryDto,
  SaveSalesDraftRequest,
  CompleteSaleRequest,
  CompleteSaleResultDto,
  SimpleSalesReceiptDto,
  BarcodeLookupDto,
  CustomerLookupDto,
  PosCatalogDto
} from '../models/pos.models';
import { StoreIndustryProfileDto } from '../models/industry-profile.models';

/**
 * Cashier POS Register & Sales Operation Service
 * Manages server drafts persistence (DEC-04), sale completion, multi-tender payments,
 * barcode scanner lookups, customer autocomplete lookups, and 9-field thermal receipt generation (DEC-07).
 * Reference: Implementation-Plans/Frontend/08-SALES/SALES-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class PosService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/pos`;
  private readonly barcodesEndpoint = `${environment.apiBaseUrl}/barcodes`;
  private readonly customersEndpoint = `${environment.apiBaseUrl}/customers`;

  readonly activeDrafts = signal<SalesInvoiceDraftSummaryDto[]>([]);
  readonly activeDraftsCount = signal<number>(0);
  readonly industryProfile = signal<StoreIndustryProfileDto | null>(null);
  readonly catalog = signal<PosCatalogDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isCompletingSale = signal<boolean>(false);

  /**
   * Reset store-dependent reactive signals upon switching stores or logout.
   */
  resetTenantState(): void {
    this.activeDrafts.set([]);
    this.activeDraftsCount.set(0);
    this.industryProfile.set(null);
    this.catalog.set(null);
  }

  /**
   * Retrieve the unified real-time POS catalog (categories, products, stock, active drafts) from the database.
   */
  getPosCatalog(): Observable<PosCatalogDto> {
    return this.http.get<PosCatalogDto>(`${this.endpoint}/catalog`).pipe(
      tap((cat) => {
        this.catalog.set(cat);
        if (Array.isArray(cat.activeDrafts)) {
          this.activeDrafts.set(cat.activeDrafts);
          this.activeDraftsCount.set(cat.activeDrafts.length);
        }
      })
    );
  }

  /**
   * Retrieve the current store's industry profile, business activity, and enabled capabilities.
   */
  getStoreIndustryProfile(): Observable<StoreIndustryProfileDto> {
    return this.http.get<StoreIndustryProfileDto>(`${this.endpoint}/industry-profile`).pipe(
      tap((profile) => this.industryProfile.set(profile))
    );
  }

  /**
   * Update the current store's industry profile, business activity, and enabled capabilities.
   */
  updateStoreIndustryProfile(request: {
    industryCode: string;
    subtypeCode?: string;
    capabilities?: string[];
    customConfigurationsJson?: string;
  }): Observable<StoreIndustryProfileDto> {
    return this.http.put<StoreIndustryProfileDto>(`${this.endpoint}/industry-profile`, request).pipe(
      tap((profile) => this.industryProfile.set(profile))
    );
  }

  /**
   * Save a new sales draft in the database (DEC-04)
   * Stock is untouched, payments not recorded.
   */
  createDraft(request: SaveSalesDraftRequest): Observable<SalesInvoiceDraftDto> {
    this.isLoading.set(true);
    return this.http.post<SalesInvoiceDraftDto>(`${this.endpoint}/drafts`, request).pipe(
      tap(() => this.refreshActiveDrafts()),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Update an existing sales draft by ID
   */
  updateDraft(id: number, request: SaveSalesDraftRequest): Observable<SalesInvoiceDraftDto> {
    this.isLoading.set(true);
    return this.http.put<SalesInvoiceDraftDto>(`${this.endpoint}/drafts/${id}`, request).pipe(
      tap(() => this.refreshActiveDrafts()),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve all active cashier sales drafts
   */
  getActiveDrafts(): Observable<SalesInvoiceDraftSummaryDto[]> {
    this.isLoading.set(true);
    return this.http.get<SalesInvoiceDraftSummaryDto[]>(`${this.endpoint}/drafts`).pipe(
      tap((drafts) => {
        this.activeDrafts.set(drafts);
        this.activeDraftsCount.set(drafts.length);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Reopen a saved sales draft by ID
   */
  getDraftById(id: number): Observable<SalesInvoiceDraftDto> {
    return this.http.get<SalesInvoiceDraftDto>(`${this.endpoint}/drafts/${id}`);
  }

  /**
   * Delete and discard a sales draft
   */
  deleteDraft(id: number): Observable<void> {
    return this.http.delete<void>(`${this.endpoint}/drafts/${id}`).pipe(
      tap(() => this.refreshActiveDrafts())
    );
  }

  /**
   * Complete sales invoice: deducts stock atomically, records payments, transitions payment status
   */
  completeSale(draftId: number, request?: CompleteSaleRequest): Observable<CompleteSaleResultDto> {
    this.isCompletingSale.set(true);
    return this.http.post<CompleteSaleResultDto>(`${this.endpoint}/drafts/${draftId}/complete`, request || {}).pipe(
      tap(() => this.refreshActiveDrafts()),
      finalize(() => this.isCompletingSale.set(false))
    );
  }

  /**
   * Retrieve strictly 9-field Simple Sales Receipt for thermal printing (DEC-07)
   */
  getSimpleReceipt(invoiceId: number): Observable<SimpleSalesReceiptDto> {
    return this.http.get<SimpleSalesReceiptDto>(`${this.endpoint}/invoices/${invoiceId}/receipt`);
  }

  /**
   * Barcode scanner lookup for instant product identification
   */
  lookupBarcode(barcodeNumber: string): Observable<BarcodeLookupDto> {
    return this.http.get<BarcodeLookupDto>(`${this.barcodesEndpoint}/lookup/${barcodeNumber.trim()}`);
  }

  /**
   * Customer search lookup for cashier checkout
   */
  lookupCustomers(query?: string): Observable<CustomerLookupDto[]> {
    let params = new HttpParams();
    if (query && query.trim()) {
      params = params.set('query', query.trim());
    }
    return this.http.get<CustomerLookupDto[]>(`${this.customersEndpoint}/lookup`, { params });
  }

  private refreshActiveDrafts(): void {
    this.getActiveDrafts().subscribe({
      error: () => {
        // Silent background refresh
      }
    });
  }
}
