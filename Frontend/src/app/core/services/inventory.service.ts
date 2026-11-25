import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  InventoryItemDto,
  InventoryFilterParams,
  ProductStockDto,
  InventoryBatchDto,
  InventorySerialUnitDto,
  WarrantyLookupResultDto
} from '../models/inventory.models';

/**
 * Physical Inventory Monitoring Service
 * Queries real-time stock levels, multi-criteria inventory filters, and single-product stock records.
 * Excludes unreceived catalog products per Decision 11.
 * Reference: Implementation-Plans/Frontend/11-INVENTORY/INVENTORY-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class InventoryService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/inventory`;

  readonly inventory = signal<InventoryItemDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Retrieve physical inventory items with optional multi-criteria filtering
   * Excludes unreceived products (Decision 11).
   */
  getInventory(filters?: InventoryFilterParams): Observable<InventoryItemDto[]> {
    this.isLoading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (filters?.barcode && filters.barcode.trim()) {
      params = params.set('barcode', filters.barcode.trim());
    }
    if (filters?.productName && filters.productName.trim()) {
      params = params.set('productName', filters.productName.trim());
    }
    if (filters?.categoryId !== undefined && filters?.categoryId !== null) {
      params = params.set('categoryId', filters.categoryId.toString());
    }
    if (filters?.supplierId !== undefined && filters?.supplierId !== null) {
      params = params.set('supplierId', filters.supplierId.toString());
    }

    return this.http.get<InventoryItemDto[]>(this.endpoint, { params }).pipe(
      tap((data) => this.inventory.set(data)),
      catchError((err) => {
        const errorMsg = err.parsedError?.detail || 'فشل في تحميل بيانات المخزون الفعلي';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve available stock level for a specific product ID.
   * Returns 404 Not Found if the product has not yet been received in a purchase invoice (Decision 11).
   */
  getStockByProductId(productId: number): Observable<ProductStockDto> {
    return this.http.get<ProductStockDto>(`${this.endpoint}/by-product/${productId}`);
  }

  /**
   * Retrieve expiring and expired inventory batches ordered FEFO (Supermarket / Pharmacy).
   */
  getBatches(withinDays: number = 90, includeExpired: boolean = true): Observable<InventoryBatchDto[]> {
    const params = new HttpParams()
      .set('withinDays', withinDays.toString())
      .set('includeExpired', includeExpired.toString());
    return this.http.get<InventoryBatchDto[]>(`${this.endpoint}/batches`, { params });
  }

  /**
   * Retrieve serialized units with optional search and status filter (Electronics).
   */
  getSerialUnits(search?: string, status?: string): Observable<InventorySerialUnitDto[]> {
    let params = new HttpParams();
    if (search?.trim()) params = params.set('search', search.trim());
    if (status?.trim()) params = params.set('status', status.trim());
    return this.http.get<InventorySerialUnitDto[]>(`${this.endpoint}/serials`, { params });
  }

  /**
   * Lookup warranty coverage and invoice/customer info by Serial Number or IMEI.
   */
  lookupWarranty(serialOrImei: string): Observable<WarrantyLookupResultDto> {
    return this.http.get<WarrantyLookupResultDto>(
      `${this.endpoint}/warranty/${encodeURIComponent(serialOrImei.trim())}`
    );
  }
}
