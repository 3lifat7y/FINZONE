import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SupplierDto, CreateSupplierRequest, UpdateSupplierRequest } from '../models/supplier.models';
import { LookupDto } from '../models/lookup.model';

/**
 * Suppliers Master Data Service
 * Manages vendor/supplier registry, contact info, and dynamic lookup dropdowns.
 * Reference: Implementation-Plans/Frontend/17-API-INTEGRATION/FRONTEND-BACKEND-API-MAPPING.md
 */
@Injectable({
  providedIn: 'root'
})
export class SuppliersService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/Suppliers`;

  readonly suppliers = signal<SupplierDto[]>([]);
  readonly lookupSuppliers = signal<LookupDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Retrieve all active suppliers with optional search filtering
   */
  getSuppliers(searchTerm?: string): Observable<SupplierDto[]> {
    this.isLoading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (searchTerm && searchTerm.trim()) {
      params = params.set('searchTerm', searchTerm.trim());
    }

    return this.http.get<SupplierDto[]>(this.endpoint, { params }).pipe(
      tap((data) => this.suppliers.set(data)),
      catchError((err) => {
        const errorMsg = err.parsedError?.detail || 'فشل في تحميل قائمة الموردين';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve a single supplier by ID
   */
  getSupplierById(id: number): Observable<SupplierDto> {
    return this.http.get<SupplierDto>(`${this.endpoint}/${id}`);
  }

  /**
   * High-speed dynamic lookup query for dropdowns (purchase invoices, products sourcing)
   * Caches response in memory for instant subsequent loads and navigation.
   */
  getLookup(forceRefresh: boolean = false): Observable<LookupDto[]> {
    if (!forceRefresh && this.lookupSuppliers().length > 0) {
      return of(this.lookupSuppliers());
    }
    return this.http.get<LookupDto[]>(`${this.endpoint}/lookup`).pipe(
      tap((lookup) => this.lookupSuppliers.set(lookup))
    );
  }

  /**
   * Create a new supplier record with live name uniqueness enforcement (409 Conflict check)
   */
  createSupplier(request: CreateSupplierRequest): Observable<SupplierDto> {
    this.isLoading.set(true);
    return this.http.post<SupplierDto>(this.endpoint, request).pipe(
      tap((created) => {
        this.suppliers.update((prev) => [created, ...prev]);
        this.getLookup(true).subscribe();
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Update details of an existing supplier
   */
  updateSupplier(id: number, request: UpdateSupplierRequest): Observable<SupplierDto> {
    this.isLoading.set(true);
    return this.http.put<SupplierDto>(`${this.endpoint}/${id}`, request).pipe(
      tap((updated) => {
        this.suppliers.update((prev) =>
          prev.map((s) => (s.id === id ? updated : s))
        );
        this.getLookup(true).subscribe();
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Soft-delete a supplier record
   */
  deleteSupplier(id: number): Observable<void> {
    this.isLoading.set(true);
    return this.http.delete<void>(`${this.endpoint}/${id}`).pipe(
      tap(() => {
        this.suppliers.update((prev) => prev.filter((s) => s.id !== id));
        this.getLookup(true).subscribe();
      }),
      finalize(() => this.isLoading.set(false))
    );
  }
}
