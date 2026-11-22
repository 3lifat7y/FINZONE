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
    onboardingServiceSpy.validatePinStrength.and.callFake((pin: string) => {
      const normalized = (pin || '').trim();
      if (!/^\d{4,6}$/.test(normalized)) {
        return { isValid: false, errorCode: 'INVALID_LENGTH', errorMessage: 'رمز PIN يجب أن يتكون من 4 إلى 6 أرقام.' };
      }
      if (/^(\d)\1+$/.test(normalized)) {
        return { isValid: false, errorCode: 'WEAK_PIN_REPEATING_DIGITS', errorMessage: 'رمز PIN لا يمكن أن يتكون من أرقام متطابقة بالكامل.' };
      }
      const ascSeq = '0123456789';
      const descSeq = '9876543210';
      if (ascSeq.includes(normalized) || descSeq.includes(normalized)) {
        return { isValid: false, errorCode: 'WEAK_PIN_SEQUENTIAL', errorMessage: 'رمز PIN لا يمكن أن يكون تسلسلاً تصاعدياً أو تنازلياً متتالياً.' };
      }
      return { isValid: true };
    });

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
    component.theme.setTheme('dark');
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

  it('should validate 4-digit PIN in Step 7 correctly and allow any combination', () => {
    // Fill previous required forms
    component.accountForm.patchValue({
      fullName: 'أحمد التاجر',
      phoneNumber: '01012345678',
      password: 'Password123'
    });
    component.storeForm.patchValue({
      storeName: 'متجر التيسير',
      currency: 'EGP',
      timezone: 'Africa/Cairo'
    });

    // Length less than 4 (3 digits) rejected
    component.pinForm.patchValue({
      personalPin: '123',
      confirmPersonalPin: '123'
    });
    expect(component.isStep7Valid()).toBeFalse();

    // Length greater than 6 (7 digits) rejected
    component.pinForm.patchValue({
      personalPin: '1234567',
      confirmPersonalPin: '1234567'
    });
    expect(component.isStep7Valid()).toBeFalse();

    // Mismatched confirmation
    component.pinForm.patchValue({
      personalPin: '4060',
      confirmPersonalPin: '4061'
    });
    expect(component.isStep7Valid()).toBeFalse();
    expect(component.pinValidationError()).toBe('تأكيد رمز PIN غير متطابق مع رمز PIN المدخل.');

    // Weak PIN: Repeated digits (1111) rejected
    component.pinForm.patchValue({
      personalPin: '1111',
      confirmPersonalPin: '1111'
    });
    expect(component.isStep7Valid()).toBeFalse();
    expect(component.pinValidationError()).toBe('رمز PIN لا يمكن أن يتكون من أرقام متطابقة بالكامل.');

    // Weak PIN: Repeated zeros (00000) rejected
    component.pinForm.patchValue({
      personalPin: '00000',
      confirmPersonalPin: '00000'
    });
    expect(component.isStep7Valid()).toBeFalse();
    expect(component.pinValidationError()).toBe('رمز PIN لا يمكن أن يتكون من أرقام متطابقة بالكامل.');

    // Weak PIN: Sequential digits (1234) rejected
    component.pinForm.patchValue({
      personalPin: '1234',
      confirmPersonalPin: '1234'
    });
    expect(component.isStep7Valid()).toBeFalse();
    expect(component.pinValidationError()).toBe('رمز PIN لا يمكن أن يكون تسلسلاً تصاعدياً أو تنازلياً متتالياً.');

    // Weak PIN: Sequential digits (654321) rejected
    component.pinForm.patchValue({
      personalPin: '654321',
      confirmPersonalPin: '654321'
    });
    expect(component.isStep7Valid()).toBeFalse();
    expect(component.pinValidationError()).toBe('رمز PIN لا يمكن أن يكون تسلسلاً تصاعدياً أو تنازلياً متتالياً.');

    // Valid 4-digit PIN: 4060 accepted
    component.pinForm.patchValue({
      personalPin: '4060',
      confirmPersonalPin: '4060'
    });
    expect(component.isStep7Valid()).toBeTrue();
    expect(component.pinValidationError()).toBeNull();

    // Valid 5-digit PIN with leading zero: 08491 accepted
    component.pinForm.patchValue({
      personalPin: '08491',
      confirmPersonalPin: '08491'
    });
    expect(component.isStep7Valid()).toBeTrue();
    expect(component.pinValidationError()).toBeNull();

    // Valid 6-digit PIN: 592814 accepted
    component.pinForm.patchValue({
      personalPin: '592814',
      confirmPersonalPin: '592814'
    });
    expect(component.isStep7Valid()).toBeTrue();
    expect(component.pinValidationError()).toBeNull();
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

  it('should display official MONO brand logo component in header', () => {
    const header = fixture.nativeElement.querySelector('header[role="banner"]');
    expect(header).toBeTruthy();

    const brandLogo = header?.querySelector('app-brand-logo');
    expect(brandLogo).toBeTruthy();

    const logoImg = header?.querySelector('app-brand-logo img');
    expect(logoImg).toBeTruthy();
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
      personalPin: '4060',
      confirmPersonalPin: '4060'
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

  it('should immediately enable registration button when form becomes valid without navigation or refresh', () => {
    component.currentStep.set(7);
    fixture.detectChanges();

    // Fill valid account data
    component.accountForm.patchValue({
      fullName: 'أحمد التاجر',
      phoneNumber: '01012345678',
      password: 'SecurePassword123'
    });
    // Fill valid store data
    component.storeForm.patchValue({
      storeName: 'سوبرماركت النور',
      currency: 'EGP',
      timezone: 'Africa/Cairo'
    });

    fixture.detectChanges();
    const submitBtn = fixture.nativeElement.querySelector('footer button:last-child');
    expect(submitBtn.disabled).toBeTrue();

    // Type PIN
    component.pinForm.get('personalPin')?.setValue('4060');
    fixture.detectChanges();
    expect(submitBtn.disabled).toBeTrue();

    // Type mismatching confirm
    component.pinForm.get('confirmPersonalPin')?.setValue('4061');
    fixture.detectChanges();
    expect(submitBtn.disabled).toBeTrue();
    expect(component.pinValidationError()).toBe('تأكيد رمز PIN غير متطابق مع رمز PIN المدخل.');

    // Type matching confirm
    component.pinForm.get('confirmPersonalPin')?.setValue('4060');
    fixture.detectChanges();

    // Immediately enabled without navigating or refreshing!
    expect(component.isStep7Valid()).toBeTrue();
    expect(submitBtn.disabled).toBeFalse();
    expect(component.pinValidationError()).toBeNull();

    // Verify button has full dimensions, styling, and visible label
    expect(submitBtn.classList).toContain('min-h-[44px]');
    expect(submitBtn.classList).toContain('min-w-[220px]');
    expect(submitBtn.classList).toContain('inline-flex');
    expect(submitBtn.textContent).toContain('تأكيد وإنشاء المتجر (14 يوم تجربة مجانية)');

    // Verify 5-digit PIN enables button
    component.pinForm.patchValue({ personalPin: '08491', confirmPersonalPin: '08491' });
    fixture.detectChanges();
    expect(component.isStep7Valid()).toBeTrue();
    expect(submitBtn.disabled).toBeFalse();

    // Verify 6-digit PIN enables button
    component.pinForm.patchValue({ personalPin: '592814', confirmPersonalPin: '592814' });
    fixture.detectChanges();
    expect(component.isStep7Valid()).toBeTrue();
    expect(submitBtn.disabled).toBeFalse();
  });

  it('should immediately update brand logo when switching theme without navigation', () => {
    // Check initial dark mode logo
    expect(component.theme.isDarkMode()).toBeTrue();
    const brandLogo = fixture.nativeElement.querySelector('app-brand-logo');
    expect(brandLogo).toBeTruthy();
    let logoImg: HTMLImageElement = brandLogo.querySelector('img');
    expect(logoImg.src).toContain('mono-logo-fluorescent.png');

    // Toggle theme to light mode via button
    const toggleBtn: HTMLButtonElement = fixture.nativeElement.querySelector('[data-testid="global-theme-toggle"]');
    toggleBtn.click();
    fixture.detectChanges();

    // Verify logo immediately updated to black logo
    expect(component.theme.isDarkMode()).toBeFalse();
    logoImg = brandLogo.querySelector('img');
    expect(logoImg.src).toContain('mono-logo-black.png');

    // Toggle back to dark mode
    component.onToggleTheme();
    fixture.detectChanges();

    // Verify logo immediately updated back to fluorescent logo
    expect(component.theme.isDarkMode()).toBeTrue();
    logoImg = brandLogo.querySelector('img');
    expect(logoImg.src).toContain('mono-logo-fluorescent.png');
  });
});
