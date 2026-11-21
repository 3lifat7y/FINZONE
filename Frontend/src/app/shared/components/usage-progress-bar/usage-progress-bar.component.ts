import { Component, input, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-usage-progress-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="space-y-1.5 w-full">
      <div class="flex items-center justify-between text-xs">
        <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ displayName() }}</span>
        <div class="flex items-center gap-1.5 font-mono text-xs">
          <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ formattedCurrent() }}</span>
          <span class="text-[#8B9690] dark:text-[#6C7A71]">/</span>
          <span class="text-[#5A6860] dark:text-[#9BAAA0]">{{ formattedLimit() }}</span>
          <span
            class="px-2 py-0.5 rounded-full text-[10px] font-bold select-none"
            [ngClass]="statusPillClass()"
          >
            {{ percentage() }}%
          </span>
        </div>
      </div>

      <div class="w-full h-2 bg-[#E9EFEB] dark:bg-[#24272C] rounded-full overflow-hidden">
        <div
          class="h-full rounded-full transition-all duration-500 ease-out"
          [ngClass]="barColorClass()"
          [style.width.%]="normalizedPercentage()"
        ></div>
      </div>
    </div>
  `
})
export class UsageProgressBarComponent {
  displayName = input.required<string>();
  currentUsage = input.required<number>();
  maxLimit = input.required<number>();
  percentage = input.required<number>();
  isExhausted = input<boolean>(false);

  normalizedPercentage = computed(() => Math.min(100, Math.max(0, this.percentage())));

  formattedCurrent = computed(() => this.currentUsage().toLocaleString('en-US'));

  formattedLimit = computed(() => {
    const limit = this.maxLimit();
    return limit < 0 ? 'غير محدود' : limit.toLocaleString('en-US');
  });

  barColorClass = computed(() => {
    if (this.isExhausted() || this.percentage() >= 100) return 'bg-[#EF4444]';
    if (this.percentage() >= 75) return 'bg-[#F59E0B]';
    return 'bg-[#10B981] dark:bg-[#E9FF78]';
  });

  statusPillClass = computed(() => {
    if (this.isExhausted() || this.percentage() >= 100) {
      return 'bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 text-[#991B1B] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#EF4444]/40';
    }
    if (this.percentage() >= 75) {
      return 'bg-[#FFFBEB] dark:bg-[#78350F]/30 text-[#B45309] dark:text-[#FCD34D] border border-[#FDE68A] dark:border-[#F59E0B]/40';
    }
    return 'bg-[#ECFDF5] dark:bg-[#064E3B]/30 text-[#047857] dark:text-[#6EE7B7] border border-[#A7F3D0] dark:border-[#10B981]/40';
  });
}
