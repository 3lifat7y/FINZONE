import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { IndustryContextService, normalizeIndustryCode } from './industry-context.service';
import { PosService } from './pos.service';
import { AuthService } from './auth.service';
import { StoreIndustryProfileDto } from '../models/industry-profile.models';

describe('IndustryContextService', () => {
  let service: IndustryContextService;
  let industryProfileSignal: ReturnType<typeof signal<StoreIndustryProfileDto | null>>;
  let mockPosService: {
    industryProfile: ReturnType<typeof signal<StoreIndustryProfileDto | null>>;
    getStoreIndustryProfile: jasmine.Spy;
  };
  let mockAuthService: {
    isAuthenticated: ReturnType<typeof signal<boolean>>;
    tenantId: ReturnType<typeof signal<string | null>>;
  };

  const buildProfile = (industryCode: string, industryNameAr: string): StoreIndustryProfileDto => ({
    tenantId: 't-1',
    storeName: 'متجر اختبار',
    industryCode,
    industryNameAr,
    industryNameEn: industryCode,
    subtypeCode: 'SUB',
    subtypeNameAr: 'فرعي',
    subtypeNameEn: 'SUB',
    capabilities: [],
    hasValidProfile: true
  });

  beforeEach(() => {
    industryProfileSignal = signal<StoreIndustryProfileDto | null>(null);
    mockPosService = {
      industryProfile: industryProfileSignal,
      getStoreIndustryProfile: jasmine.createSpy('getStoreIndustryProfile').and.returnValue(
        of(buildProfile('RESTAURANT_CAFE', 'المطاعم والكافيهات'))
      )
    };
    mockAuthService = {
      isAuthenticated: signal<boolean>(true),
      tenantId: signal<string | null>('t-1')
    };

    TestBed.configureTestingModule({
      providers: [
        IndustryContextService,
        { provide: PosService, useValue: mockPosService },
        { provide: AuthService, useValue: mockAuthService }
      ]
    });

    service = TestBed.inject(IndustryContextService);
  });

  it('should normalize FOOD_GROCERY to RETAIL_FOOD', () => {
    expect(normalizeIndustryCode('FOOD_GROCERY')).toBe('RETAIL_FOOD');
    expect(normalizeIndustryCode('RETAIL_FOOD')).toBe('RETAIL_FOOD');
    expect(normalizeIndustryCode('RESTAURANT_CAFE')).toBe('RESTAURANT_CAFE');
  });

  it('should compute dynamic Arabic labels for RESTAURANT_CAFE', () => {
    industryProfileSignal.set(buildProfile('RESTAURANT_CAFE', 'المطاعم والكافيهات'));
    expect(service.catalogTitle()).toBe('قائمة الطعام والمنيو');
    expect(service.categoriesTitle()).toBe('أقسام المنيو');
    expect(service.itemSingularLabel()).toBe('وجبة / مشروب');
    expect(service.supportsIndustry('RESTAURANT_CAFE')).toBeTrue();
    expect(service.supportsIndustry('HEALTHCARE_PHARMACY')).toBeFalse();
  });

  it('should compute dynamic Arabic labels for HEALTHCARE_PHARMACY', () => {
    industryProfileSignal.set(buildProfile('HEALTHCARE_PHARMACY', 'الصيدليات'));
    expect(service.catalogTitle()).toBe('دليل الأدوية والمستحضرات');
    expect(service.categoriesTitle()).toBe('الأقسام الدوائية');
    expect(service.itemSingularLabel()).toBe('دواء / مستحضر');
  });

  it('should compute dynamic Arabic labels for RETAIL_FASHION including returnsNavLabel', () => {
    industryProfileSignal.set(buildProfile('RETAIL_FASHION', 'الملابس والأزياء'));
    expect(service.catalogTitle()).toBe('دليل الموديلات والأزياء');
    expect(service.returnsNavLabel()).toBe('المرتجعات والاستبدال');
    expect(service.itemSingularLabel()).toBe('موديل / قطعة');
  });

  it('should support FOOD_GROCERY matching RETAIL_FOOD via supportsIndustry', () => {
    industryProfileSignal.set(buildProfile('FOOD_GROCERY', 'السوبرماركت'));
    expect(service.supportsIndustry('RETAIL_FOOD')).toBeTrue();
    expect(service.catalogTitle()).toBe('دليل الأصناف الغذائية');
  });
});
