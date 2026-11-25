import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { DashboardService } from './dashboard.service';
import { PosService } from './pos.service';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';
import { DailySalesSummaryDto, TodaySalesInvoiceSummaryDto, LowStockAlertItemDto } from '../models/dashboard.models';
import { of, throwError } from 'rxjs';
import { SalesInvoiceDraftSummaryDto } from '../models/pos.models';

describe('DashboardService', () => {
  let service: DashboardService;
  let httpTestingController: HttpTestingController;
  let posServiceMock: jasmine.SpyObj<PosService>;
  let authServiceMock: jasmine.SpyObj<AuthService>;

  const mockSummary: DailySalesSummaryDto = {
    dateLocal: '2026-11-06',
    totalSalesAmount: 24850.0,
    totalPaidAmount: 23850.0,
    totalRemainingAmount: 1000.0,
    totalInvoicesCount: 42,
    cashPaymentsTotal: 18200.0,
    electronicWalletPaymentsTotal: 5650.0,
    totalCost: 15000.0,
    totalProfit: 9850.0,
    profitMarginPercentage: 39.64
  };

  const mockTodayInvoices: TodaySalesInvoiceSummaryDto[] = [
    {
      id: 101,
      invoiceNumber: 'INV-20261106-0001',
      invoiceDateUtc: '2026-11-06T08:30:00Z',
      dateTimeLocal: '2026-11-06 10:30:00',
      totalAmount: 1250.0,
      paidAmount: 1250.0,
      remainingAmount: 0,
      status: 'Completed',
      paymentStatus: 'Paid',
      cashierName: 'Admin Cashier',
      customerName: 'عميل نقدي'
    }
  ];

  const mockDrafts: SalesInvoiceDraftSummaryDto[] = [
    {
      id: 5,
      invoiceNumber: 'DFT-005',
      customerId: null,
      customerName: null,
      totalAmount: 450,
      totalItems: 2,
      createdAtUtc: '2026-11-06T09:00:00Z'
    }
  ];

  const mockLowStockItems: LowStockAlertItemDto[] = [
    {
      productId: 10,
      productName: 'عطر مسك فاخر',
      availableQuantity: 3,
      categoryName: 'عطور شرقية',
      supplierName: 'مورد العطور',
      sellingPrice: 350
    }
  ];

  beforeEach(() => {
    posServiceMock = jasmine.createSpyObj('PosService', ['getActiveDrafts']);
    authServiceMock = jasmine.createSpyObj('AuthService', ['hasSection']);

    posServiceMock.getActiveDrafts.and.returnValue(of(mockDrafts));
    authServiceMock.hasSection.and.returnValue(true);

    TestBed.configureTestingModule({
      providers: [
        DashboardService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PosService, useValue: posServiceMock },
        { provide: AuthService, useValue: authServiceMock }
      ]
    });

    service = TestBed.inject(DashboardService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('should be created with initial empty signals', () => {
    expect(service).toBeTruthy();
    expect(service.summary()).toBeNull();
    expect(service.todayInvoices()).toEqual([]);
    expect(service.activeDrafts()).toEqual([]);
    expect(service.activeDraftsCount()).toBe(0);
    expect(service.lowStockItems()).toEqual([]);
    expect(service.isLoading()).toBeFalse();
    expect(service.isRefreshing()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('should fetch daily summary via GET /api/v1/dashboard/daily-summary', () => {
    service.getDailySummary().subscribe((data) => {
      expect(data).toEqual(mockSummary);
      expect(data.totalSalesAmount).toBe(24850.0);
      expect(data.totalProfit).toBe(9850.0);
    });

    const req = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/daily-summary`);
    expect(req.request.method).toBe('GET');
    req.flush(mockSummary);
  });

  it('should fetch low stock alerts via GET /api/v1/dashboard/low-stock?threshold=5', () => {
    service.getLowStockAlerts(5).subscribe((data) => {
      expect(data).toEqual(mockLowStockItems);
      expect(data.length).toBe(1);
      expect(data[0].availableQuantity).toBe(3);
    });

    const req = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/low-stock?threshold=5`);
    expect(req.request.method).toBe('GET');
    req.flush(mockLowStockItems);
  });

  it('should fetch today invoices via GET /api/v1/pos/invoices/today', () => {
    service.getTodayInvoices().subscribe((data) => {
      expect(data.length).toBe(1);
      expect(data[0].invoiceNumber).toBe('INV-20261106-0001');
    });

    const req = httpTestingController.expectOne(`${environment.apiBaseUrl}/pos/invoices/today`);
    expect(req.request.method).toBe('GET');
    req.flush(mockTodayInvoices);
  });

  it('should load all dashboard data and populate low-stock items correctly', () => {
    let emittedData: any;
    service.loadDashboardData(false).subscribe((dashboardData) => {
      emittedData = dashboardData;
    });

    const summaryReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/daily-summary`);
    expect(summaryReq.request.method).toBe('GET');
    summaryReq.flush(mockSummary);

    const invoicesReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/pos/invoices/today`);
    expect(invoicesReq.request.method).toBe('GET');
    invoicesReq.flush(mockTodayInvoices);

    const lowStockReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/low-stock?threshold=5`);
    expect(lowStockReq.request.method).toBe('GET');
    lowStockReq.flush(mockLowStockItems);

    expect(emittedData.summary).toEqual(mockSummary);
    expect(emittedData.todayInvoices.length).toBe(1);
    expect(emittedData.activeDrafts.length).toBe(1);
    expect(emittedData.lowStockItems.length).toBe(1);
    expect(emittedData.lowStockItems[0].productName).toBe('عطر مسك فاخر');
    expect(emittedData.lowStockItems[0].availableQuantity).toBe(3);

    expect(service.summary()).toEqual(mockSummary);
    expect(service.todayInvoices().length).toBe(1);
    expect(service.activeDraftsCount()).toBe(1);
    expect(service.lowStockItems().length).toBe(1);
    expect(service.lastRefreshed()).not.toBeNull();
    expect(service.isLoading()).toBeFalse();
  });

  it('should set isRefreshing true during silent background update', () => {
    service.loadDashboardData(true).subscribe();

    expect(service.isRefreshing()).toBeTrue();
    expect(service.isLoading()).toBeFalse();

    const summaryReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/daily-summary`);
    summaryReq.flush(mockSummary);

    const invoicesReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/pos/invoices/today`);
    invoicesReq.flush(mockTodayInvoices);

    const lowStockReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/low-stock?threshold=5`);
    lowStockReq.flush(mockLowStockItems);

    expect(service.isRefreshing()).toBeFalse();
  });

  it('should handle error when loading dashboard data fails', () => {
    let errorOccurred = false;
    service.loadDashboardData(false).subscribe({
      next: () => fail('Should have failed'),
      error: () => {
        errorOccurred = true;
      }
    });

    const invoicesReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/pos/invoices/today`);
    invoicesReq.flush(mockTodayInvoices);

    const lowStockReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/low-stock?threshold=5`);
    lowStockReq.flush(mockLowStockItems);

    const summaryReq = httpTestingController.expectOne(`${environment.apiBaseUrl}/dashboard/daily-summary`);
    summaryReq.error(new ProgressEvent('Network error'));

    expect(errorOccurred).toBeTrue();
    expect(service.error()).toBe('فشل في تحديث بيانات لوحة العمليات اليومية');
    expect(service.isLoading()).toBeFalse();
  });
});
