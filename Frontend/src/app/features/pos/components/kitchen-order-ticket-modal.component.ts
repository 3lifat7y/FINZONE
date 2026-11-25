import { Component, inject, input, output, computed, ChangeDetectionStrategy, ViewEncapsulation } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { CartLineItem, RestaurantOrderType } from '../../../core/models/pos.models';
import { PrintManagerService } from '../../../core/services/print-manager.service';

export interface KotTicketData {
  storeName?: string | null;
  orderNumber: string;
  orderType: RestaurantOrderType | string;
  tableNumber?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  deliveryAddress?: string | null;
  orderNotes?: string | null;
  dateTime: string;
  cashierName?: string;
  items: CartLineItem[];
}

/**
 * Kitchen Order Ticket (KOT) Modal Component
 * Dedicated chef preparation ticket for restaurants and cafes.
 * Invariant: Strictly excludes all financial data, prices, and totals.
 * Focuses 100% on preparation details: Store Name, Sizes, Add-ons, Table #, and Kitchen Notes.
 */
@Component({
  selector: 'app-kitchen-order-ticket-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, ModalComponent, ButtonComponent],
  encapsulation: ViewEncapsulation.None,
  template: `
    <app-modal
      [isOpen]="isOpen()"
      title="تذكرة تجهيز المطبخ (Kitchen Order Ticket - KOT)"
      size="md"
      (closed)="onClose()"
    >
      <div class="space-y-4 select-none" dir="rtl">
        <!-- Visual Status Banner -->
        <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-base">👨‍🍳</span>
            <span class="font-bold text-amber-950 dark:text-amber-200">تذكرة تجهيز للمطبخ والشيف (بدون أسعار مالية)</span>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100">
            طباعة 80مم
          </span>
        </div>

        <!-- 80mm Thermal KOT Ticket Preview Container -->
        <div
          id="printable-kot-ticket"
          class="receipt-screen-preview p-4 rounded-xl bg-white text-gray-900 border-2 border-dashed border-gray-400 font-sans text-xs space-y-3"
          dir="rtl"
        >
          <!-- Header -->
          <div class="text-center pb-2.5 border-b-2 border-gray-900 space-y-1">
            @if (resolvedStoreName()) {
              <div class="text-sm font-black text-gray-950">{{ resolvedStoreName() }}</div>
            }
            <h2 class="text-base font-black tracking-wide">*** تذكرة المطبخ KOT ***</h2>
            <div class="text-[11px] font-bold text-gray-700">قسم التحضير والطهي</div>
          </div>

          <!-- Metadata Grid -->
          <div class="grid grid-cols-2 gap-2 text-[11px] pb-2 border-b border-dashed border-gray-400">
            <div>
              <span class="text-gray-500 font-semibold">رقم الطلب:</span>
              <strong class="font-mono text-gray-900 mr-1 text-sm">{{ ticketData()?.orderNumber || '001' }}</strong>
            </div>
            <div class="text-left font-mono text-gray-800 font-bold">
              {{ ticketData()?.dateTime }}
            </div>
            <div>
              <span class="text-gray-500 font-semibold">نوع الطلب:</span>
              <span class="font-bold text-gray-900 mr-1 px-1.5 py-0.5 rounded bg-gray-100 border border-gray-300">
                {{ formatOrderType(ticketData()?.orderType) }}
              </span>
            </div>
            @if (ticketData()?.tableNumber) {
              <div class="text-left">
                <span class="text-gray-500 font-semibold">طاولة:</span>
                <span class="font-black text-sm text-gray-900 px-2 py-0.5 rounded bg-amber-100 border border-amber-300">
                  #{{ ticketData()?.tableNumber }}
                </span>
              </div>
            }
          </div>

          @if (ticketData()?.customerName || ticketData()?.customerPhone || ticketData()?.deliveryAddress) {
            <div class="p-2 rounded bg-gray-50 border border-gray-200 text-[11px] space-y-0.5">
              @if (ticketData()?.customerName || ticketData()?.customerPhone) {
                <div>
                  <span class="text-gray-500 font-semibold">العميل:</span>
                  <span class="font-bold mr-1">{{ ticketData()?.customerName || 'عميل' }}</span>
                  @if (ticketData()?.customerPhone) {
                    <span class="font-mono text-gray-700 mr-1">({{ ticketData()?.customerPhone }})</span>
                  }
                </div>
              }
              @if (ticketData()?.deliveryAddress) {
                <div>
                  <span class="text-gray-500 font-semibold">العنوان:</span>
                  <span class="font-bold mr-1 text-gray-900">{{ ticketData()?.deliveryAddress }}</span>
                </div>
              }
            </div>
          }

          <!-- Items Table for Chef -->
          <table class="w-full text-right text-xs border-collapse">
            <thead>
              <tr class="border-b-2 border-gray-900 font-bold text-gray-800">
                <th class="py-1.5 w-14 text-center text-sm">الكمية</th>
                <th class="py-1.5 text-right">الوجبة / الصنف وملاحظات الطهي</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-300">
              @for (item of ticketData()?.items; track $index) {
                <tr>
                  <td class="py-2 text-center font-black text-base font-mono align-top text-gray-950">
                    {{ item.quantity | number:'1.0-2' }}x
                  </td>
                  <td class="py-2 text-right align-top">
                    <div class="font-black text-sm text-gray-950">{{ item.productName }}</div>
                    @if (formatModifiers(item.attributesJson); as mods) {
                      <div class="mt-1 text-[11px] font-bold text-amber-900 bg-amber-50 px-1.5 py-1 rounded border border-amber-200">
                        {{ mods }}
                      </div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>

          @if (ticketData()?.orderNotes) {
            <div class="pt-2 border-t-2 border-gray-900">
              <div class="text-[10px] font-bold text-gray-600">ملاحظات عامة للشيف:</div>
              <div class="text-xs font-bold text-gray-950 bg-amber-50 border border-amber-300 p-2 rounded mt-0.5">
                {{ ticketData()?.orderNotes }}
              </div>
            </div>
          }

          <!-- Footer -->
          <div class="pt-2 border-t border-dashed border-gray-400 text-center text-[10px] text-gray-600 font-mono">
            طُبعت من كاشير: {{ ticketData()?.cashierName || 'كاشير رئيسي' }}
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-[#D0DCD2] dark:border-[#2D3339]">
          <app-button variant="outline" (btnClick)="onClose()">
            إغلاق
          </app-button>
          <app-button variant="primary" (btnClick)="printTicket()">
            <div class="flex items-center gap-1.5 font-bold">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              <span>طباعة تذكرة المطبخ (KOT)</span>
            </div>
          </app-button>
        </div>
      </div>
    </app-modal>

    @if (ticketData()) {
      <!-- DEDICATED ISOLATED 80mm KITCHEN ORDER TICKET CONTAINER (PRINT ONLY) -->
      <div id="kot-ticket-isolated-container" class="kot-ticket-isolated-print" dir="rtl">
        <div class="kot-header">
          @if (resolvedStoreName()) {
            <div class="kot-store-name">{{ resolvedStoreName() }}</div>
          }
          <h1 class="kot-title">*** تذكرة المطبخ KOT ***</h1>
          <div class="kot-subtitle">قسم التحضير والطهي</div>
        </div>

        <div class="kot-divider-solid"></div>

        <div class="kot-meta-grid">
          <div class="kot-meta-row">
            <span class="kot-meta-label">رقم الطلب:</span>
            <strong class="kot-order-no font-mono">{{ ticketData()?.orderNumber || '001' }}</strong>
          </div>
          <div class="kot-meta-row">
            <span class="kot-meta-label">الوقت:</span>
            <span class="kot-meta-val font-mono">{{ ticketData()?.dateTime }}</span>
          </div>
          <div class="kot-meta-row">
            <span class="kot-meta-label">نوع الطلب:</span>
            <span class="kot-order-badge">{{ formatOrderType(ticketData()?.orderType) }}</span>
          </div>
          @if (ticketData()?.tableNumber) {
            <div class="kot-meta-row">
              <span class="kot-meta-label">الطاولة:</span>
              <span class="kot-table-badge">#{{ ticketData()?.tableNumber }}</span>
            </div>
          }
        </div>

        @if (ticketData()?.customerName || ticketData()?.customerPhone || ticketData()?.deliveryAddress) {
          <div class="kot-customer-box">
            @if (ticketData()?.customerName || ticketData()?.customerPhone) {
              <div>
                <strong>العميل:</strong> {{ ticketData()?.customerName || 'عميل' }}
                @if (ticketData()?.customerPhone) {
                  <span class="font-mono">({{ ticketData()?.customerPhone }})</span>
                }
              </div>
            }
            @if (ticketData()?.deliveryAddress) {
              <div><strong>العنوان:</strong> {{ ticketData()?.deliveryAddress }}</div>
            }
          </div>
        }

        <div class="kot-divider-dashed"></div>

        <table class="kot-items-table">
          <thead>
            <tr>
              <th class="kot-th-qty">الكمية</th>
              <th class="kot-th-name">الوجبة / الصنف وملاحظات الطهي</th>
            </tr>
          </thead>
          <tbody>
            @for (item of ticketData()?.items; track $index) {
              <tr class="kot-item-row">
                <td class="kot-td-qty font-mono">{{ item.quantity | number:'1.0-2' }}x</td>
                <td class="kot-td-name">
                  <div class="kot-item-title">{{ item.productName }}</div>
                  @if (formatModifiers(item.attributesJson); as mods) {
                    <div class="kot-item-mods">{{ mods }}</div>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>

        @if (ticketData()?.orderNotes) {
          <div class="kot-notes-box">
            <div class="kot-notes-label">ملاحظات عامة للشيف:</div>
            <div class="kot-notes-text">{{ ticketData()?.orderNotes }}</div>
          </div>
        }

        <div class="kot-divider-dashed"></div>

        <div class="kot-footer font-mono">
          كاشير: {{ ticketData()?.cashierName || 'كاشير رئيسي' }}
        </div>
      </div>
    }
  `,
  styles: [`
    #kot-ticket-isolated-container {
      display: none;
      box-sizing: border-box;
      width: 76mm;
      max-width: 76mm;
      padding: 2mm 3mm 3mm 3mm;
      font-family: 'IBM Plex Sans Arabic', 'Tajawal', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #000000;
      background: #ffffff;
      line-height: 1.35;
      direction: rtl;
      writing-mode: horizontal-tb;
    }

    #kot-ticket-isolated-container .kot-header {
      text-align: center;
      padding-bottom: 3px;
    }

    #kot-ticket-isolated-container .kot-store-name {
      font-size: 13px;
      font-weight: 900;
      margin-bottom: 2px;
    }

    #kot-ticket-isolated-container .kot-title {
      margin: 0;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.3px;
    }

    #kot-ticket-isolated-container .kot-subtitle {
      font-size: 10.5px;
      font-weight: 700;
      margin-top: 1px;
    }

    #kot-ticket-isolated-container .kot-divider-solid {
      border-top: 2px solid #000000;
      margin: 4px 0;
    }

    #kot-ticket-isolated-container .kot-divider-dashed {
      border-top: 1px dashed #000000;
      margin: 4px 0;
    }

    #kot-ticket-isolated-container .kot-meta-grid {
      font-size: 11px;
      line-height: 1.45;
    }

    #kot-ticket-isolated-container .kot-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5px;
    }

    #kot-ticket-isolated-container .kot-order-no {
      font-size: 13px;
      font-weight: 900;
    }

    #kot-ticket-isolated-container .kot-order-badge,
    #kot-ticket-isolated-container .kot-table-badge {
      border: 1.5px solid #000000;
      padding: 0 5px;
      font-weight: 900;
      font-size: 11px;
    }

    #kot-ticket-isolated-container .kot-table-badge {
      font-size: 13px;
    }

    #kot-ticket-isolated-container .kot-customer-box {
      border: 1px dashed #000000;
      padding: 3px 5px;
      margin-top: 3px;
      font-size: 10.5px;
      line-height: 1.35;
    }

    #kot-ticket-isolated-container .kot-items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 2px 0;
    }

    #kot-ticket-isolated-container .kot-items-table thead tr {
      border-bottom: 2px solid #000000;
      font-size: 11px;
    }

    #kot-ticket-isolated-container .kot-th-qty {
      width: 14mm;
      text-align: center;
      padding: 3px 0;
      font-weight: 900;
    }

    #kot-ticket-isolated-container .kot-th-name {
      text-align: right;
      padding: 3px 0;
      font-weight: 900;
    }

    #kot-ticket-isolated-container .kot-item-row {
      border-bottom: 1px dashed #666666;
    }

    #kot-ticket-isolated-container .kot-td-qty {
      text-align: center;
      font-size: 15px;
      font-weight: 900;
      padding: 4px 0;
      vertical-align: top;
    }

    #kot-ticket-isolated-container .kot-td-name {
      text-align: right;
      padding: 4px 0;
      vertical-align: top;
    }

    #kot-ticket-isolated-container .kot-item-title {
      font-size: 13px;
      font-weight: 900;
      line-height: 1.25;
    }

    #kot-ticket-isolated-container .kot-item-mods {
      margin-top: 2px;
      padding: 2px 4px;
      border-right: 2px solid #000000;
      font-size: 10.5px;
      font-weight: 700;
    }

    #kot-ticket-isolated-container .kot-notes-box {
      border: 1.5px solid #000000;
      padding: 4px 5px;
      margin-top: 4px;
    }

    #kot-ticket-isolated-container .kot-notes-label {
      font-size: 9.5px;
      font-weight: 800;
    }

    #kot-ticket-isolated-container .kot-notes-text {
      font-size: 11.5px;
      font-weight: 900;
      margin-top: 1px;
    }

    #kot-ticket-isolated-container .kot-footer {
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      padding-top: 2px;
    }
  `]
})
export class KitchenOrderTicketModalComponent {
  private readonly printManager = inject(PrintManagerService, { optional: true });

  private static readonly HIDDEN_MODIFIER_KEYS = new Set([
    'productKind',
    'allowOpenPrice',
    'isService',
    'hasModifiers',
    'requiresSerial',
    'requiresExpiry',
    'isScaleItem',
    'returnEligibleDays',
    'warrantyTerms',
    'unitType',
    'productVariantId'
  ]);

  readonly isOpen = input<boolean>(false);
  readonly ticketData = input<KotTicketData | null>(null);
  readonly storeName = input<string | null>(null);
  readonly closed = output<void>();

  readonly resolvedStoreName = computed(() => {
    const ticketStore = this.ticketData()?.storeName?.trim();
    if (ticketStore && ticketStore !== 'MONO') {
      return ticketStore;
    }
    const inputStore = this.storeName()?.trim();
    if (inputStore && inputStore !== 'MONO') {
      return inputStore;
    }
    return ticketStore || inputStore || '';
  });

  onClose(): void {
    this.closed.emit();
  }

  printTicket(): void {
    const data = this.ticketData();
    if (!data) return;

    const jobTitle = `KOT-${data.orderNumber || '001'}`;
    if (this.printManager) {
      this.printManager.printKotTicket('kot-ticket-isolated-container', undefined, jobTitle);
      return;
    }

    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  formatOrderType(type?: string | null): string {
    if (!type) return 'سفري (تيك أواي)';
    const map: Record<string, string> = {
      DineIn: 'صالة (داخلي)',
      Takeaway: 'سفري (تيك أواي)',
      Delivery: 'توصيل (دليفري)'
    };
    return map[type] || type;
  }

  formatModifiers(json?: string | null): string {
    if (!json || !json.trim()) return '';
    try {
      const parsed = JSON.parse(json);
      if (typeof parsed !== 'object' || parsed === null) {
        return String(parsed);
      }

      const parts: string[] = [];
      if (parsed.size) parts.push(`الحجم: ${parsed.size}`);
      if (parsed.addOns && Array.isArray(parsed.addOns) && parsed.addOns.length) {
        parts.push(`إضافات: ${parsed.addOns.join(', ')}`);
      }
      if (parsed.kitchenNotes) parts.push(`ملاحظات: ${parsed.kitchenNotes}`);
      if (parsed.prepNote) parts.push(`ملاحظة: ${parsed.prepNote}`);
      if (parsed.flavor) parts.push(`النكهة: ${parsed.flavor}`);
      if (parsed.spiceLevel) parts.push(`مستوى الحرارة: ${parsed.spiceLevel}`);

      if (parts.length > 0) {
        return parts.join(' | ');
      }

      const visibleEntries = Object.entries(parsed).filter(([k, v]) => {
        if (KitchenOrderTicketModalComponent.HIDDEN_MODIFIER_KEYS.has(k)) return false;
        if (v === null || v === undefined || v === '' || v === false) return false;
        if (Array.isArray(v) && v.length === 0) return false;
        return true;
      });
      return visibleEntries
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
        .join(' | ');
    } catch {
      return json;
    }
  }
}
