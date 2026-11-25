import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IndustrySpecializationService, PromotionRuleDto } from '../../core/services/industry-specialization.service';
import { ProductsService } from '../../core/services/products.service';
import { ProductDto } from '../../core/models/product.models';
import { ToastService } from '../../core/services/toast.service';

import { StoreCurrencyPipe } from '../../shared/pipes/store-currency.pipe';
@Component({
  selector: 'app-promotions-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, FormsModule, StoreCurrencyPipe],
  template: `
    <div class="space-y-6 select-none" dir="rtl">
      <div class="flex flex-wrap items-center justify-between gap-4 p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-lg">
        <div>
          <h1 class="text-xl font-bold text-[#F4EFF8]">🎉 إدارة العروض والباقات الترويجية (Multi-Buy)</h1>
          <p class="text-xs text-[#B9AFC2] mt-1">تعريف عروض الكميات (اشترِ X بسعر مخفض أو خصم نسبة)</p>
        </div>
        <button type="button" (click)="showForm = !showForm" class="min-h-[38px] inline-flex items-center px-4 py-2 rounded-xl bg-[#E9FF78] text-[#111315] text-xs font-bold cursor-pointer">
          + عرض جديد
        </button>
      </div>

      @if (showForm) {
        <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#F2BE45]/50 space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label class="block text-[11px] font-bold text-[#B9AFC2]">اسم العرض *</label>
              <input type="text" [(ngModel)]="form.name" placeholder="مثال: عرض 3 قطع لبن" class="w-full px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
            </div>
            <div class="space-y-1">
              <label class="block text-[11px] font-bold text-[#B9AFC2]">الصنف المشمول بالعرض *</label>
              <select [(ngModel)]="form.productId" class="w-full px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]">
                <option [ngValue]="null">اختر الصنف...</option>
                @for (p of products(); track p.id) {
                  <option [ngValue]="p.id">{{ p.name }}</option>
                }
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-[11px] font-bold text-[#B9AFC2]">نوع العرض</label>
              <select [(ngModel)]="form.ruleType" class="w-full px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]">
                <option value="MultiBuy">باقة بسعر ثابت (MultiBuy)</option>
                <option value="QuantityDiscount">خصم نسبة عند الكمية</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="block text-[11px] font-bold text-[#B9AFC2]">الكمية المطلوبة لتفعيل العرض *</label>
              <input type="number" min="2" [(ngModel)]="form.requiredQuantity" placeholder="مثال: 3" class="w-full px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
            </div>
            @if (form.ruleType === 'MultiBuy') {
              <div class="space-y-1">
                <label class="block text-[11px] font-bold text-[#B9AFC2]">سعر الباقة الإجمالي ({{ '' | storeCurrency }}) *</label>
                <input type="number" min="0" [(ngModel)]="form.promoPrice" placeholder="مثال: 120" class="w-full px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
              </div>
            } @else {
              <div class="space-y-1">
                <label class="block text-[11px] font-bold text-[#B9AFC2]">نسبة الخصم (%) *</label>
                <input type="number" min="0" max="100" [(ngModel)]="form.discountPercentage" placeholder="مثال: 10" class="w-full px-3 py-2 rounded-lg bg-[#30213D] border border-[#453157] text-[#F4EFF8]" />
              </div>
            }
          </div>
          <div class="flex justify-end">
            <button type="button" (click)="create()" class="px-5 py-2 rounded-xl bg-[#16A34A] text-white font-bold cursor-pointer">حفظ العرض</button>
          </div>
        </div>
      }

      <!-- Desktop Table View (>= 1024px) -->
      <div class="hidden lg:block overflow-x-auto rounded-2xl border border-[#453157] bg-[#1C1426]">
        <table class="w-full text-xs text-right">
          <thead class="bg-[#30213D] text-[#D99B32]">
            <tr>
              <th class="p-3">العرض</th>
              <th class="p-3">الصنف</th>
              <th class="p-3">الشرط</th>
              <th class="p-3">القيمة</th>
              <th class="p-3">الحالة</th>
              <th class="p-3">إجراء</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[#453157] text-[#E5DEEC]">
            @for (r of rules(); track r.id) {
              <tr>
                <td class="p-3 font-bold text-[#F4EFF8]">{{ r.name }}</td>
                <td class="p-3">{{ r.productName || r.categoryName || 'عام' }}</td>
                <td class="p-3 font-mono">≥ {{ r.requiredQuantity }}</td>
                <td class="p-3 font-mono text-[#F2BE45]">
                  @if (r.ruleType === 'MultiBuy') {
                    {{ r.promoPrice | number:'1.2-2' }} {{ '' | storeCurrency }}
                  } @else {
                    {{ r.discountPercentage }}%
                  }
                </td>
                <td class="p-3">
                  <button type="button" (click)="toggle(r)" class="min-h-[36px] inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer"
                    [ngClass]="r.isActive ? 'bg-emerald-600 text-white' : 'bg-[#30213D] text-[#B9AFC2]'">
                    {{ r.isActive ? 'مفعل' : 'متوقف' }}
                  </button>
                </td>
                <td class="p-3">
                  <button type="button" (click)="remove(r.id)" class="min-h-[36px] inline-flex items-center px-2.5 py-1 rounded-lg text-red-400 hover:bg-red-950/40 cursor-pointer">حذف</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- Mobile & Tablet Cards View (< 1024px) -->
      <div class="block lg:hidden space-y-3">
        @for (r of rules(); track r.id) {
          <div class="p-4 rounded-2xl border border-[#453157] bg-[#1C1426] space-y-3 text-xs shadow-sm">
            <div class="flex items-start justify-between gap-2 border-b border-[#453157]/60 pb-2.5">
              <div>
                <h3 class="font-bold text-sm text-[#F4EFF8]">{{ r.name }}</h3>
                <p class="text-[11px] text-[#B9AFC2] mt-0.5">{{ r.productName || r.categoryName || 'عام' }}</p>
              </div>
              <span class="font-mono font-bold text-sm text-[#F2BE45] whitespace-nowrap">
                @if (r.ruleType === 'MultiBuy') {
                  {{ r.promoPrice | number:'1.2-2' }} {{ '' | storeCurrency }}
                } @else {
                  {{ r.discountPercentage }}%
                }
              </span>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] text-[#B9AFC2] font-mono">الشرط: ≥ {{ r.requiredQuantity }}</span>
              <div class="flex items-center gap-2">
                <button type="button" (click)="toggle(r)" class="min-h-[38px] inline-flex items-center px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                  [ngClass]="r.isActive ? 'bg-emerald-600 text-white' : 'bg-[#30213D] text-[#B9AFC2]'">
                  {{ r.isActive ? 'مفعل' : 'متوقف' }}
                </button>
                <button type="button" (click)="remove(r.id)" class="min-h-[38px] inline-flex items-center px-3.5 py-1.5 rounded-xl bg-red-950/50 border border-red-800/60 text-red-300 text-xs font-bold cursor-pointer">
                  حذف
                </button>
              </div>
            </div>
          </div>
        }
      </div>
    </div>
  `
})
export class PromotionsPageComponent implements OnInit {
  private readonly specService = inject(IndustrySpecializationService);
  private readonly productsService = inject(ProductsService);
  private readonly toast = inject(ToastService);

  readonly rules = signal<PromotionRuleDto[]>([]);
  readonly products = signal<ProductDto[]>([]);
  showForm = false;
  form: any = { name: '', productId: null, categoryId: null, ruleType: 'MultiBuy', requiredQuantity: 3, promoPrice: 0, discountPercentage: 0 };

  ngOnInit(): void {
    this.loadRules();
    this.productsService.getProducts().subscribe({ next: (p) => this.products.set(p || []) });
  }

  loadRules(): void {
    this.specService.getPromotions().subscribe({ next: (d) => this.rules.set(d || []) });
  }

  create(): void {
    this.specService.createPromotion(this.form).subscribe({
      next: () => {
        this.toast.showSuccess('تم إنشاء العرض الترويجي بنجاح');
        this.showForm = false;
        this.form = { name: '', productId: null, categoryId: null, ruleType: 'MultiBuy', requiredQuantity: 3, promoPrice: 0, discountPercentage: 0 };
        this.loadRules();
      },
      error: (err) => this.toast.showError(err?.error?.detail || 'تعذر حفظ العرض')
    });
  }

  toggle(r: PromotionRuleDto): void {
    this.specService.togglePromotion(r.id, !r.isActive).subscribe({ next: () => this.loadRules() });
  }

  remove(id: number): void {
    this.specService.deletePromotion(id).subscribe({ next: () => this.loadRules() });
  }
}
