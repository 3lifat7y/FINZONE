import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Global Enterprise Data Table Primitive
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Component-Catalog.md:
 * - 24px container radius standard (rounded-[24px]).
 * - Soft Mint header surface (#E9EFEB) in Light Mode / Charcoal surface in Dark Mode.
 * - Crisp Pure White table body with subtle row dividers and responsive mobile card view.
 */
@Component({
  selector: 'app-data-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <div class="w-full overflow-hidden rounded-[24px] bg-[#FFFFFF] dark:bg-[#242A30] border border-[#E2E8E3] dark:border-[#2D3339] shadow-sm data-table-wrapper" dir="rtl">
      <!-- Desktop & Tablet Table View -->
      <div [ngClass]="hasMobileCards() ? 'hidden md:block' : ''" class="overflow-x-auto touch-scroll hide-scrollbar">
        <table class="w-full text-right text-xs sm:text-sm min-w-[580px]">
          <thead class="bg-[#E9EFEB] dark:bg-[#1E242B] text-[#5A6860] dark:text-[#9BAAA0] text-xs font-bold uppercase tracking-wider border-b border-[#E2E8E3] dark:border-[#2D3339] data-table-head">
            <ng-content select="[table-header]"></ng-content>
          </thead>
          <tbody class="divide-y divide-[#E2E8E3] dark:divide-[#2D3339] text-[#111315] dark:text-[#F3F5F3] data-table-body">
            <ng-content select="[table-body]"></ng-content>
          </tbody>
        </table>
      </div>

      <!-- Mobile Card-Based Responsive View -->
      @if (hasMobileCards()) {
        <div class="block md:hidden p-3.5 space-y-3 data-table-mobile-cards">
          <ng-content select="[table-mobile-cards]"></ng-content>
        </div>
      }

      @if (hasPagination()) {
        <div class="px-4 sm:px-6 py-3 border-t border-[#E2E8E3] dark:border-[#2D3339] bg-[#FAFBF9] dark:bg-[#1C2025] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6860] dark:text-[#9BAAA0] data-table-pagination">
          <ng-content select="[table-pagination]"></ng-content>
        </div>
      }
    </div>
  `
})
export class DataTableComponent {
  readonly hasPagination = input<boolean>(false);
  readonly hasMobileCards = input<boolean>(false);
}
