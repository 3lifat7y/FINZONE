import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InventoryService } from '../../core/services/inventory.service';
import { InventorySerialUnitDto, WarrantyLookupResultDto } from '../../core/models/inventory.models';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-electronics-serials-warranty-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8]">🛡️ سجل السيريال والاستعلام عن الضمان والصيانة</h1>
          <p class="text-xs text-[#B9AFC2] mt-1">تتبع حالة كل جهاز بالرقم التسلسلي / IMEI وفحص صلاحية الضمان</p>
        </div>
        <a routerLink="/inventory" class="px-4 py-2 rounded-xl bg-[#E9FF78] text-[#111315] text-xs font-bold">
          المخزون العام
        </a>
      </div>

      <!-- Instant Warranty Lookup Card -->
      <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#F2BE45]/50 space-y-4 text-xs">
        <h2 class="text-sm font-bold text-[#F2BE45]">استعلام فوري عن الضمان برقم السيريال / IMEI</h2>
        <div class="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            [(ngModel)]="warrantyQuery"
            (keyup.enter)="checkWarranty()"
            placeholder="امسح أو اكتب السيريال / IMEI (مثال: SN-A55-001)..."
            class="flex-1 px-3 py-2.5 rounded-xl bg-[#30213D] border border-[#453157] text-[#F4EFF8] font-mono"
          />
          <button type="button" (click)="checkWarranty()" class="px-5 py-2.5 rounded-xl bg-[#F2BE45] text-[#1C1426] font-bold cursor-pointer">
            فحص الضمان
          </button>
        </div>

        @if (warrantyResult(); as w) {
          <div class="p-4 rounded-xl bg-[#30213D] border border-[#453157] grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><span class="text-[#B9AFC2]">الجهاز:</span><p class="font-bold text-[#F4EFF8]">{{ w.productName }}</p></div>
            <div><span class="text-[#B9AFC2]">السيريال:</span><p class="font-mono font-bold text-[#F2BE45]">{{ w.serialNumber }}</p></div>
            <div><span class="text-[#B9AFC2]">العميل / الفاتورة:</span><p class="text-[#F4EFF8]">{{ w.customerName || '—' }} ({{ w.salesInvoiceNumber || 'غير مباع' }})</p></div>
            <div>
              <span class="text-[#B9AFC2]">حالة الضمان:</span>
              @if (w.isWarrantyActive) {
                <p class="font-bold text-[#86EFAC]">ساري (متبقي {{ w.daysRemaining }} يوم • حتى {{ w.warrantyExpiryUtc?.substring(0, 10) }})</p>
              } @else {
                <p class="font-bold text-[#FCA5A5]">غير ساري / بدون ضمان</p>
              }
            </div>
          </div>
        }
      </div>

      <!-- Serials Ledger -->
      <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] space-y-4 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-sm font-bold text-[#F4EFF8]">سجل الوحدات المسلسلة بالمخزن والمبيعات</h2>
          <div class="flex items-center gap-2">
            <input type="text" [(ngModel)]="searchTerm" (keyup.enter)="loadSerials()" placeholder="بحث..." class="px-3 py-1.5 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
            <select [(ngModel)]="statusFilter" (ngModelChange)="loadSerials()" class="px-3 py-1.5 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]">
              <option value="">كل الحالات</option>
              <option value="InStock">بالمخزن</option>
              <option value="Sold">مباع</option>
              <option value="Returned">مرتجع</option>
              <option value="Defective">معيب</option>
            </select>
          </div>
        </div>

        <div class="overflow-x-auto rounded-xl border border-[#453157]">
          <table class="w-full text-right">
            <thead class="bg-[#30213D] text-[#D99B32]">
              <tr>
                <th class="p-2.5">السيريال</th>
                <th class="p-2.5">الجهاز</th>
                <th class="p-2.5">الحالة</th>
                <th class="p-2.5">العميل</th>
                <th class="p-2.5">انتهاء الضمان</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
              @for (s of serialUnits(); track s.id) {
                <tr>
                  <td class="p-2.5 font-mono font-bold text-[#F2BE45]">{{ s.serialNumber }}</td>
                  <td class="p-2.5 font-bold">{{ s.productName }}</td>
                  <td class="p-2.5">{{ s.status }}</td>
                  <td class="p-2.5">{{ s.customerName || '—' }}</td>
                  <td class="p-2.5 font-mono">{{ s.warrantyExpiryUtc ? s.warrantyExpiryUtc.substring(0, 10) : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `
})
export class ElectronicsSerialsWarrantyPageComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);
  private readonly toast = inject(ToastService);

  readonly serialUnits = signal<InventorySerialUnitDto[]>([]);
  readonly warrantyResult = signal<WarrantyLookupResultDto | null>(null);
  warrantyQuery = '';
  searchTerm = '';
  statusFilter = '';

  ngOnInit(): void {
    this.loadSerials();
  }

  loadSerials(): void {
    this.inventoryService.getSerialUnits(this.searchTerm || undefined, this.statusFilter || undefined).subscribe({
      next: (data) => this.serialUnits.set(data || [])
    });
  }

  checkWarranty(): void {
    if (!this.warrantyQuery.trim()) return;
    this.inventoryService.lookupWarranty(this.warrantyQuery).subscribe({
      next: (res) => this.warrantyResult.set(res),
      error: () => {
        this.warrantyResult.set(null);
        this.toast.showError('لم يتم العثور على سيريال أو IMEI مطابق');
      }
    });
  }
}
