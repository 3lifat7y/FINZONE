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
        <span class="font-medium text-text-primary">{{ displayName() }}</span>
        <div class="flex items-center gap-1.5 font-mono text-xs">
          <span class="font-bold text-text-primary">{{ formattedCurrent() }}</span>
          <span class="text-text-muted">/</span>
          <span class="text-text-secondary">{{ formattedLimit() }}</span>
          <span
            class="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
            [ngClass]="statusPillClass()"
          >
            {{ percentage() }}%
          </span>
        </div>
      </div>

      <div class="w-full h-2 bg-surface-tertiary rounded-full overflow-hidden">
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
    if (this.isExhausted() || this.percentage() >= 100) return 'bg-rose-500';
    if (this.percentage() >= 75) return 'bg-amber-500';
    return 'bg-emerald-500';
  });

  statusPillClass = computed(() => {
    if (this.isExhausted() || this.percentage() >= 100) return 'bg-rose-500/10 text-rose-500 border border-rose-500/30';
    if (this.percentage() >= 75) return 'bg-amber-500/10 text-amber-500 border border-amber-500/30';
    return 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30';
  });
}
