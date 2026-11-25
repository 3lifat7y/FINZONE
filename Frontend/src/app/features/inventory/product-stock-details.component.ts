import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { InventoryService } from '../../core/services/inventory.service';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { ToastService } from '../../core/services/toast.service';
import { ProductStockDto } from '../../core/models/inventory.models';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { LoadingSpinnerComponent } from '../../shared/components/loading-spinner/loading-spinner.component';

/**
 * Product Stock Details & Movement Audit Component
 * Displays real-time physical inventory status for an individual perfume product.
 * Gracefully handles 404 unreceived products with Decision 11 educational guidance.
 * Reference: Implementation-Plans/Frontend/11-INVENTORY/SCREENS/PRODUCT-STOCK-DETAILS-SCREEN.md
 */
@Component({
  selector: 'app-product-stock-details',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ButtonComponent,
    BadgeComponent,
    LoadingSpinnerComponent
  ],
  template: `
    <div class="max-w-4xl mx-auto space-y-6 select-none" dir="rtl">
      <!-- Breadcrumb Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <div class="flex items-center flex-wrap gap-2">
            <a routerLink="/inventory" class="text-xs text-[#B9AFC2] hover:text-[#F2BE45] transition-colors">
              إدارة المخزون الفعلي
            </a>
            <span class="text-xs text-[#453157]">/</span>
            <span class="text-xs text-[#F2BE45] font-semibold">تفاصيل رصيد الصنف</span>
          </div>
          <h1 class="text-lg md:text-xl font-bold text-[#F4EFF8] tracking-wide mt-1">
            {{ stock() ? stock()?.productName : 'استعلام الرصيد المخزني' }}
          </h1>
        </div>

        <div class="flex items-center flex-wrap gap-2">
          <app-button
            variant="secondary"
            size="sm"
            routerLink="/inventory"
          >
            العودة للمخزون
          </app-button>

          @if (stock()) {
            <app-button
              variant="secondary"
              size="md"
              [routerLink]="['/products', stock()?.productId]"
            >
              عرض بطاقة المنتج
            </app-button>

            <app-button
              variant="secondary"
              size="md"
              (btnClick)="loadStock()"
              [disabled]="isLoading()"
            >
              <div class="flex items-center gap-1.5">
                <svg class="w-4 h-4 text-[#A69AA8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
                <span>تحديث</span>
              </div>
            </app-button>
          }
        </div>
      </div>

      <!-- Loading State -->
      @if (isLoading()) {
        <div class="flex flex-col items-center justify-center p-16">
          <app-loading-spinner size="lg" message="جاري استعلام الرصيد المخزني للصنف..." />
        </div>
      }

      <!-- DEC-11 Educational Handling: Product is Unreceived (404) -->
      @if (isUnreceived()) {
        <div class="p-6 rounded-2xl bg-[#78350F]/30 border border-[#F59E0B] text-[#FCD34D] shadow-xl space-y-4 animate-fade-in">
          <div class="flex items-center gap-3">
            
            <div>
              <h2 class="text-base font-bold text-[#FDE68A]">
                المنتج غير مستلم بعد في المخزن الفعلي (DEC-11)
              </h2>
              <p class="text-xs text-[#FEF3C7] mt-0.5">
                لم يتم تسجيل أي استلام فعلي لهذا الصنف في مستودع المتجر حتى الآن.
              </p>
            </div>
          </div>

          <div class="p-4 rounded-xl bg-[#1C1426]/70 border border-[#453157] text-xs text-[#F4EFF8] space-y-2 leading-relaxed">
            <p class="font-bold text-[#F2BE45]">
              لماذا لا يظهر هذا المنتج في جدول المخزون؟
            </p>
            <p class="text-[#B9AFC2]">
              وفقاً للقرار المعماري المعتمد <strong>(DEC-11)</strong> لنظام MONO، إنشاء المنتج في الدليل التجاري
              <strong>لا ينشئ رصيداً مخزنياً أولياً تلقائياً</strong>. ينشأ السجل المخزني الفعلي ذرياً عند أول تأكيد استلام لفاتورة مشتريات وتوريد معتمدة.
            </p>
          </div>

          <div class="flex items-center gap-3 pt-2">
            <app-button
              variant="primary"
              size="md"
              routerLink="/purchases/create"
            >
              + تسجيل فاتورة توريد واستلام لهذا المنتج
            </app-button>

            <app-button
              variant="secondary"
              size="md"
              routerLink="/inventory"
            >
              العودة لقائمة المخزون
            </app-button>
          </div>
        </div>
      }

      <!-- Active Stock Details View -->
      @if (stock()) {
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <!-- Main Stock Counter Card -->
          <div class="md:col-span-1 rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl flex flex-col items-center justify-center text-center space-y-3">
            <span class="text-xs text-[#B9AFC2] font-medium">الكمية المتوفرة حالياً للبيع</span>

            <!-- Bold 48px Counter -->
            <div class="text-5xl font-black text-[#F2BE45] font-mono tracking-tight">
              {{ stock()?.availableQuantity }}
            </div>
            <span class="text-xs text-[#D99B32] font-semibold">عبوة / وحدة في المستودع</span>

            <div class="pt-2">
              @if ((stock()?.availableQuantity || 0) > 5) {
                <app-badge variant="success">رصيد متوفر وكافي</app-badge>
              } @else if ((stock()?.availableQuantity || 0) > 0) {
                <app-badge variant="warning">رصيد منخفض (يتطلب توريد)</app-badge>
              } @else if ((stock()?.availableQuantity || 0) === 0) {
                <app-badge variant="danger">رصيد نافد بالكامل (0)</app-badge>
              } @else {
                <app-badge variant="danger">عجز بالمخزون (سالب: {{ stock()?.availableQuantity }})</app-badge>
              }
            </div>
          </div>

          <!-- Metadata & Movement Overview Card -->
          <div class="md:col-span-2 rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-4">
            <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2 border-b border-[#453157] pb-3">
              <span class="text-[#F2BE45]">⏱️</span>
              <span>حالة وتاريخ آخر حركة مخزنية</span>
            </h2>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
                <span class="text-[#B9AFC2] text-[11px]">معرّف المنتج (Product ID):</span>
                <p class="font-bold text-[#F4EFF8] text-sm font-mono">#{{ stock()?.productId }}</p>
              </div>

              <div class="p-3.5 rounded-xl bg-[#30213D]/40 border border-[#453157]/60 space-y-1">
                <span class="text-[#B9AFC2] text-[11px]">تاريخ آخر تحديث للمخزون:</span>
                <p class="font-bold text-[#F4EFF8] text-xs font-mono">
                  {{ formatCairoDateTime(stock()?.lastUpdatedUtc) }}
                </p>
              </div>
            </div>

            <!-- Operational Intake Action Button -->
            <div class="p-4 rounded-xl bg-[#30213D]/30 border border-[#453157] flex items-center justify-between">
              <div>
                <p class="text-xs font-bold text-[#F4EFF8]">هل تحتاج لزيادة الرصيد المخزني؟</p>
                <p class="text-[11px] text-[#B9AFC2] mt-0.5">قم بتسجيل فاتورة مشتريات وتوريد جديدة لإضافة كميات مستلمة.</p>
              </div>
              <app-button
                variant="primary"
                size="md"
                routerLink="/purchases/create"
              >
                <div class="flex items-center gap-1.5">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                  <span>توريد بضاعة</span>
                </div>
              </app-button>
            </div>
          </div>
        </div>

        <!-- Inventory Invariants & Architectural Audit Panel -->
        @if ((stock()?.batches?.length || 0) > 0 || (stock()?.serialUnits?.length || 0) > 0 || (stock()?.variantStocks?.length || 0) > 0) {
          <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-5">
            <h2 class="text-sm font-bold text-[#F2BE45] border-b border-[#453157] pb-2">
              التفاصيل التخصصية للرصيد (التشغيلات / المقاسات / السيريالات)
            </h2>

            @if ((stock()?.variantStocks?.length || 0) > 0) {
              <div class="space-y-2">
                <h3 class="text-xs font-bold text-[#F4EFF8]">أرصدة المقاسات والألوان (Fashion Variants)</h3>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  @for (v of stock()?.variantStocks; track v.id) {
                    <div class="p-3 rounded-xl bg-[#30213D]/60 border border-[#453157] flex items-center justify-between">
                      <div>
                        <p class="font-bold text-[#F4EFF8]">{{ v.variantSize }} / {{ v.variantColor }}</p>
                        <p class="text-[10px] font-mono text-[#B9AFC2]">{{ v.variantSku }}</p>
                      </div>
                      <span class="font-mono font-bold text-[#E9FF78]">{{ v.availableQuantity }}</span>
                    </div>
                  }
                </div>
              </div>
            }

            @if ((stock()?.batches?.length || 0) > 0) {
              <div class="space-y-2">
                <h3 class="text-xs font-bold text-[#F4EFF8]">التشغيلات النشطة مرتبة بالأقرب انتهاءً (FEFO)</h3>
                <div class="overflow-x-auto rounded-xl border border-[#453157]">
                  <table class="w-full text-xs text-right">
                    <thead class="bg-[#30213D] text-[#D99B32]">
                      <tr>
                        <th class="p-2.5">رقم التشغيلة</th>
                        <th class="p-2.5">تاريخ الصلاحية</th>
                        <th class="p-2.5">المتبقي</th>
                        <th class="p-2.5">الحالة</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
                      @for (b of stock()?.batches; track b.id) {
                        <tr>
                          <td class="p-2.5 font-mono font-bold">{{ b.batchNumber }}</td>
                          <td class="p-2.5 font-mono">{{ b.expiryDate ? b.expiryDate.substring(0, 10) : '—' }}</td>
                          <td class="p-2.5 font-mono font-bold text-[#F2BE45]">{{ b.remainingQuantity }}</td>
                          <td class="p-2.5">
                            @if (b.isExpired) {
                              <span class="px-2 py-0.5 rounded bg-[#7F1D1D] text-[#FCA5A5] font-bold">منتهي</span>
                            } @else if ((b.daysUntilExpiry ?? 999) <= 90) {
                              <span class="px-2 py-0.5 rounded bg-amber-900/60 text-amber-300 font-bold">متبقي {{ b.daysUntilExpiry }} يوم</span>
                            } @else {
                              <span class="px-2 py-0.5 rounded bg-[#14532D] text-[#86EFAC] font-bold">ساري</span>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            }

            @if ((stock()?.serialUnits?.length || 0) > 0) {
              <div class="space-y-2">
                <h3 class="text-xs font-bold text-[#F4EFF8]">الوحدات المسلسلة (Serial / IMEI)</h3>
                <div class="overflow-x-auto rounded-xl border border-[#453157]">
                  <table class="w-full text-xs text-right">
                    <thead class="bg-[#30213D] text-[#D99B32]">
                      <tr>
                        <th class="p-2.5">السيريال</th>
                        <th class="p-2.5">الحالة</th>
                        <th class="p-2.5">العميل</th>
                        <th class="p-2.5">انتهاء الضمان</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
                      @for (s of stock()?.serialUnits; track s.id) {
                        <tr>
                          <td class="p-2.5 font-mono font-bold">{{ s.serialNumber }}</td>
                          <td class="p-2.5">{{ s.status }}</td>
                          <td class="p-2.5">{{ s.customerName || '—' }}</td>
                          <td class="p-2.5 font-mono">{{ s.warrantyExpiryUtc ? s.warrantyExpiryUtc.substring(0, 10) : '—' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            }
          </div>
        }

        <div class="rounded-2xl bg-[#1C1426] border border-[#453157] p-6 shadow-xl space-y-4">
          <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2 border-b border-[#453157] pb-3">
            <svg class="w-4 h-4 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
            <span>قواعد وضوابط حركة المخزون في نظام MONO</span>
          </h2>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <!-- Rule 1: First Receiving Initialization -->
            <div class="p-4 rounded-xl bg-[#30213D]/30 border border-[#453157]/70 space-y-1.5">
              <div class="flex items-center gap-2 font-bold text-[#4ADE80]">
                <span>1.</span>
                <span>نشأة المخزون الأولي (DEC-11)</span>
              </div>
              <p class="text-[#B9AFC2] leading-relaxed">
                لا ينشأ رصيد المخزون عند إدراج الصنف في الدليل، بل يُهيأ الرصيد الأولي حصراً عند تأكيد أول استلام لفاتورة مشتريات معتمدة.
              </p>
            </div>

            <!-- Rule 2: Increment via Purchases -->
            <div class="p-4 rounded-xl bg-[#30213D]/30 border border-[#453157]/70 space-y-1.5">
              <div class="flex items-center gap-2 font-bold text-[#60A5FA]">
                <span>2.</span>
                <span>الزيادة المعتمدة للأرصدة</span>
              </div>
              <p class="text-[#B9AFC2] leading-relaxed">
                تأكيد استلام فواتير المشتريات اللاحقة يزيد الكمية المتوفرة لحظياً وذرياً مع حفظ أسعار التكلفة الفعلية المجمدة.
              </p>
            </div>

            <!-- Rule 3: POS Deduction & Negative Stock Prevention -->
            <div class="p-4 rounded-xl bg-[#30213D]/30 border border-[#453157]/70 space-y-1.5">
              <div class="flex items-center gap-2 font-bold text-[#F59E0B]">
                <span>3.</span>
                <span>الخصم الذري ومنع المخزون السالب</span>
              </div>
              <p class="text-[#B9AFC2] leading-relaxed">
                إتمام مبيعات الكاشير يخصم الرصيد تلقائياً. يُحظر بيع كمية غير متوفرة ولا يُسمح نهائياً بالمخزون السالب.
              </p>
            </div>

            <!-- Rule 4: Admin Reversible Cancellation -->
            <div class="p-4 rounded-xl bg-[#30213D]/30 border border-[#453157]/70 space-y-1.5">
              <div class="flex items-center gap-2 font-bold text-[#F87171]">
                <span>4.</span>
                <span>الإلغاء العكسي للمشتريات (DEC-06 & DEC-09)</span>
              </div>
              <p class="text-[#B9AFC2] leading-relaxed">
                إلغاء فواتير المشتريات المستلمة يعكس المخزون ذرياً، ويُرفض الإلغاء فوراً إذا تم بيع جزء من البضاعة وكان الرصيد لا يكفي.
              </p>
            </div>
          </div>

          <!-- Prohibition of Manual Adjustments Notice -->
          <div class="p-3.5 rounded-xl bg-[#7F1D1D]/20 border border-[#EF4444]/40 text-xs text-[#FCA5A5] flex items-center gap-2">
            <svg class="w-4 h-4 text-[#EF4444] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
            <span>
              <strong>تنبيه مالي ورقابي:</strong> لا يوفر النظام أي تعديل يدوي عشوائي للكميات لضمان مطابقة حركة البضائع مع الدورة المستندية المالية.
            </span>
          </div>
        </div>
      }
    </div>
  `
})
export class ProductStockDetailsComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);
  private readonly cairoDateService = inject(CairoDateService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  readonly stock = signal<ProductStockDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isUnreceived = signal<boolean>(false);
  productId: number | null = null;

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('productId');
    if (idParam) {
      const id = parseInt(idParam, 10);
      if (!isNaN(id)) {
        this.productId = id;
        this.loadStock();
      }
    }
  }

  loadStock(): void {
    if (!this.productId) return;

    this.isLoading.set(true);
    this.isUnreceived.set(false);

    this.inventoryService.getStockByProductId(this.productId).subscribe({
      next: (data) => {
        this.isLoading.set(false);
        this.stock.set(data);
      },
      error: (err) => {
        this.isLoading.set(false);
        if (err.status === 404) {
          // Decision 11: Unreceived product
          this.isUnreceived.set(true);
          this.stock.set(null);
        } else {
          const msg = err.parsedError?.detail || 'فشل في استعلام الرصيد المخزني';
          this.toastService.showError(msg);
        }
      }
    });
  }

  formatCairoDateTime(dateStr?: string | null): string {
    if (!dateStr) return '—';
    try {
      const date = new Date(dateStr);
      return this.cairoDateService.formatCurrentTime(date);
    } catch {
      return dateStr;
    }
  }
}
