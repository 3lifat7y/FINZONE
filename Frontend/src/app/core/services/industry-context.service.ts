import { Injectable, Injector, inject, computed, signal, effect } from '@angular/core';
import { StoreIndustryProfileDto } from '../models/industry-profile.models';
import { PosService } from './pos.service';
import { AuthService } from './auth.service';

export function normalizeIndustryCode(code?: string | null): string {
  if (!code) return '';
  if (code === 'FOOD_GROCERY') return 'RETAIL_FOOD';
  return code;
}

/**
 * Shared Industry Context Service
 * Provides reactive access to the authenticated store's registered industry profile,
 * dynamic Arabic terminology labels, and industry-level capability checks across all modules.
 */
@Injectable({
  providedIn: 'root'
})
export class IndustryContextService {
  private readonly injector = inject(Injector);
  private readonly posService: PosService | null;
  private readonly authService: AuthService | null;

  private readonly fallbackProfile = signal<StoreIndustryProfileDto | null>(null);
  private lastLoadedTenantId: string | null = null;
  private isFetching = false;

  /**
   * Active Store Industry Profile derived strictly from PosService or fallback signal.
   */
  readonly profile = computed<StoreIndustryProfileDto | null>(() => {
    return this.posService ? this.posService.industryProfile() : this.fallbackProfile();
  });

  readonly industryCode = computed<string>(() => normalizeIndustryCode(this.profile()?.industryCode));
  readonly rawIndustryCode = computed<string>(() => this.profile()?.industryCode || '');
  readonly industryNameAr = computed<string>(() => this.profile()?.industryNameAr || 'المتجر');
  readonly subtypeNameAr = computed<string>(() => this.profile()?.subtypeNameAr || '');
  readonly hasValidProfile = computed<boolean>(() => !!this.profile()?.hasValidProfile);

  constructor() {
    let resolvedPos: PosService | null = null;
    try {
      resolvedPos = this.injector.get(PosService, null, { optional: true });
    } catch {
      resolvedPos = null;
    }
    this.posService = resolvedPos;

    let resolvedAuth: AuthService | null = null;
    try {
      resolvedAuth = this.injector.get(AuthService, null, { optional: true });
    } catch {
      resolvedAuth = null;
    }
    this.authService = resolvedAuth;

    if (this.authService && this.posService) {
      effect(() => {
        const authenticated = this.authService!.isAuthenticated();
        const tid = this.authService!.tenantId();
        if (!authenticated) {
          this.lastLoadedTenantId = null;
          this.posService!.industryProfile.set(null);
          return;
        }
        if (tid && tid !== this.lastLoadedTenantId) {
          this.ensureLoaded(true);
        }
      });
    }
  }

  /**
   * Ensure the active tenant's industry profile is loaded once from the backend.
   */
  ensureLoaded(force = false): void {
    if (!this.posService || !this.authService?.isAuthenticated()) return;
    if (this.isFetching) return;

    const currentTid = this.authService.tenantId();
    if (!force && this.posService.industryProfile() && this.lastLoadedTenantId === currentTid) {
      return;
    }

    this.isFetching = true;
    this.lastLoadedTenantId = currentTid;
    this.posService.getStoreIndustryProfile().subscribe({
      next: () => {
        this.isFetching = false;
      },
      error: () => {
        this.isFetching = false;
      }
    });
  }

  /**
   * Check whether the current active store belongs to one of the allowed industry codes.
   */
  supportsIndustry(...allowedCodes: string[]): boolean {
    const current = this.industryCode();
    if (!current || allowedCodes.length === 0) return false;
    return allowedCodes.some((c) => normalizeIndustryCode(c) === current);
  }

  /**
   * Dynamic UI Terminology adapted to the store's registered industry.
   */
  readonly itemSingularLabel = computed<string>(() => {
    switch (this.industryCode()) {
      case 'RESTAURANT_CAFE':
        return 'وجبة / مشروب';
      case 'RETAIL_FOOD':
        return 'صنف غذائي';
      case 'RETAIL_FASHION':
        return 'موديل / قطعة';
      case 'HEALTHCARE_PHARMACY':
        return 'دواء / مستحضر';
      case 'ELECTRONICS':
        return 'جهاز / منتج';
      case 'GENERAL_RETAIL':
        return 'سلعة / خدمة';
      default:
        return 'منتج / صنف';
    }
  });

  readonly itemPluralLabel = computed<string>(() => {
    switch (this.industryCode()) {
      case 'RESTAURANT_CAFE':
        return 'الوجبات والمشروبات';
      case 'RETAIL_FOOD':
        return 'الأصناف الغذائية';
      case 'RETAIL_FASHION':
        return 'الموديلات والأزياء';
      case 'HEALTHCARE_PHARMACY':
        return 'الأدوية والمستحضرات';
      case 'ELECTRONICS':
        return 'الأجهزة والمنتجات';
      case 'GENERAL_RETAIL':
        return 'السلع والخدمات';
      default:
        return 'المنتجات والأصناف';
    }
  });

  readonly catalogTitle = computed<string>(() => {
    switch (this.industryCode()) {
      case 'RESTAURANT_CAFE':
        return 'قائمة الطعام والمنيو';
      case 'RETAIL_FOOD':
        return 'دليل الأصناف الغذائية';
      case 'RETAIL_FASHION':
        return 'دليل الموديلات والأزياء';
      case 'HEALTHCARE_PHARMACY':
        return 'دليل الأدوية والمستحضرات';
      case 'ELECTRONICS':
        return 'دليل الأجهزة والمنتجات';
      case 'GENERAL_RETAIL':
        return 'دليل السلع والخدمات';
      default:
        return 'دليل المنتجات';
    }
  });

  readonly categoriesTitle = computed<string>(() => {
    switch (this.industryCode()) {
      case 'RESTAURANT_CAFE':
        return 'أقسام المنيو';
      case 'HEALTHCARE_PHARMACY':
        return 'الأقسام الدوائية';
      case 'RETAIL_FASHION':
        return 'تصنيفات الأزياء والموديلات';
      default:
        return 'تصنيفات المنتجات والأصناف';
    }
  });

  readonly categoriesNavLabel = computed<string>(() => {
    switch (this.industryCode()) {
      case 'RESTAURANT_CAFE':
        return 'أقسام المنيو';
      case 'HEALTHCARE_PHARMACY':
        return 'الأقسام الدوائية';
      default:
        return 'التصنيفات';
    }
  });

  readonly returnsNavLabel = computed<string>(() => {
    return this.industryCode() === 'RETAIL_FASHION' ? 'المرتجعات والاستبدال' : 'المرتجعات';
  });

  readonly categoryExamplePlaceholder = computed<string>(() => {
    switch (this.industryCode()) {
      case 'RESTAURANT_CAFE':
        return 'مثال: وجبات رئيسية، مشروبات ساخنة، حلويات...';
      case 'RETAIL_FOOD':
        return 'مثال: ألبان وأجبان، مخبوزات، مكسرات ومحمصة...';
      case 'RETAIL_FASHION':
        return 'مثال: ملابس رجالي، فساتين، أحذية رياضية...';
      case 'HEALTHCARE_PHARMACY':
        return 'مثال: مسكنات، مضادات حيوية، عناية بالبشرة...';
      case 'ELECTRONICS':
        return 'مثال: هواتف ذكية، شاشات، إكسسوارات...';
      case 'GENERAL_RETAIL':
        return 'مثال: أدوات مكتبية، تغليف وهدايا، خدمات تصوير...';
      default:
        return 'مثال: التصنيف الرئيسي للمنتجات...';
    }
  });

  readonly itemExamplePlaceholder = computed<string>(() => {
    switch (this.industryCode()) {
      case 'RESTAURANT_CAFE':
        return 'مثال: برجر دبل سوبريم، كابتشينو...';
      case 'RETAIL_FOOD':
        return 'مثال: جبنة رومي قديمة، قهوة تركي محمصة...';
      case 'RETAIL_FASHION':
        return 'مثال: تيشيرت بولو قطن، بنطلون جينز...';
      case 'HEALTHCARE_PHARMACY':
        return 'مثال: بنادول إكسترا 500 مجم، أوجمنتين...';
      case 'ELECTRONICS':
        return 'مثال: آيفون 16 برو 256 جيجا، شاشة سامسونج...';
      case 'GENERAL_RETAIL':
        return 'مثال: كشكول سلك 100 ورقة، خدمة تغليف هدايا...';
      default:
        return 'أدخل اسم الصنف أو المنتج التجاري...';
    }
  });
}
