import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BarcodeLookupDto } from '../models/pos.models';
import {
  ProductDto,
  CreateProductRequest,
  UpdateProductRequest,
  BarcodeDto,
  BarcodeLabelDto,
  GenerateBarcodeRequest,
  ProductStockDto,
  RegisterManualBarcodeRequest
} from '../models/product.models';

/**
 * Product Catalog & Barcode Engine Service
 * Manages commercial product records, sequential Code 128 barcodes, and physical stock queries.
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/PRODUCTS-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class ProductsService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/products`;
  private readonly inventoryEndpoint = `${environment.apiBaseUrl}/inventory`;
  private readonly barcodesEndpoint = `${environment.apiBaseUrl}/barcodes`;

  readonly products = signal<ProductDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Retrieve products with optional filtering by search term, category, or supplier
   */
  getProducts(searchTerm?: string, categoryId?: number | null, supplierId?: number | null): Observable<ProductDto[]> {
    this.isLoading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (searchTerm && searchTerm.trim()) {
      params = params.set('searchTerm', searchTerm.trim());
    }
    if (categoryId !== undefined && categoryId !== null) {
      params = params.set('categoryId', categoryId.toString());
    }
    if (supplierId !== undefined && supplierId !== null) {
      params = params.set('supplierId', supplierId.toString());
    }

    return this.http.get<ProductDto[]>(this.endpoint, { params }).pipe(
      tap((data) => this.products.set(data)),
      catchError((err) => {
        const errorMsg = err.parsedError?.detail || 'فشل في تحميل دليل المنتجات';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve a single product by unique ID
   */
  getProductById(id: number): Observable<ProductDto> {
    return this.http.get<ProductDto>(`${this.endpoint}/${id}`);
  }

  /**
   * Create a new product in the catalog (DEC-11: zero stock, zero barcode)
   */
  createProduct(request: CreateProductRequest): Observable<ProductDto> {
    this.isLoading.set(true);
    return this.http.post<ProductDto>(this.endpoint, request).pipe(
      tap((created) => {
        this.products.update((prev) => [created, ...prev]);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Update commercial attributes of an existing product
   */
  updateProduct(id: number, request: UpdateProductRequest): Observable<ProductDto> {
    this.isLoading.set(true);
    return this.http.put<ProductDto>(`${this.endpoint}/${id}`, request).pipe(
      tap((updated) => {
        this.products.update((prev) =>
          prev.map((p) => (p.id === id ? updated : p))
        );
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Soft-delete a product
   */
  deleteProduct(id: number): Observable<void> {
    this.isLoading.set(true);
    return this.http.delete<void>(`${this.endpoint}/${id}`).pipe(
      tap(() => {
        this.products.update((prev) => prev.filter((p) => p.id !== id));
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Generate or replace a sequential Code 128 barcode (DEC-02, DEC-03, DEC-10)
   */
  generateBarcode(id: number, request?: GenerateBarcodeRequest): Observable<BarcodeDto> {
    return this.http.post<BarcodeDto>(`${this.endpoint}/${id}/barcode`, request || {}).pipe(
      tap((barcode) => {
        // Update local product barcode number if present in list
        this.products.update((prev) =>
          prev.map((p) => (p.id === id ? { ...p, barcodeNumber: barcode.barcodeNumber } : p))
        );
      })
    );
  }

  /**
   * Register a manufacturer/external barcode manually to a product
   */
  registerManualBarcode(id: number, request: RegisterManualBarcodeRequest): Observable<BarcodeDto> {
    return this.http.post<BarcodeDto>(`${this.endpoint}/${id}/barcode/manual`, request).pipe(
      tap((barcode) => {
        this.products.update((prev) =>
          prev.map((p) => (p.id === id ? {
            ...p,
            barcodeNumber: barcode.barcodeNumber,
            barcodeFormat: barcode.barcodeFormat,
            barcodeSource: barcode.barcodeSource
          } : p))
        );
      })
    );
  }

  /**
   * Retrieve printable barcode label payload displaying Selling Price (DEC-01)
   */
  getBarcodeLabel(id: number): Observable<BarcodeLabelDto> {
    return this.http.get<BarcodeLabelDto>(`${this.endpoint}/${id}/barcode/label`);
  }

  /**
   * Retrieve physical stock availability for a product (DEC-11: returns 404 if not received yet)
   */
  getProductStock(productId: number): Observable<ProductStockDto> {
    return this.http.get<ProductStockDto>(`${this.inventoryEndpoint}/by-product/${productId}`);
  }

  /**
   * Barcode scanner lookup for instant product identification
   */
  lookupBarcode(barcodeNumber: string): Observable<BarcodeLookupDto> {
    return this.http.get<BarcodeLookupDto>(`${this.barcodesEndpoint}/lookup/${barcodeNumber.trim()}`);
  }
}
