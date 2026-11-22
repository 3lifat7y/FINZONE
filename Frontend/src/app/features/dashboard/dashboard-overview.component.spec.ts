import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { DashboardOverviewComponent } from './dashboard-overview.component';
import { DashboardService } from '../../core/services/dashboard.service';
import { PosService } from '../../core/services/pos.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { of } from 'rxjs';
import { DailySalesSummaryDto, TodaySalesInvoiceSummaryDto, LowStockAlertItemDto, DashboardData } from '../../core/models/dashboard.models';
import { SimpleSalesReceiptDto } from '../../core/models/pos.models';

describe('DashboardOverviewComponent', () => {
  let component: DashboardOverviewComponent;
  let fixture: ComponentFixture<DashboardOverviewComponent>;
  let dashboardServiceSpy: jasmine.SpyObj<DashboardService>;
  let posServiceSpy: jasmine.SpyObj<PosService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let router: Router;

  const mockSummary: DailySalesSummaryDto = {
    dateLocal: '2026-11-06',
    totalSalesAmount: 24850.0,
    totalPaidAmount: 23850.0,
    totalRemainingAmount: 1000.0,
    totalInvoicesCount: 42,
    cashPaymentsTotal: 18200.0,
    electronicWalletPaymentsTotal: 5650.0
  };

  const mockInvoices: TodaySalesInvoiceSummaryDto[] = [
    {
      id: 1,
      invoiceNumber: 'INV-001',
      invoiceDateUtc: '2026-11-06T08:00:00Z',
      dateTimeLocal: '2026-11-06 10:00:00',
      totalAmount: 1500,
      paidAmount: 1500,
      remainingAmount: 0,
      status: 'Completed',
      paymentStatus: 'Paid',
      cashierName: 'Admin',
      customerName: 'أحمد محمود'
    },
    {
      id: 2,
      invoiceNumber: 'INV-002',
      invoiceDateUtc: '2026-11-06T09:00:00Z',
      dateTimeLocal: '2026-11-06 11:00:00',
      totalAmount: 2000,
      paidAmount: 1000,
      remainingAmount: 1000,
      status: 'Completed',
      paymentStatus: 'PartiallyPaid',
      cashierName: 'Admin',
      customerName: 'سارة علي'
    }
  ];

  const mockReceipt: SimpleSalesReceiptDto = {
    storeName: 'متجر تجريبي',
    invoiceNumber: 'INV-001',
    dateTimeLocal: '2026-11-06 10:00:00',
    items: [{ productName: 'مسك فاخر', quantity: 1, unitSellingPrice: 1500 }],
    totalAmount: 1500,
    paidAmount: 1500,
    remainingAmount: 0
  };

  beforeEach(async () => {
    dashboardServiceSpy = jasmine.createSpyObj(
      'DashboardService',
      ['loadDashboardData', 'getDailySummary', 'getTodayInvoices'],
      {
        summary: () => mockSummary,
        todayInvoices: () => mockInvoices,
        activeDrafts: () => [],
        activeDraftsCount: () => 2,
        lowStockItems: () => [
          {
            productId: 10,
            productName: 'مسك أبيض',
            availableQuantity: 2,
            categoryName: 'عطور شرقية',
            sellingPrice: 350
          }
        ],
        isLoading: () => false,
        isRefreshing: () => false,
        error: () => null,
        lastRefreshed: () => new Date()
      }
    );

    const mockDashboardData: DashboardData = {
      summary: mockSummary,
      todayInvoices: mockInvoices,
      activeDrafts: [],
      lowStockItems: []
    };
    dashboardServiceSpy.loadDashboardData.and.returnValue(of(mockDashboardData));

    posServiceSpy = jasmine.createSpyObj('PosService', ['getSimpleReceipt', 'getActiveDrafts', 'deleteDraft']);
    posServiceSpy.getSimpleReceipt.and.returnValue(of(mockReceipt));
    posServiceSpy.getActiveDrafts.and.returnValue(of([]));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'showWarning', 'showInfo']);

    authServiceSpy = jasmine.createSpyObj('AuthService', ['hasSection']);
    authServiceSpy.hasSection.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [DashboardOverviewComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: DashboardService, useValue: dashboardServiceSpy },
        { provide: PosService, useValue: posServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: AuthService, useValue: authServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardOverviewComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl');
    spyOn(router, 'navigate');
    fixture.detectChanges();
  });

  it('should create dashboard overview component and load initial data', () => {
    expect(component).toBeTruthy();
    expect(dashboardServiceSpy.loadDashboardData).toHaveBeenCalledWith(false);
  });

  it('should filter today invoices by search query', () => {
    expect(component.filteredTodayInvoices().length).toBe(2);

    component.searchQuery.set('INV-001');
    expect(component.filteredTodayInvoices().length).toBe(1);
    expect(component.filteredTodayInvoices()[0].invoiceNumber).toBe('INV-001');

    component.searchQuery.set('سارة');
    expect(component.filteredTodayInvoices().length).toBe(1);
    expect(component.filteredTodayInvoices()[0].customerName).toBe('سارة علي');

    component.searchQuery.set('غير موجود');
    expect(component.filteredTodayInvoices().length).toBe(0);
  });

  it('should navigate to /pos on F2 global hotkey event', () => {
    const event = new KeyboardEvent('keydown', { key: 'F2' });
    spyOn(event, 'preventDefault');

    component.handleKeyboardEvent(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/pos'], { queryParams: { mode: 'invoice', newSale: 'true' } });
  });

  it('should navigate to /pos with invoice mode on onQuickSale()', () => {
    component.onQuickSale();
    expect(router.navigate).toHaveBeenCalledWith(['/pos'], { queryParams: { mode: 'invoice', newSale: 'true' } });
  });

  it('should open and close active drafts drawer', () => {
    expect(component.isDraftsDrawerOpen()).toBeFalse();
    component.openDraftsDrawer();
    expect(component.isDraftsDrawerOpen()).toBeTrue();
    component.closeDraftsDrawer();
    expect(component.isDraftsDrawerOpen()).toBeFalse();
  });

  it('should navigate to /pos/:draftId when resuming a draft', () => {
    component.openDraftsDrawer();
    expect(component.isDraftsDrawerOpen()).toBeTrue();
    component.onResumeDraft(42);
    expect(component.isDraftsDrawerOpen()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/pos', 42]);
  });

  it('should fetch thermal receipt and open 9-field thermal receipt modal (DEC-07)', () => {
    expect(component.isReceiptModalOpen()).toBeFalse();

    component.printInvoiceReceipt(1);

    expect(posServiceSpy.getSimpleReceipt).toHaveBeenCalledWith(1);
    expect(component.activeReceipt()).toEqual(mockReceipt);
    expect(component.isReceiptModalOpen()).toBeTrue();

    component.closeReceiptModal();
    expect(component.isReceiptModalOpen()).toBeFalse();
    expect(component.activeReceipt()).toBeNull();
  });

  it('should open and close daily sales report modal', () => {
    expect(component.isDailyReportModalOpen()).toBeFalse();
    component.openDailyReportModal();
    expect(component.isDailyReportModalOpen()).toBeTrue();
    component.closeDailyReportModal();
    expect(component.isDailyReportModalOpen()).toBeFalse();
  });

  it('should trigger manual refresh with success toast', () => {
    component.refreshData();

    expect(dashboardServiceSpy.loadDashboardData).toHaveBeenCalledWith(true);
    expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith('تم تحديث بيانات لوحة العمليات بنجاح');
  });

  it('should not open drafts drawer if user lacks Sales permission', () => {
    authServiceSpy.hasSection.and.callFake((sec: string) => sec !== 'Sales');

    component.openDraftsDrawer();

    expect(component.isDraftsDrawerOpen()).toBeFalse();
  });

  it('should open drafts drawer when user has Sales permission', () => {
    authServiceSpy.hasSection.and.returnValue(true);

    component.openDraftsDrawer();

    expect(component.isDraftsDrawerOpen()).toBeTrue();
  });
});
