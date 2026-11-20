import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, tap, catchError, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CategoryDto, CreateCategoryRequest, UpdateCategoryRequest } from '../models/category.models';
import { LookupDto } from '../models/lookup.model';

/**
 * Categories Master Data Service
 * Manages taxonomic classification CRUD and dynamic lookup queries.
 * Reference: Implementation-Plans/Frontend/14-CATEGORIES/CATEGORIES-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class CategoriesService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = `${environment.apiBaseUrl}/categories`;

  readonly categories = signal<CategoryDto[]>([]);
  readonly lookupCategories = signal<LookupDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  /**
   * Retrieve all active categories with optional search filtering
   */
  getCategories(searchTerm?: string): Observable<CategoryDto[]> {
    this.isLoading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (searchTerm && searchTerm.trim()) {
      params = params.set('searchTerm', searchTerm.trim());
    }

    return this.http.get<CategoryDto[]>(this.endpoint, { params }).pipe(
      tap((data) => this.categories.set(data)),
      catchError((err) => {
        const errorMsg = err.parsedError?.detail || 'فشل في تحميل قائمة التصنيفات';
        this.error.set(errorMsg);
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Retrieve a single category by unique ID
   */
  getCategoryById(id: number): Observable<CategoryDto> {
    return this.http.get<CategoryDto>(`${this.endpoint}/${id}`);
  }

  /**
   * High-speed dynamic lookup query for dropdowns (products creation, inventory filters)
   * Guaranteed zero hardcoding per invariant 1.
   * Caches response in memory for instant subsequent loads and navigation.
   */
  getLookup(forceRefresh: boolean = false): Observable<LookupDto[]> {
    if (!forceRefresh && this.lookupCategories().length > 0) {
      return of(this.lookupCategories());
    }
    return this.http.get<LookupDto[]>(`${this.endpoint}/lookup`).pipe(
      tap((lookup) => this.lookupCategories.set(lookup))
    );
  }

  /**
   * Create a new category with live name uniqueness enforcement (409 Conflict check)
   */
  createCategory(request: CreateCategoryRequest): Observable<CategoryDto> {
    this.isLoading.set(true);
    return this.http.post<CategoryDto>(this.endpoint, request).pipe(
      tap((created) => {
        // Invalidate and refresh local state
        this.categories.update((prev) => [created, ...prev]);
        this.getLookup(true).subscribe();
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Update details of an existing category
   */
  updateCategory(id: number, request: UpdateCategoryRequest): Observable<CategoryDto> {
    this.isLoading.set(true);
    return this.http.put<CategoryDto>(`${this.endpoint}/${id}`, request).pipe(
      tap((updated) => {
        this.categories.update((prev) =>
          prev.map((c) => (c.id === id ? updated : c))
        );
        this.getLookup(true).subscribe();
      }),
      finalize(() => this.isLoading.set(false))
    );
  }

  /**
   * Soft-delete a category (preserves referential integrity for catalog items)
   */
  deleteCategory(id: number): Observable<void> {
    this.isLoading.set(true);
    return this.http.delete<void>(`${this.endpoint}/${id}`).pipe(
      tap(() => {
        this.categories.update((prev) => prev.filter((c) => c.id !== id));
        this.getLookup(true).subscribe();
      }),
      finalize(() => this.isLoading.set(false))
    );
  }
}
