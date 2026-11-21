import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { StoreSwitcherComponent } from './store-switcher.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { TenantStoreDto } from '../../core/models/auth.models';

describe('StoreSwitcherComponent', () => {
  let component: StoreSwitcherComponent;
  let fixture: ComponentFixture<StoreSwitcherComponent>;
  let authSpy: jasmine.SpyObj<AuthService>;
  let toastSpy: jasmine.SpyObj<ToastService>;

  const mockStores: TenantStoreDto[] = [
    {
      tenantId: '11111111-1111-1111-1111-111111111111',
      storeName: 'الفرع الرئيسي',
      role: 'TenantOwner',
      isActive: true,
      isCurrent: true
    },
    {
      tenantId: '22222222-2222-2222-2222-222222222222',
      storeName: 'فرع مدينة نصر',
      role: 'StoreManager',
      isActive: true,
      isCurrent: false
    }
  ];

  beforeEach(async () => {
    toastSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'showInfo']);
    authSpy = jasmine.createSpyObj('AuthService', ['switchStore'], {
      isMultiStore: signal(true),
      availableStores: signal(mockStores),
      activeStore: signal(mockStores[0]),
      tenantId: signal(mockStores[0].tenantId)
    });

    await TestBed.configureTestingModule({
      imports: [StoreSwitcherComponent],
      providers: [
        { provide: AuthService, useValue: authSpy },
        { provide: ToastService, useValue: toastSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(StoreSwitcherComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create store switcher component', () => {
    expect(component).toBeTruthy();
  });

  it('should render interactive dropdown when operator is multi-store', () => {
    const button = fixture.nativeElement.querySelector('button[title="تبديل الفرع النشط"]');
    expect(button).toBeTruthy();
    expect(button.textContent).toContain('الفرع الرئيسي');
  });

  it('should toggle dropdown open and closed on click', () => {
    expect(component.isOpen()).toBeFalse();
    const button = fixture.nativeElement.querySelector('button[title="تبديل الفرع النشط"]');
    button.click();
    fixture.detectChanges();

    expect(component.isOpen()).toBeTrue();
    const dropdown = fixture.nativeElement.querySelector('[role="listbox"]');
    expect(dropdown).toBeTruthy();
  });

  it('should call authService.switchStore when a different store is selected', () => {
    authSpy.switchStore.and.returnValue(of({
      token: 'new-token',
      tenantId: '22222222-2222-2222-2222-222222222222',
      sessionId: 'session-2',
      expiresAtUtc: '2026-11-21T18:00:00Z'
    }));

    component.isOpen.set(true);
    fixture.detectChanges();

    component.onSelectStore('22222222-2222-2222-2222-222222222222');
    expect(authSpy.switchStore).toHaveBeenCalledWith('22222222-2222-2222-2222-222222222222');
  });

  it('should show error toast when switch store fails', () => {
    authSpy.switchStore.and.returnValue(throwError(() => ({
      parsedError: { detail: 'فشل تبديل المتجر' }
    })));

    component.onSelectStore('22222222-2222-2222-2222-222222222222');
    expect(toastSpy.showError).toHaveBeenCalledWith('فشل تبديل المتجر');
    expect(component.isSwitching()).toBeFalse();
  });

  it('should close dropdown on escape key', () => {
    component.isOpen.set(true);
    component.onEscape();
    expect(component.isOpen()).toBeFalse();
  });
});
