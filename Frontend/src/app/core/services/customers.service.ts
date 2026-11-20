import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CustomerDto,
  CustomerLookupDto,
  CustomerBalanceAdjustmentDto,
  CreateCustomerRequest,
  UpdateCustomerRequest,
  AdjustCustomerBalanceRequest
} from '../models/customer.models';

/**
 * Customers Registry & Independent Balance Service
 * Orchestrates customer profile management, fast POS lookups,
 * and explicit manual balance adjustments with mandatory audit trail (DEC-08).
 * Reference: Implementation-Plans/Frontend/12-CUSTOMERS/CUSTOMERS-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class CustomersService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/customers`;

  readonly customers = signal<CustomerDto[]>([]);
  readonly selectedCustomer = signal<CustomerDto | null>(null);
  readonly balanceHistory = signal<CustomerBalanceAdjustmentDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Retrieve all active customers with optional search filtering by name or phone
   */
  getCustomers(searchTerm: string = ''): Observable<CustomerDto[]> {
    this.isLoading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (searchTerm && searchTerm.trim().length > 0) {
      params = params.set('searchTerm', searchTerm.trim());
    }

    return this.http.get<CustomerDto[]>(this.endpoint, { params }).pipe(
      tap((data) => this.customers.set(data || [])),
      catchError((err) => {
        const errorMsg = err.error?.detail || err.error?.message || 'فشل في جلب سجل العملاء';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve single customer details by ID
   */
  getCustomerById(id: number): Observable<CustomerDto> {
    this.isLoading.set(true);
    return this.http.get<CustomerDto>(`${this.endpoint}/${id}`).pipe(
      tap((customer) => this.selectedCustomer.set(customer)),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Fast customer autocomplete lookup for cashier register
   */
  lookupCustomers(query: string = ''): Observable<CustomerLookupDto[]> {
    let params = new HttpParams();
    if (query && query.trim().length > 0) {
      params = params.set('query', query.trim());
    }
    return this.http.get<CustomerLookupDto[]>(`${this.endpoint}/lookup`, { params });
  }

  /**
   * Retrieve immutable audit history of manual balance adjustments (DEC-08)
   */
  getBalanceHistory(customerId: number): Observable<CustomerBalanceAdjustmentDto[]> {
    return this.http.get<CustomerBalanceAdjustmentDto[]>(`${this.endpoint}/${customerId}/balance-history`).pipe(
      tap((history) => this.balanceHistory.set(history || []))
    );
  }

  /**
   * Register a new customer with optional initial balance
   */
  createCustomer(request: CreateCustomerRequest): Observable<CustomerDto> {
    this.isSubmitting.set(true);
    return this.http.post<CustomerDto>(this.endpoint, request).pipe(
      tap((created) => {
        this.customers.update((prev) => [created, ...prev]);
      }),
      finalize(() => this.isSubmitting.set(false))
    );
  }

  /**
   * Update existing customer contact details
   */
  updateCustomer(id: number, request: UpdateCustomerRequest): Observable<CustomerDto> {
    this.isSubmitting.set(true);
    return this.http.put<CustomerDto>(`${this.endpoint}/${id}`, request).pipe(
      tap((updated) => {
        this.customers.update((prev) =>
          prev.map((c) => (c.id === id ? { ...c, ...updated } : c))
        );
        if (this.selectedCustomer()?.id === id) {
          this.selectedCustomer.set(updated);
        }
      }),
      finalize(() => this.isSubmitting.set(false))
    );
  }

  /**
   * Soft-delete a customer
   */
  deleteCustomer(id: number): Observable<void> {
    this.isSubmitting.set(true);
    return this.http.delete<void>(`${this.endpoint}/${id}`).pipe(
      tap(() => {
        this.customers.update((prev) => prev.filter((c) => c.id !== id));
      }),
      finalize(() => this.isSubmitting.set(false))
    );
  }

  /**
   * Decision 08: Perform an explicit manual balance adjustment with mandatory audit reason
   */
  adjustBalance(id: number, request: AdjustCustomerBalanceRequest): Observable<CustomerBalanceAdjustmentDto> {
    this.isSubmitting.set(true);
    return this.http.post<CustomerBalanceAdjustmentDto>(`${this.endpoint}/${id}/balance-adjustment`, request).pipe(
      tap((adj) => {
        // Update balance on customer record
        this.customers.update((prev) =>
          prev.map((c) => (c.id === id ? { ...c, outstandingBalance: adj.balanceAfter } : c))
        );
        if (this.selectedCustomer()?.id === id) {
          this.selectedCustomer.update((c) => (c ? { ...c, outstandingBalance: adj.balanceAfter } : null));
        }
        // Prepend to audit history
        this.balanceHistory.update((prev) => [adj, ...prev]);
      }),
      finalize(() => this.isSubmitting.set(false))
    );
  }
}
