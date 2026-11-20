import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, map, tap, catchError, throwError, finalize, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DailySalesSummaryDto,
  TodaySalesInvoiceSummaryDto,
  LowStockAlertItemDto,
  DashboardData
} from '../models/dashboard.models';
import { SalesInvoiceDraftSummaryDto } from '../models/pos.models';
import { PosService } from './pos.service';
import { InventoryService } from './inventory.service';
import { AuthService } from './auth.service';

/**
 * Operational Dashboard Service
 * Provides daily sales summary bounded by Cairo local calendar day (DEC-12),
 * today's completed sales live feed, active cashier drafts (DEC-04),
 * and critical low stock alerts.
 * Reference: Implementation-Plans/Frontend/07-DASHBOARD/DASHBOARD-MASTER-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly posService = inject(PosService);
  private readonly inventoryService = inject(InventoryService);
  private readonly authService = inject(AuthService);

  private readonly dashboardEndpoint = `${environment.apiBaseUrl}/dashboard`;
  private readonly posEndpoint = `${environment.apiBaseUrl}/pos`;

  readonly summary = signal<DailySalesSummaryDto | null>(null);
  readonly todayInvoices = signal<TodaySalesInvoiceSummaryDto[]>([]);
  readonly activeDrafts = signal<SalesInvoiceDraftSummaryDto[]>([]);
  readonly activeDraftsCount = signal<number>(0);
  readonly lowStockItems = signal<LowStockAlertItemDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly lastRefreshed = signal<Date | null>(null);

  /**
   * Retrieve daily sales summary bounded strictly by Cairo local calendar day (DEC-12).
   */
  getDailySummary(): Observable<DailySalesSummaryDto> {
    return this.http.get<DailySalesSummaryDto>(`${this.dashboardEndpoint}/daily-summary`);
  }

  /**
   * Retrieve completed sales invoices created today in Cairo local time.
   */
  getTodayInvoices(): Observable<TodaySalesInvoiceSummaryDto[]> {
    return this.http.get<TodaySalesInvoiceSummaryDto[]>(`${this.posEndpoint}/invoices/today`);
  }

  /**
   * Load or refresh all dashboard data concurrently:
   * - Daily Cairo summary metrics (always loaded — Section.Dashboard)
   * - Today's completed sales feed (only if user has Section.Sales)
   * - Active open drafts (only if user has Section.Sales)
   * - Physical inventory low-stock items (only if user has Section.Inventory)
   *
   * APIs for sections the user is not assigned to are skipped entirely,
   * preventing 403 responses and suppressing unnecessary authorization errors.
   *
   * @param isSilent When true, refreshes in the background without clearing or blocking UI.
   */
  loadDashboardData(isSilent: boolean = false): Observable<DashboardData> {
    if (isSilent) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
      this.error.set(null);
    }

    const hasSales = this.authService.hasSection('Sales');
    const hasInventory = this.authService.hasSection('Inventory');

    return forkJoin({
      summary: this.getDailySummary().pipe(
        catchError((err) => {
          console.error('Failed to load daily summary:', err);
          return throwError(() => err);
        })
      ),
      todayInvoices: hasSales
        ? this.getTodayInvoices().pipe(
            catchError((err) => {
              console.warn('Failed to load today invoices:', err);
              return of([] as TodaySalesInvoiceSummaryDto[]);
            })
          )
        : of([] as TodaySalesInvoiceSummaryDto[]),
      drafts: hasSales
        ? this.posService.getActiveDrafts().pipe(
            catchError((err) => {
              console.warn('Failed to load active drafts:', err);
              return of([] as SalesInvoiceDraftSummaryDto[]);
            })
          )
        : of([] as SalesInvoiceDraftSummaryDto[]),
      inventory: hasInventory
        ? this.inventoryService.getInventory().pipe(
            catchError((err) => {
              console.warn('Failed to load inventory for low stock check:', err);
              return of([] as any[]);
            })
          )
        : of([] as any[])
    }).pipe(
      map(({ summary, todayInvoices, drafts, inventory }): DashboardData => {
        const lowStock: LowStockAlertItemDto[] = inventory
          .filter((item) => item.availableQuantity <= 5)
          .sort((a, b) => a.availableQuantity - b.availableQuantity)
          .map((item) => ({
            productId: item.productId,
            productName: item.productName,
            availableQuantity: item.availableQuantity,
            categoryName: item.categoryName,
            supplierName: item.supplierName,
            sellingPrice: item.sellingPrice
          }));

        return {
          summary,
          todayInvoices,
          activeDrafts: drafts,
          lowStockItems: lowStock
        };
      }),
      tap((data: DashboardData) => {
        this.summary.set(data.summary);
        this.todayInvoices.set(data.todayInvoices);
        this.activeDrafts.set(data.activeDrafts);
        this.activeDraftsCount.set(data.activeDrafts.length);
        this.lowStockItems.set(data.lowStockItems);
        this.lastRefreshed.set(new Date());
        this.error.set(null);
      }),
      catchError((err) => {
        const message = err.parsedError?.detail || 'فشل في تحديث بيانات لوحة العمليات اليومية';
        this.error.set(message);
        return throwError(() => err);
      }),
      finalize(() => {
        this.isLoading.set(false);
        this.isRefreshing.set(false);
      })
    );
  }
}
