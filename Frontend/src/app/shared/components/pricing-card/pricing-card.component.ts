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
      class="relative flex flex-col p-6 rounded-2xl border transition-all duration-300"
      [ngClass]="{
        'bg-surface-secondary border-primary/40 shadow-lg shadow-primary/5 ring-1 ring-primary/20': isCurrentPlan(),
        'bg-surface border-border hover:border-border-strong hover:shadow-md': !isCurrentPlan()
      }"
    >
      @if (isCurrentPlan()) {
        <div class="absolute -top-3 left-1/2 -translate-x-1/2">
          <span class="px-3 py-1 rounded-full text-xs font-bold bg-primary text-primary-contrast shadow-sm select-none">
            خطتك الحالية
          </span>
        </div>
      }

      @if (!plan().isActive) {
        <div class="mb-3">
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-surface-tertiary text-text-muted border border-border">
            مسودة تجارية (غير نشطة)
          </span>
        </div>
      }

      <div class="mb-4">
        <h3 class="text-xl font-bold text-text-primary">{{ plan().name }}</h3>
        @if (plan().description) {
          <p class="text-sm text-text-secondary mt-1">{{ plan().description }}</p>
        }
      </div>

      <div class="mb-6 flex items-baseline gap-1 font-mono">
        <span class="text-3xl font-extrabold text-text-primary">
          {{ isAnnual() ? plan().annualPrice : plan().monthlyPrice }}
        </span>
        <span class="text-sm font-medium text-text-muted">
          جنيه / {{ isAnnual() ? 'سنوياً' : 'شهرياً' }}
        </span>
      </div>

      <div class="space-y-3 mb-8 flex-1">
        <div class="text-xs font-semibold text-text-muted tracking-wider uppercase">
          حدود الاستخدام والميزات
        </div>

        <div class="flex items-center gap-2 text-sm text-text-secondary">
          <svg class="w-4 h-4 text-emerald-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
          <span>حتى <strong>{{ plan().maxProducts < 0 ? 'غير محدود' : plan().maxProducts.toLocaleString('en-US') }}</strong> منتج في الكتالوج</span>
        </div>

        <div class="flex items-center gap-2 text-sm text-text-secondary">
          <svg class="w-4 h-4 text-emerald-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
          <span>حتى <strong>{{ plan().maxUsers }}</strong> مستخدمين ونقاط كاشير</span>
        </div>

        @if (plan().maxMonthlyAiScans > 0) {
          <div class="flex items-center gap-2 text-sm text-text-secondary">
            <svg class="w-4 h-4 text-emerald-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
            <span><strong>{{ plan().maxMonthlyAiScans }}</strong> مسح فواتير ذكي شهرياً</span>
          </div>
        }
      </div>

      <button
        type="button"
        (click)="selectPlan.emit(plan())"
        [disabled]="isCurrentPlan() || !plan().isActive"
        class="w-full py-2.5 px-4 rounded-xl text-sm font-bold transition-all text-center select-none"
        [ngClass]="{
          'bg-surface-tertiary text-text-muted cursor-default border border-border': isCurrentPlan(),
          'bg-primary text-primary-contrast hover:brightness-110 active:scale-[0.98] shadow-sm': !isCurrentPlan() && plan().isActive,
          'bg-surface-tertiary text-text-muted border border-border cursor-not-allowed': !plan().isActive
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
