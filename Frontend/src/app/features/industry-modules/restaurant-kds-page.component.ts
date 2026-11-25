import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IndustrySpecializationService, KitchenOrderTicketDto } from '../../core/services/industry-specialization.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-restaurant-kds-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DatePipe, RouterLink],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8]">👨‍🍳 شاشة المطبخ الحية (KDS)</h1>
          <p class="text-xs text-[#B9AFC2] mt-1">متابعة وتحديث حالات تذاكر تحضير المطبخ والبار لحظياً</p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" (click)="loadOrders()" class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#E9FF78] text-[#111315] text-xs font-bold cursor-pointer">
            تحديث التذاكر
          </button>
          <a routerLink="/pos" class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#30213D] border border-[#453157] text-xs font-bold text-[#F4EFF8]">
            نقطة البيع
          </a>
        </div>
      </div>

      <div class="flex flex-wrap gap-2 text-xs">
        @for (st of ['', 'Pending', 'Preparing', 'Ready', 'Served']; track st) {
          <button
            type="button"
            (click)="filterStatus.set(st); loadOrders()"
            class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-full font-bold border cursor-pointer"
            [ngClass]="filterStatus() === st ? 'bg-[#F2BE45] text-[#1C1426] border-[#F2BE45]' : 'bg-[#1C1426] text-[#B9AFC2] border-[#453157]'">
            {{ st === '' ? 'الكل' : (st === 'Pending' ? 'قيد الانتظار' : (st === 'Preparing' ? 'جاري التحضير' : (st === 'Ready' ? 'جاهز' : 'تم التقديم'))) }}
          </button>
        }
      </div>

      @if (orders().length === 0) {
        <div class="p-10 text-center rounded-2xl bg-[#1C1426] border border-dashed border-[#453157] text-xs text-[#B9AFC2]">
          لا توجد تذاكر مطبخ مطابقة حالياً.
        </div>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          @for (k of orders(); track k.id) {
            <div class="p-4 rounded-2xl bg-[#1C1426] border border-[#453157] space-y-3 shadow-md text-xs">
              <div class="flex items-start justify-between border-b border-slate-200 dark:border-[#453157] pb-2">
                <div>
                  <span class="font-mono font-bold text-amber-700 dark:text-[#F2BE45]">{{ k.orderNumber }}</span>
                  <p class="text-[11px] text-[#B9AFC2]">{{ k.station }} @if (k.tableName) { • {{ k.tableName }} }</p>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-lime-100 text-lime-900 border-lime-300 dark:bg-[#30213D] dark:text-[#E9FF78] dark:border-transparent">
                  {{ k.status }}
                </span>
              </div>
              <div class="space-y-2 text-slate-900 dark:text-[#F4EFF8]">
                @for (item of parseItems(k.itemsSnapshotJson); track $index) {
                  <div class="p-2 rounded-lg bg-slate-100 dark:bg-[#25292E]/70 border border-slate-200 dark:border-[#453157]/60 space-y-0.5">
                    <div class="flex justify-between items-center">
                      <span class="font-bold text-slate-900 dark:text-[#F4EFF8]">{{ item.name || item.productName }}</span>
                      <span class="font-mono font-bold text-amber-700 dark:text-[#F2BE45]">× {{ item.qty || item.quantity || 1 }}</span>
                    </div>
                    @if (item.size) {
                      <div class="text-[11px] text-amber-700 dark:text-amber-300">الحجم: {{ item.size }}</div>
                    }
                    @if (item.addOns && item.addOns.length) {
                      <div class="text-[11px] text-emerald-700 dark:text-emerald-300">إضافات: {{ item.addOns.join('، ') }}</div>
                    }
                    @if (item.kitchenNotes) {
                      <div class="text-[11px] text-red-700 dark:text-red-300 font-semibold">ملاحظة: {{ item.kitchenNotes }}</div>
                    }
                  </div>
                }
              </div>
              @if (k.notes) {
                <p class="p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-900 dark:bg-[#30213D]/60 dark:border-transparent dark:text-amber-200">{{ k.notes }}</p>
              }
              <div class="flex flex-wrap gap-2 pt-2 border-t border-[#453157]/60">
                @if (k.status === 'Pending') {
                  <button type="button" (click)="advance(k, 'Preparing')" class="min-h-[38px] inline-flex items-center px-3.5 py-2 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">بدء التحضير</button>
                }
                @if (k.status === 'Preparing' || k.status === 'Pending') {
                  <button type="button" (click)="advance(k, 'Ready')" class="min-h-[38px] inline-flex items-center px-3.5 py-2 rounded-lg bg-[#16A34A] text-white font-bold cursor-pointer">جاهز</button>
                }
                @if (k.status === 'Ready') {
                  <button type="button" (click)="advance(k, 'Served')" class="min-h-[38px] inline-flex items-center px-3.5 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer">تم التقديم</button>
                }
              </div>
              <p class="text-[10px] text-[#8E829B] font-mono">{{ k.createdAtUtc | date:'HH:mm' }}</p>
            </div>
          }
        </div>
      }
    </div>
  `
})
export class RestaurantKdsPageComponent implements OnInit {
  private readonly specService = inject(IndustrySpecializationService);
  private readonly toast = inject(ToastService);

  readonly orders = signal<KitchenOrderTicketDto[]>([]);
  readonly filterStatus = signal<string>('');

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.specService.getKitchenOrders(this.filterStatus() || undefined).subscribe({
      next: (data) => this.orders.set(data || [])
    });
  }

  advance(ticket: KitchenOrderTicketDto, nextStatus: string): void {
    this.specService.updateKitchenOrderStatus(ticket.id, nextStatus).subscribe({
      next: () => {
        this.toast.showSuccess(`تم تحديث حالة التذكرة ${ticket.orderNumber}`);
        this.loadOrders();
      }
    });
  }

  parseItems(json: string): any[] {
    try {
      const parsed = JSON.parse(json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}
