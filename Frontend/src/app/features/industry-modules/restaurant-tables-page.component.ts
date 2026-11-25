import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IndustrySpecializationService, RestaurantTableDto } from '../../core/services/industry-specialization.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-restaurant-tables-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8]">🪑 إدارة الصالات والطاولات</h1>
          <p class="text-xs text-[#B9AFC2] mt-1">متابعة حالة إشغال الطاولات وربط طلبات الصالة بالكاشير</p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" (click)="openAddForm = !openAddForm" class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] text-[#111315] text-xs font-bold cursor-pointer">
            + إضافة طاولة
          </button>
          <a routerLink="/pos" class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-xs font-bold text-[#F4EFF8]">
            فتح نقطة البيع
          </a>
        </div>
      </div>

      @if (openAddForm) {
        <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#F2BE45]/60 space-y-4 text-xs">
          <h2 class="font-bold text-[#F2BE45]">تسجيل / تعديل طاولة</h2>
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input type="text" [(ngModel)]="form.tableNumber" placeholder="رقم الطاولة (مثال: T-1)" class="px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
            <input type="text" [(ngModel)]="form.name" placeholder="اسم الطاولة (مثال: طاولة 1)" class="px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
            <input type="text" [(ngModel)]="form.zone" placeholder="المنطقة / الصالة" class="px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
            <input type="number" min="1" [(ngModel)]="form.capacity" placeholder="السعة" class="px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" (click)="saveTable()" class="px-4 py-2 rounded-xl bg-[#16A34A] text-white font-bold cursor-pointer">حفظ الطاولة</button>
          </div>
        </div>
      }

      @if (tables().length === 0) {
        <div class="p-10 text-center rounded-2xl bg-[#1C1426] border border-dashed border-[#453157] text-xs text-[#B9AFC2]">
          لا توجد طاولات مسجلة بعد. أضف أول طاولة لبدء تنظيم الصالة.
        </div>
      } @else {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          @for (t of tables(); track t.id) {
            <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] space-y-3 shadow-md">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-[11px] font-mono text-[#F2BE45]">#{{ t.tableNumber }} • {{ t.zone }}</span>
                  <h3 class="text-base font-bold text-[#F4EFF8]">{{ t.name }}</h3>
                  <p class="text-[11px] text-[#B9AFC2]">السعة: {{ t.capacity }} أفراد</p>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                  [ngClass]="{
                    'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-[#14532D] dark:text-[#86EFAC] dark:border-transparent': t.status === 'Available',
                    'bg-rose-100 text-rose-800 border-rose-200 dark:bg-[#7F1D1D] dark:text-[#FCA5A5] dark:border-transparent': t.status === 'Occupied',
                    'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/70 dark:text-amber-200 dark:border-transparent': t.status === 'Reserved'
                  }">
                  {{ t.status === 'Available' ? 'متاحة' : (t.status === 'Occupied' ? 'مشغولة' : 'محجوزة') }}
                </span>
              </div>
              <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#453157]/60 text-[11px]">
                <select [ngModel]="t.status" (ngModelChange)="changeStatus(t, $event)" class="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]">
                  <option value="Available">متاحة</option>
                  <option value="Occupied">مشغولة</option>
                  <option value="Reserved">محجوزة</option>
                </select>
                <button type="button" (click)="removeTable(t)" class="min-h-[38px] inline-flex items-center px-3 py-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer">حذف</button>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `
})
export class RestaurantTablesPageComponent implements OnInit {
  private readonly specService = inject(IndustrySpecializationService);
  private readonly toast = inject(ToastService);

  readonly tables = signal<RestaurantTableDto[]>([]);
  openAddForm = false;
  form = { tableNumber: '', name: '', zone: 'الصالة الرئيسية', capacity: 4 };

  ngOnInit(): void {
    this.loadTables();
  }

  loadTables(): void {
    this.specService.getTables().subscribe({
      next: (data) => this.tables.set(data || [])
    });
  }

  saveTable(): void {
    if (!this.form.tableNumber.trim() || !this.form.name.trim()) {
      this.toast.showError('يرجى إدخال رقم واسم الطاولة');
      return;
    }
    this.specService.upsertTable(this.form).subscribe({
      next: () => {
        this.toast.showSuccess('تم حفظ الطاولة بنجاح');
        this.form = { tableNumber: '', name: '', zone: 'الصالة الرئيسية', capacity: 4 };
        this.openAddForm = false;
        this.loadTables();
      },
      error: (err) => this.toast.showError(err?.error?.detail || 'تعذر حفظ الطاولة')
    });
  }

  changeStatus(table: RestaurantTableDto, status: string): void {
    this.specService.upsertTable({
      id: table.id,
      tableNumber: table.tableNumber,
      name: table.name,
      zone: table.zone,
      capacity: table.capacity,
      status
    }).subscribe({
      next: () => this.loadTables()
    });
  }

  removeTable(table: RestaurantTableDto): void {
    this.specService.deleteTable(table.id).subscribe({
      next: () => {
        this.toast.showInfo('تم حذف الطاولة');
        this.loadTables();
      }
    });
  }
}
