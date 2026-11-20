import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { SettingsOverviewComponent } from './settings-overview.component';
import { SettingsService } from '../../core/services/settings.service';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { UserProfileDto, AutoLockSettingDto } from '../../core/models/settings.models';

describe('SettingsOverviewComponent (Native Browser Printing & Settings)', () => {
  let component: SettingsOverviewComponent;
  let fixture: ComponentFixture<SettingsOverviewComponent>;

  let mockSettingsService: {
    currentUser: ReturnType<typeof signal<UserProfileDto | null>>;
    getCurrentUser: jasmine.Spy;
    getAutoLockSetting: jasmine.Spy;
    updateAutoLockSetting: jasmine.Spy;
  };

  let mockInactivityLockService: {
    timeoutMinutes: ReturnType<typeof signal<number>>;
    updateDuration: jasmine.Spy;
  };

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
    showWarning: jasmine.Spy;
  };

  let mockAuthService: {
    isAdmin: ReturnType<typeof signal<boolean>>;
  };

  let mockPrintManager: {
    printThermalReceipt: jasmine.Spy;
    printBarcodeLabels: jasmine.Spy;
    printA4SalesReport: jasmine.Spy;
  };

  const sampleUser: UserProfileDto = {
    id: 1,
    username: 'System Cashier',
    role: 'Admin',
    isActive: true,
    createdAtUtc: '2026-11-05T01:00:00Z'
  };

  const sampleAutoLock: AutoLockSettingDto = {
    autoLockTimeoutMinutes: 15
  };

  beforeEach(async () => {
    mockSettingsService = {
      currentUser: signal<UserProfileDto | null>(sampleUser),
      getCurrentUser: jasmine.createSpy('getCurrentUser').and.returnValue(of(sampleUser)),
      getAutoLockSetting: jasmine.createSpy('getAutoLockSetting').and.returnValue(of(sampleAutoLock)),
      updateAutoLockSetting: jasmine.createSpy('updateAutoLockSetting').and.returnValue(of(sampleAutoLock))
    };

    mockInactivityLockService = {
      timeoutMinutes: signal<number>(10),
      updateDuration: jasmine.createSpy('updateDuration')
    };

    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError'),
      showWarning: jasmine.createSpy('showWarning')
    };

    mockAuthService = {
      isAdmin: signal<boolean>(true)
    };

    mockPrintManager = {
      printThermalReceipt: jasmine.createSpy('printThermalReceipt'),
      printBarcodeLabels: jasmine.createSpy('printBarcodeLabels'),
      printA4SalesReport: jasmine.createSpy('printA4SalesReport')
    };

    await TestBed.configureTestingModule({
      imports: [SettingsOverviewComponent],
      providers: [
        provideRouter([]),
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: InactivityLockService, useValue: mockInactivityLockService },
        { provide: ToastService, useValue: mockToastService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: PrintManagerService, useValue: mockPrintManager }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsOverviewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize operator profile and auto-lock setting', () => {
    expect(component).toBeTruthy();
    expect(mockSettingsService.getCurrentUser).toHaveBeenCalled();
    expect(mockSettingsService.getAutoLockSetting).toHaveBeenCalled();
  });

  it('should display native browser printing active status', () => {
    const banner = fixture.nativeElement.textContent;
    expect(banner).toContain('الطباعة الأصلية مفعلة وجاهزة');
    expect(banner).toContain('إعدادات ومعاينة الطباعة');
  });

  it('should trigger test receipt print via PrintManagerService', () => {
    component.testReceiptPrint();
    expect(mockPrintManager.printThermalReceipt).toHaveBeenCalledWith('test-receipt-isolated-container');
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم فتح نافذة طباعة الإيصال التجريبي');
  });

  it('should trigger test barcode print via PrintManagerService', () => {
    component.testBarcodePrint();
    expect(mockPrintManager.printBarcodeLabels).toHaveBeenCalledWith('38x25-double');
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم فتح نافذة طباعة ملصق الباركود التجريبي');
  });

  it('should trigger test A4 report print via PrintManagerService', () => {
    component.testA4Print();
    expect(mockPrintManager.printA4SalesReport).toHaveBeenCalled();
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم فتح نافذة طباعة التقرير المالي A4');
  });

  it('should allow selecting predefined durations for auto-lock', () => {
    component.selectPredefined(25);
    expect(component.selectedDuration()).toBe(25);
    expect(component.validationError()).toBeNull();
  });

  it('should validate and save custom auto-lock duration', () => {
    component.selectedDuration.set(45);
    component.saveAutoLockDuration();
    expect(mockSettingsService.updateAutoLockSetting).toHaveBeenCalledWith(45);
    expect(mockInactivityLockService.updateDuration).toHaveBeenCalledWith(15, true);
  });
});
