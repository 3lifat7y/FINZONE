import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { HeaderComponent } from './header.component';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { ThemeService } from '../../core/services/theme.service';
import { PwaService } from '../../core/services/pwa.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { signal } from '@angular/core';

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;
  let cairoDateService: CairoDateService;
  let inactivityLockService: jasmine.SpyObj<InactivityLockService>;
  let themeService: ThemeService;
  let pwaService: jasmine.SpyObj<PwaService>;
  let toastService: jasmine.SpyObj<ToastService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  beforeEach(async () => {
    const lockSpy = jasmine.createSpyObj('InactivityLockService', ['executeLock']);
    const pwaSpy = jasmine.createSpyObj('PwaService', ['promptInstall'], {
      canInstall: jasmine.createSpy().and.returnValue(true),
      isStandalone: jasmine.createSpy().and.returnValue(false),
      isIos: jasmine.createSpy().and.returnValue(false)
    });
    const toastSpy = jasmine.createSpyObj('ToastService', ['showInfo', 'showSuccess', 'showWarning', 'showError']);
    authServiceSpy = jasmine.createSpyObj('AuthService', ['logout', 'getCurrentUser', 'hasSection', 'switchStore'], {
      isAuthenticated: signal(true),
      fullName: signal('مدير النظام'),
      phoneNumber: signal('01004799796'),
      userRole: signal('Admin'),
      isAdmin: signal(true),
      isMultiStore: signal(false),
      activeStore: signal({ tenantId: '11111111-1111-1111-1111-111111111111', storeName: 'الفرع الرئيسي', role: 'TenantOwner', isActive: true, isCurrent: true }),
      availableStores: signal([]),
      tenantId: signal('11111111-1111-1111-1111-111111111111')
    });
    authServiceSpy.hasSection.and.returnValue(true);
    authServiceSpy.getCurrentUser.and.returnValue(of({
      id: 1,
      fullName: 'مدير النظام',
      phoneNumber: '01004799796',
      role: 'Admin',
      isActive: true,
      assignedSections: ['Sales', 'Products'],
      createdAtUtc: '2026-11-01T10:00:00Z',
      username: 'admin'
    }));

    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        CairoDateService,
        ThemeService,
        { provide: InactivityLockService, useValue: lockSpy },
        { provide: PwaService, useValue: pwaSpy },
        { provide: ToastService, useValue: toastSpy },
        { provide: AuthService, useValue: authServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
    cairoDateService = TestBed.inject(CairoDateService);
    inactivityLockService = TestBed.inject(InactivityLockService) as jasmine.SpyObj<InactivityLockService>;
    themeService = TestBed.inject(ThemeService);
    pwaService = TestBed.inject(PwaService) as jasmine.SpyObj<PwaService>;
    toastService = TestBed.inject(ToastService) as jasmine.SpyObj<ToastService>;
    fixture.detectChanges();
  });

  afterEach(() => {
    if (typeof cairoDateService?.ngOnDestroy === 'function') {
      cairoDateService.ngOnDestroy();
    }
  });

  it('should create the header component', () => {
    expect(component).toBeTruthy();
  });

  it('should render date and time in the exact horizontal center with absolute positioning', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const centerClockContainer = compiled.querySelector('.absolute.left-1\\/2.-translate-x-1\\/2');
    expect(centerClockContainer).toBeTruthy();
  });

  it('should render a subtle visual separator between date and time', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const separator = compiled.querySelector('.absolute.left-1\\/2 span[aria-hidden="true"]');
    expect(separator).toBeTruthy();
  });

  it('should display date and time with English digits (0-9) and no Arabic-Indic digits', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const centerContainer = compiled.querySelector('.absolute.left-1\\/2');
    const textContent = centerContainer?.textContent || '';

    // Verify text is present
    expect(textContent.length).toBeGreaterThan(0);

    // Verify digits are strictly English (0-9)
    expect(/[0-9]/.test(textContent)).toBeTrue();

    // Verify no Arabic-Indic digits (٠-٩) exist
    expect(/[٠-٩]/.test(textContent)).toBeFalse();
  });

  it('should display Arabic-only application name and omit English subtitles', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('الفرع الرئيسي');
    expect(compiled.textContent).not.toContain('YOUNES PERFUMES & COSMETICS');
  });

  it('should never display "متجر تجريبي" label in the header even if activeStore has demo name', () => {
    (authServiceSpy.activeStore as any).set({
      tenantId: 'demo-tenant',
      storeName: 'متجر تجريبي',
      role: 'TenantOwner',
      isActive: true,
      isCurrent: true
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('متجر تجريبي');
    expect(component.storeDisplayName()).toBe('MONO');
  });

  it('should render theme toggle button and toggle theme between dark and light independently', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const themeButton = compiled.querySelector('[data-testid="theme-toggle-button"]') as HTMLButtonElement;
    expect(themeButton).toBeTruthy();

    const initialTheme = themeService.currentTheme();
    themeButton.click();
    fixture.detectChanges();

    expect(themeService.currentTheme()).not.toBe(initialTheme);
  });

  it('should toggle Admin dropdown open and closed on trigger click', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const trigger = compiled.querySelector('[data-testid="admin-dropdown-trigger"]') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    expect(component.isDropdownOpen()).toBeFalse();

    // Click trigger to open
    trigger.click();
    fixture.detectChanges();
    expect(component.isDropdownOpen()).toBeTrue();
    expect(compiled.querySelector('[data-testid="admin-dropdown-menu"]')).toBeTruthy();

    // Click trigger again to close
    trigger.click();
    fixture.detectChanges();
    expect(component.isDropdownOpen()).toBeFalse();
    expect(compiled.querySelector('[data-testid="admin-dropdown-menu"]')).toBeFalsy();
  });

  it('should close dropdown when Escape key is pressed', () => {
    component.isDropdownOpen.set(true);
    fixture.detectChanges();

    const event = new KeyboardEvent('keydown', { key: 'Escape' });
    document.dispatchEvent(event);
    fixture.detectChanges();

    expect(component.isDropdownOpen()).toBeFalse();
  });

  it('should close dropdown when clicking outside the component', () => {
    component.isDropdownOpen.set(true);
    fixture.detectChanges();

    const outsideElement = document.createElement('div');
    document.body.appendChild(outsideElement);
    const clickEvent = new MouseEvent('click', { bubbles: true });
    outsideElement.dispatchEvent(clickEvent);
    fixture.detectChanges();

    expect(component.isDropdownOpen()).toBeFalse();
    document.body.removeChild(outsideElement);
  });

  it('should trigger manual lock and close dropdown when lock terminal item is clicked', () => {
    component.isDropdownOpen.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const lockButton = compiled.querySelector('[data-testid="lock-terminal-item"]') as HTMLButtonElement;
    expect(lockButton).toBeTruthy();

    lockButton.click();
    expect(inactivityLockService.executeLock).toHaveBeenCalledWith('Manual');
    expect(component.isDropdownOpen()).toBeFalse();
  });

  it('should emit draftsClick and close dropdown when warehouses item is clicked', () => {
    spyOn(component.draftsClick, 'emit');
    component.isDropdownOpen.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const warehousesBtn = compiled.querySelector('[data-testid="warehouses-drafts-item"]') as HTMLButtonElement;
    expect(warehousesBtn).toBeTruthy();

    warehousesBtn.click();
    expect(component.draftsClick.emit).toHaveBeenCalled();
    expect(component.isDropdownOpen()).toBeFalse();
  });

  it('should trigger pwa prompt and close dropdown when install app item is clicked', async () => {
    component.isDropdownOpen.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const installBtn = compiled.querySelector('[data-testid="install-app-item"]') as HTMLButtonElement;
    expect(installBtn).toBeTruthy();

    await component.onInstallAppClick();
    expect(pwaService.promptInstall).toHaveBeenCalled();
    expect(component.isDropdownOpen()).toBeFalse();
  });

  it('should not have a bottom border divider separating the header from main content', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const headerEl = compiled.querySelector('header');
    expect(headerEl).toBeTruthy();
    expect(headerEl?.classList.contains('border-b')).toBeFalse();
  });
});
