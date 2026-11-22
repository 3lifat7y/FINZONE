import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { OnboardingWizardComponent } from './onboarding-wizard.component';
import { OnboardingService } from './services/onboarding.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

describe('OnboardingWizardComponent', () => {
  let component: OnboardingWizardComponent;
  let fixture: ComponentFixture<OnboardingWizardComponent>;
  let onboardingServiceSpy: jasmine.SpyObj<OnboardingService>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let toastSpy: jasmine.SpyObj<ToastService>;

  const mockServices = [
    { code: 'POS', name: 'POS', nameAr: 'نقاط البيع', description: '', descriptionAr: '', icon: 'monitor', isAvailable: true, statusBadge: 'Active' },
    { code: 'ECOMMERCE', name: 'E-Comm', nameAr: 'المتجر الإلكتروني', description: '', descriptionAr: '', icon: 'shopping-bag', isAvailable: false, statusBadge: 'ComingSoon' }
  ];

  const mockIndustries = [
    {
      code: 'RETAIL_FOOD',
      name: 'Food',
      nameAr: 'تجارة المواد الغذائية',
      icon: 'shopping-cart',
      displayOrder: 1,
      subtypes: [
        {
          code: 'FOOD_SUPERMARKET',
          industryCode: 'RETAIL_FOOD',
          name: 'Supermarket',
          nameAr: 'سوبرماركت',
          displayOrder: 1,
          defaultCapabilities: ['ExpiryTracking', 'WeightScale'],
          defaultConfigurationsJson: '{}'
        }
      ]
    }
  ];

  const mockPlans = [
    {
      id: 'p1',
      code: 'Starter',
      name: 'Starter',
      nameAr: 'الأساسية',
      monthlyPrice: 100,
      annualPrice: 1000,
      maxProducts: 500,
      maxUsers: 2,
      maxBranches: 1,
      maxMonthlyAiScans: 0,
      trialDays: 14,
      features: ['PosSalesCheckout'],
      isRecommended: false
    },
    {
      id: 'p2',
      code: 'Professional',
      name: 'Professional',
      nameAr: 'المحترفين',
      monthlyPrice: 450,
      annualPrice: 4500,
      maxProducts: 2500,
      maxUsers: 5,
      maxBranches: 1,
      maxMonthlyAiScans: 50,
      trialDays: 14,
      features: ['PosSalesCheckout', 'ProductVariants'],
      isRecommended: true
    }
  ];

  beforeEach(async () => {
    onboardingServiceSpy = jasmine.createSpyObj('OnboardingService', [
      'getServices',
      'getIndustries',
      'getPlans',
      'requestOtp',
      'verifyOtp',
      'register',
      'normalizeDigits',
      'validatePinStrength'
    ]);
    authServiceSpy = jasmine.createSpyObj('AuthService', ['saveSession']);
    toastSpy = jasmine.createSpyObj('ToastService', ['success', 'error', 'info', 'warning']);

    onboardingServiceSpy.getServices.and.returnValue(of(mockServices));
    onboardingServiceSpy.getIndustries.and.returnValue(of(mockIndustries));
    onboardingServiceSpy.getPlans.and.returnValue(of(mockPlans));
    onboardingServiceSpy.normalizeDigits.and.callFake((val: string) => val ? val.trim() : '');
    onboardingServiceSpy.validatePinStrength.and.callFake((pin: string) => ({ isValid: pin === '592814' }));

    await TestBed.configureTestingModule({
      imports: [OnboardingWizardComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: OnboardingService, useValue: onboardingServiceSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: ToastService, useValue: toastSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OnboardingWizardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should initialize at Step 1 with POS selected', () => {
    expect(component).toBeTruthy();
    expect(component.currentStep()).toBe(1);
    expect(component.selectedServiceCode()).toBe('POS');
    expect(component.canProceed()).toBeTrue();
  });

  it('should advance from Step 1 to Step 2', () => {
    component.nextStep();
    expect(component.currentStep()).toBe(2);
    expect(component.selectedIndustryCode()).toBe('RETAIL_FOOD');
  });

  it('should allow stepping backwards with prevStep', () => {
    component.nextStep();
    expect(component.currentStep()).toBe(2);
    component.prevStep();
    expect(component.currentStep()).toBe(1);
  });

  it('should resolve industry subtypes and active subtype correctly', () => {
    expect(component.currentSubtypes().length).toBe(1);
    expect(component.activeSubtype()?.code).toBe('FOOD_SUPERMARKET');
  });

  it('should update selected plan', () => {
    component.selectPlan('Starter');
    expect(component.selectedPlanCode()).toBe('Starter');
  });

  it('should validate PIN strength in Step 7 correctly', () => {
    component.pinForm.patchValue({
      personalPin: '111111',
      confirmPersonalPin: '111111'
    });
    expect(component.isStep7Valid()).toBeFalse();

    component.pinForm.patchValue({
      personalPin: '592814',
      confirmPersonalPin: '592814'
    });
    expect(component.isStep7Valid()).toBeTrue();
  });

  it('should validate Step 5 directly without requiring OTP', () => {
    component.currentStep.set(5);

    component.accountForm.patchValue({
      fullName: 'أحمد محمود',
      phoneNumber: '01012345678',
      password: 'Password123'
    });

    expect(component.accountForm.valid).toBeTrue();
    expect(component.canProceed()).toBeTrue();
  });

  it('should prevent proceed in Step 5 if phone format is invalid', () => {
    component.currentStep.set(5);

    component.accountForm.patchValue({
      fullName: 'أحمد محمود',
      phoneNumber: '123',
      password: 'Password123'
    });

    expect(component.accountForm.valid).toBeFalse();
    expect(component.canProceed()).toBeFalse();
  });

  it('should prevent proceed in Step 5 if phone is already registered', () => {
    component.currentStep.set(5);

    component.accountForm.patchValue({
      fullName: 'أحمد محمود',
      phoneNumber: '01012345678',
      password: 'Password123'
    });

    component.phoneAlreadyRegistered.set(true);
    expect(component.canProceed()).toBeFalse();

    // Changing phone resets the flag
    component.accountForm.patchValue({ phoneNumber: '01098765432' });
    expect(component.phoneAlreadyRegistered()).toBeFalse();
    expect(component.canProceed()).toBeTrue();
  });

  it('should support toggling theme from the persistent fixed global toggle', () => {
    spyOn(component.theme, 'toggleTheme').and.callThrough();

    const toggleBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="global-theme-toggle"]');
    expect(toggleBtn).toBeTruthy();
    toggleBtn?.click();

    expect(component.theme.toggleTheme).toHaveBeenCalled();
  });

  it('should have exactly ONE theme toggle placed at the fixed top-left viewport edge outside header and main', () => {
    const allThemeToggles = fixture.nativeElement.querySelectorAll('[data-testid="global-theme-toggle"]');
    expect(allThemeToggles.length).toBe(1);

    const headerToggle = fixture.nativeElement.querySelector('header[role="banner"] [data-testid="global-theme-toggle"]');
    expect(headerToggle).toBeNull();

    const mainToggle = fixture.nativeElement.querySelector('main [data-testid="global-theme-toggle"]');
    expect(mainToggle).toBeNull();
  });

  it('should display brand name as lowercase "finzone" without any logo image in header', () => {
    const header = fixture.nativeElement.querySelector('header[role="banner"]');
    expect(header).toBeTruthy();

    const brandSpan = header?.querySelector('span.lowercase');
    expect(brandSpan?.textContent?.trim()).toBe('finzone');

    const logoImg = header?.querySelector('img');
    expect(logoImg).toBeNull();
  });

  it('should clear sensitive credentials on init and reset on destroy', () => {
    // On init, credentials must be empty
    expect(component.accountForm.get('phoneNumber')?.value).toBe('');
    expect(component.accountForm.get('password')?.value).toBe('');
    expect(component.pinForm.get('personalPin')?.value).toBe('');

    // Fill form
    component.accountForm.patchValue({
      fullName: 'علي حسن',
      phoneNumber: '01012345678',
      password: 'SecretPassword123'
    });
    component.pinForm.patchValue({
      personalPin: '592814',
      confirmPersonalPin: '592814'
    });

    // Destroy component
    component.ngOnDestroy();

    // Verify wiped
    expect(component.accountForm.get('phoneNumber')?.value).toBe('');
    expect(component.accountForm.get('password')?.value).toBe('');
    expect(component.pinForm.get('personalPin')?.value).toBe('');
  });

  it('should never render any duplicate theme toggle across all 7 steps', () => {
    for (let step = 1; step <= 7; step++) {
      component.currentStep.set(step);
      fixture.detectChanges();

      const mainDuplicateToggles = fixture.nativeElement.querySelectorAll(
        'main [data-testid="global-theme-toggle"], main button[title*="الوضع"], main button[title*="التبديل"]'
      );
      expect(mainDuplicateToggles.length).toBe(
        0,
        `Expected 0 theme toggles inside step ${step} main content`
      );

      const headerToggles = fixture.nativeElement.querySelectorAll('header[role="banner"] [data-testid="global-theme-toggle"]');
      expect(headerToggles.length).toBe(
        0,
        `Expected 0 theme toggles in header at step ${step}`
      );

      const globalToggles = fixture.nativeElement.querySelectorAll('[data-testid="global-theme-toggle"]');
      expect(globalToggles.length).toBe(
        1,
        `Expected exactly 1 global theme toggle at step ${step}`
      );
    }
  });

  it('should preserve theme state without resetting when navigating between wizard steps', () => {
    const initialMode = component.theme.isDarkMode();
    component.theme.toggleTheme();
    const switchedMode = component.theme.isDarkMode();
    expect(switchedMode).toBe(!initialMode);

    // Navigate through all steps
    for (let step = 1; step <= 7; step++) {
      component.currentStep.set(step);
      fixture.detectChanges();
      expect(component.theme.isDarkMode()).toBe(switchedMode);
    }

    // Step backwards
    for (let step = 7; step >= 1; step--) {
      component.currentStep.set(step);
      fixture.detectChanges();
      expect(component.theme.isDarkMode()).toBe(switchedMode);
    }
  });
});
