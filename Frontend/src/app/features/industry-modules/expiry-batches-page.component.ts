import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InventoryService } from '../../core/services/inventory.service';
import { InventoryBatchDto } from '../../core/models/inventory.models';

@Component({
  selector: 'app-expiry-batches-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8]">⏰ التشغيلات وتنبيهات انتهاء الصلاحية (FEFO)</h1>
          <p class="text-xs text-[#B9AFC2] mt-1">متابعة التشغيلات القريبة من الانتهاء والمنتهية مرتبة للأقرب انتهاءً</p>
        </div>
        <div class="flex items-center gap-2 text-xs">
          <select [(ngModel)]="withinDays" (ngModelChange)="loadBatches()" class="px-3 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8]">
            <option [ngValue]="30">خلال 30 يوماً</option>
            <option [ngValue]="60">خلال 60 يوماً</option>
            <option [ngValue]="90">خلال 90 يوماً</option>
            <option [ngValue]="0">كافة التشغيلات النشطة</option>
          </select>
          <a routerLink="/inventory" class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#E9FF78] text-[#111315] font-bold">
            المخزون العام
          </a>
        </div>
      </div>

      @if (batches().length === 0) {
        <div class="p-10 text-center rounded-2xl bg-[#1C1426] border border-dashed border-[#453157] text-xs text-[#B9AFC2]">
          لا توجد تشغيلات قريبة من الانتهاء ضمن النطاق المحدد.
        </div>
      } @else {
        <!-- Desktop Table View (>= 1024px) -->
        <div class="hidden lg:block overflow-x-auto rounded-2xl border border-[#453157] bg-[#1C1426]">
          <table class="w-full text-xs text-right">
            <thead class="bg-[#30213D] text-[#D99B32] font-bold">
              <tr>
                <th class="p-3">الصنف</th>
                <th class="p-3">رقم التشغيلة</th>
                <th class="p-3">تاريخ الانتهاء</th>
                <th class="p-3">الرصيد المتبقي</th>
                <th class="p-3">حالة الصلاحية</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
              @for (b of batches(); track b.id) {
                <tr>
                  <td class="p-3 font-bold text-[#F4EFF8]">
                    <a [routerLink]="['/inventory', b.productId]" class="hover:text-[#F2BE45] hover:underline">{{ b.productName }}</a>
                  </td>
                  <td class="p-3 font-mono">{{ b.batchNumber }}</td>
                  <td class="p-3 font-mono">{{ b.expiryDate ? b.expiryDate.substring(0, 10) : '—' }}</td>
                  <td class="p-3 font-mono font-bold text-[#F2BE45]">{{ b.remainingQuantity }} / {{ b.initialQuantity }}</td>
                  <td class="p-3 whitespace-nowrap">
                    @if (b.isExpired) {
                      <span class="inline-block px-2.5 py-0.5 rounded-full bg-[#7F1D1D] text-[#FCA5A5] font-bold">منتهي الصلاحية</span>
                    } @else if ((b.daysUntilExpiry ?? 999) <= 30) {
                      <span class="inline-block px-2.5 py-0.5 rounded-full bg-red-900/70 text-red-200 font-bold">حرج (متبقي {{ b.daysUntilExpiry }} يوم)</span>
                    } @else if ((b.daysUntilExpiry ?? 999) <= 90) {
                      <span class="inline-block px-2.5 py-0.5 rounded-full bg-amber-900/70 text-amber-200 font-bold">قريب الانتهاء ({{ b.daysUntilExpiry }} يوم)</span>
                    } @else {
                      <span class="inline-block px-2.5 py-0.5 rounded-full bg-[#14532D] text-[#86EFAC] font-bold">آمن</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Mobile & Tablet Cards View (< 1024px) -->
        <div class="block lg:hidden space-y-3">
          @for (b of batches(); track b.id) {
            <div class="p-4 rounded-2xl border border-[#453157] bg-[#1C1426] space-y-3 shadow-sm text-xs">
              <div class="flex items-start justify-between gap-2 border-b border-[#453157]/60 pb-2.5">
                <a [routerLink]="['/inventory', b.productId]" class="font-bold text-sm text-[#F4EFF8] hover:text-[#F2BE45] min-h-[36px] inline-flex items-center">
                  {{ b.productName }}
                </a>
                @if (b.isExpired) {
                  <span class="px-2.5 py-1 rounded-full bg-[#7F1D1D] text-[#FCA5A5] text-[11px] font-bold whitespace-nowrap flex-shrink-0">منتهي الصلاحية</span>
                } @else if ((b.daysUntilExpiry ?? 999) <= 30) {
                  <span class="px-2.5 py-1 rounded-full bg-red-900/70 text-red-200 text-[11px] font-bold whitespace-nowrap flex-shrink-0">حرج (متبقي {{ b.daysUntilExpiry }} يوم)</span>
                } @else if ((b.daysUntilExpiry ?? 999) <= 90) {
                  <span class="px-2.5 py-1 rounded-full bg-amber-900/70 text-amber-200 text-[11px] font-bold whitespace-nowrap flex-shrink-0">قريب الانتهاء ({{ b.daysUntilExpiry }} يوم)</span>
                } @else {
                  <span class="px-2.5 py-1 rounded-full bg-[#14532D] text-[#86EFAC] text-[11px] font-bold whitespace-nowrap flex-shrink-0">آمن</span>
                }
              </div>
              <div class="grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span class="text-[#B9AFC2] block">التشغيلة</span>
                  <span class="font-mono text-[#F4EFF8]">{{ b.batchNumber }}</span>
                </div>
                <div>
                  <span class="text-[#B9AFC2] block">الانتهاء</span>
                  <span class="font-mono text-[#F4EFF8]">{{ b.expiryDate ? b.expiryDate.substring(0, 10) : '—' }}</span>
                </div>
                <div class="text-left">
                  <span class="text-[#B9AFC2] block">المتبقي</span>
                  <span class="font-mono font-bold text-[#F2BE45]">{{ b.remainingQuantity }} / {{ b.initialQuantity }}</span>
                </div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `
})
export class ExpiryBatchesPageComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);

  readonly batches = signal<InventoryBatchDto[]>([]);
  withinDays = 90;

  ngOnInit(): void {
    this.loadBatches();
  }

  loadBatches(): void {
    this.inventoryService.getBatches(this.withinDays, true).subscribe({
      next: (data) => this.batches.set(data || [])
    });
  }
}
