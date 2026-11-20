import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PullToRefreshService } from '../../../core/services/pull-to-refresh.service';

/**
 * Pull-To-Refresh Visual Indicator Component
 * Renders a responsive, smooth, luxury-styled pull-to-refresh indicator at the top
 * of the application layout viewport, providing clear feedback for pulling, ready,
 * and refreshing states.
 */
@Component({
  selector: 'app-pull-to-refresh-indicator',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (ptr.isPulling() || ptr.isRefreshing()) {
      <div
        class="w-full flex justify-center items-center overflow-hidden transition-[height,opacity] duration-200 select-none pointer-events-none z-30"
        [style.height.px]="indicatorHeight()"
        [style.opacity]="indicatorOpacity()"
        role="status"
        aria-live="polite"
      >
        <div
          class="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1C1426]/95 border shadow-lg backdrop-blur-md transition-all duration-150"
          [ngClass]="ptr.isThresholdReached() || ptr.isRefreshing()
            ? 'border-[#F2BE45] text-[#F2BE45] shadow-[#F2BE45]/20 scale-100'
            : 'border-[#453157] text-[#B9AFC2] scale-95'"
        >
          <!-- Spinning Loader Icon when Refreshing -->
          @if (ptr.isRefreshing()) {
            <svg class="w-4 h-4 animate-spin text-[#F2BE45]" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
            </svg>
            <span class="text-xs font-bold text-[#F4EFF8]">جاري تحديث الصفحة...</span>
          } @else {
            <!-- Pulling / Ready Arrow Icon -->
            <svg
              class="w-4 h-4 transition-transform duration-200"
              [style.transform]="ptr.isThresholdReached() ? 'rotate(180deg)' : 'rotate(' + (ptr.pullProgress() * 180) + 'deg)'"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
            </svg>

            <span class="text-xs font-medium">
              @if (ptr.isThresholdReached()) {
                <span class="font-bold text-[#F2BE45]">اترك للتحديث الآن ✓</span>
              } @else {
                <span>اسحب لتحديث الصفحة...</span>
              }
            </span>
          }
        </div>
      </div>
    }
  `
})
export class PullToRefreshIndicatorComponent {
  readonly ptr = inject(PullToRefreshService);

  get indicatorHeight(): () => number {
    return () => {
      if (this.ptr.isRefreshing()) return 48;
      return Math.min(52, Math.max(0, this.ptr.pullDistance()));
    };
  }

  get indicatorOpacity(): () => number {
    return () => {
      if (this.ptr.isRefreshing()) return 1;
      return Math.min(1, Math.max(0.2, this.ptr.pullProgress()));
    };
  }
}
