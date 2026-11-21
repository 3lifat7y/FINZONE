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
});
