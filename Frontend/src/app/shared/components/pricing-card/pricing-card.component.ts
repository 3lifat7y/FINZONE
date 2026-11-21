import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SubscriptionPlanDto } from '../../../core/models/subscription.models';

@Component({
  selector: 'app-pricing-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div
      class="relative flex flex-col p-6 rounded-[24px] border transition-all duration-300"
      [ngClass]="{
        'bg-[#FFFFFF] dark:bg-[#242A30] border-2 border-[#E9FF78] shadow-lg shadow-[#E9FF78]/10 ring-2 ring-[#E9FF78]/30': isCurrentPlan(),
        'bg-[#FFFFFF] dark:bg-[#1C1F23] border-[#E2E8E3] dark:border-[#2D3339] hover:border-[#D0DCD2] dark:hover:border-[#3E454E] hover:shadow-md': !isCurrentPlan()
      }"
      dir="rtl"
    >
      @if (isCurrentPlan()) {
        <div class="absolute -top-3.5 left-1/2 -translate-x-1/2">
          <span class="px-3.5 py-1 rounded-full text-xs font-bold bg-[#E9FF78] text-[#111315] shadow-sm select-none border border-[#111315]/10">
            خطتك الحالية
          </span>
        </div>
      }

      @if (!plan().isActive) {
        <div class="mb-3">
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E9EFEB] dark:bg-[#24272C] text-[#5A6860] dark:text-[#9BAAA0] border border-[#D0DCD2] dark:border-[#2D3339]">
            مسودة تجارية (غير نشطة)
          </span>
        </div>
      }

      <div class="mb-4">
        <h3 class="text-xl font-bold text-[#111315] dark:text-[#F3F5F3]">{{ plan().name }}</h3>
        @if (plan().description) {
          <p class="text-sm text-[#5A6860] dark:text-[#9BAAA0] mt-1">{{ plan().description }}</p>
        }
      </div>

      <div class="mb-6 flex items-baseline gap-1 font-mono">
        <span class="text-3xl font-extrabold text-[#111315] dark:text-[#F3F5F3]">
          {{ isAnnual() ? plan().annualPrice : plan().monthlyPrice }}
        </span>
        <span class="text-sm font-medium text-[#5A6860] dark:text-[#9BAAA0]">
          جنيه / {{ isAnnual() ? 'سنوياً' : 'شهرياً' }}
        </span>
      </div>

      <div class="space-y-3 mb-8 flex-1">
        <div class="text-xs font-bold text-[#5A6860] dark:text-[#9BAAA0] tracking-wider uppercase">
          حدود الاستخدام والميزات
        </div>

        <div class="flex items-center gap-2 text-sm text-[#5A6860] dark:text-[#9BAAA0]">
          <svg class="w-4 h-4 text-[#10B981] dark:text-[#E9FF78] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
          <span>حتى <strong class="text-[#111315] dark:text-[#F3F5F3]">{{ plan().maxProducts < 0 ? 'غير محدود' : plan().maxProducts.toLocaleString('en-US') }}</strong> منتج في الكتالوج</span>
        </div>

        <div class="flex items-center gap-2 text-sm text-[#5A6860] dark:text-[#9BAAA0]">
          <svg class="w-4 h-4 text-[#10B981] dark:text-[#E9FF78] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
          <span>حتى <strong class="text-[#111315] dark:text-[#F3F5F3]">{{ plan().maxUsers }}</strong> مستخدمين ونقاط كاشير</span>
        </div>

        @if (plan().maxMonthlyAiScans > 0) {
          <div class="flex items-center gap-2 text-sm text-[#5A6860] dark:text-[#9BAAA0]">
            <svg class="w-4 h-4 text-[#10B981] dark:text-[#E9FF78] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
            <span><strong class="text-[#111315] dark:text-[#F3F5F3]">{{ plan().maxMonthlyAiScans }}</strong> مسح فواتير ذكي شهرياً</span>
          </div>
        }
      </div>

      <button
        type="button"
        (click)="selectPlan.emit(plan())"
        [disabled]="isCurrentPlan() || !plan().isActive"
        class="w-full h-11 px-5 rounded-full text-sm font-bold transition-all text-center select-none flex items-center justify-center"
        [ngClass]="{
          'bg-[#E9EFEB] dark:bg-[#24272C] text-[#5A6860] dark:text-[#9BAAA0] cursor-default border border-[#D0DCD2] dark:border-[#2D3339]': isCurrentPlan(),
          'bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] active:scale-[0.98] shadow-sm': !isCurrentPlan() && plan().isActive,
          'bg-[#E9EFEB] dark:bg-[#24272C] text-[#5A6860] dark:text-[#9BAAA0] border border-[#D0DCD2] dark:border-[#2D3339] cursor-not-allowed': !plan().isActive
        }"
      >
        @if (isCurrentPlan()) {
          الخطة المفعلة حالياً
        } @else if (!plan().isActive) {
          غير متاحة للترقية حالياً
        } @else {
          اختيار هذه الخطة
        }
      </button>
    </div>
  `
})
export class PricingCardComponent {
  plan = input.required<SubscriptionPlanDto>();
  isCurrentPlan = input<boolean>(false);
  isAnnual = input<boolean>(false);

  selectPlan = output<SubscriptionPlanDto>();
}
