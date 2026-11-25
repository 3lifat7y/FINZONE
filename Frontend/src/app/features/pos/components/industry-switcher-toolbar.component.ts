import {
  Component,
  input,
  output,
  signal,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { StoreIndustryProfileDto } from '../../../core/models/industry-profile.models';

export interface IndustryDefinition {
  code: string;
  nameAr: string;
  subtypeCode: string;
  subtypeNameAr: string;
  icon: string;
  operatingMode: string;
  colorClass: string;
  capabilities: string[];
}

@Component({
  selector: 'app-industry-switcher-toolbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="flex items-center gap-1.5 p-1.5 rounded-xl bg-gray-50 dark:bg-[#1E2226] border border-[#D0DCD2] dark:border-[#2D3339] text-xs select-none" dir="rtl">
      <div class="flex items-center gap-1.5 px-2 text-[#555E57] dark:text-[#9DA4A0] font-bold">
        <span>🔄</span>
        <span class="hidden sm:inline">تخصيص النشاط:</span>
      </div>

      <div class="flex items-center gap-1 overflow-x-auto touch-scroll">
        @for (ind of industries; track ind.code) {
          <button
            type="button"
            (click)="selectIndustry(ind)"
            [ngClass]="activeProfile()?.industryCode === ind.code ? ind.colorClass + ' shadow-sm font-black ring-2 ring-offset-1' : 'bg-white dark:bg-[#25292E] text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-[#2D3339]'"
            class="min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer flex-shrink-0"
            [attr.data-testid]="'switch-industry-' + ind.code"
            [title]="ind.nameAr + ' (' + ind.operatingMode + ')'"
          >
            <span>{{ ind.icon }}</span>
            <span>{{ ind.nameAr }}</span>
            @if (activeProfile()?.industryCode === ind.code) {
              <span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
            }
          </button>
        }
      </div>
    </div>
  `
})
export class IndustrySwitcherToolbarComponent {
  readonly activeProfile = input<StoreIndustryProfileDto | null>(null);
  readonly industrySelected = output<StoreIndustryProfileDto>();

  readonly industries: IndustryDefinition[] = [
    {
      code: 'RESTAURANT_CAFE',
      nameAr: 'المطاعم والكافيهات',
      subtypeCode: 'FAST_CASUAL',
      subtypeNameAr: 'وجبات سريعة وكافيه',
      icon: '🍔',
      operatingMode: 'لمس بصري 100%',
      colorClass: 'bg-amber-600 text-white ring-amber-500',
      capabilities: ['KitchenOrders', 'DeliveryOrders', 'TableManagement']
    },
    {
      code: 'RETAIL_FOOD',
      nameAr: 'السوبرماركت والمحامص',
      subtypeCode: 'SUPERMARKET',
      subtypeNameAr: 'سوبرماركت ومحامص',
      icon: '🛒',
      operatingMode: 'هجين (ماسح + أزرار وميزان)',
      colorClass: 'bg-purple-600 text-white ring-purple-500',
      capabilities: ['BarcodeScanning', 'WeightScale', 'MultiBuyPromotions']
    },
    {
      code: 'RETAIL_FASHION',
      nameAr: 'الملابس والأزياء',
      subtypeCode: 'APPAREL',
      subtypeNameAr: 'أزياء وأحذية',
      icon: '👔',
      operatingMode: 'ماسح + مصفوفة مقاس ولون',
      colorClass: 'bg-pink-600 text-white ring-pink-500',
      capabilities: ['VariantMatrix', 'SkuBarcode', 'ReturnPolicy14Days']
    },
    {
      code: 'HEALTHCARE_PHARMACY',
      nameAr: 'الصيدليات والطبية',
      subtypeCode: 'COMMUNITY_PHARMACY',
      subtypeNameAr: 'صيدلية ومستلزمات',
      icon: '💊',
      operatingMode: 'ماسح + تجزئة وبدائل',
      colorClass: 'bg-emerald-600 text-white ring-emerald-500',
      capabilities: ['BlisterFractions', 'ExpiryBlocker', 'GenericSubstitutes']
    },
    {
      code: 'ELECTRONICS',
      nameAr: 'الإلكترونيات والضمان',
      subtypeCode: 'MOBILE_APPLIANCES',
      subtypeNameAr: 'موبايل وأجهزة منزلية',
      icon: '📱',
      operatingMode: 'ماسح + سيريال إلزامي',
      colorClass: 'bg-blue-600 text-white ring-blue-500',
      capabilities: ['MandatorySerial', 'WarrantyCertificate', 'SplitTender']
    },
    {
      code: 'GENERAL_RETAIL',
      nameAr: 'التجزئة والمكتبات',
      subtypeCode: 'BOOKSTORE_GIFTS',
      subtypeNameAr: 'مكتبات وهدايا',
      icon: '📚',
      operatingMode: 'ماسح 100% + خدمات',
      colorClass: 'bg-indigo-600 text-white ring-indigo-500',
      capabilities: ['QuickServices', 'QuantityMultiplier', 'FastBarcodeScan']
    }
  ];

  selectIndustry(ind: IndustryDefinition): void {
    const profile: StoreIndustryProfileDto = {
      tenantId: this.activeProfile()?.tenantId || 'tenant-demo',
      storeName: this.activeProfile()?.storeName || 'متجر MONO التجريبي',
      industryCode: ind.code,
      industryNameAr: ind.nameAr,
      industryNameEn: ind.code,
      subtypeCode: ind.subtypeCode,
      subtypeNameAr: ind.subtypeNameAr,
      subtypeNameEn: ind.subtypeCode,
      icon: ind.icon,
      capabilities: ind.capabilities,
      customConfigurationsJson: null,
      hasValidProfile: true
    };

    this.industrySelected.emit(profile);
  }
}
