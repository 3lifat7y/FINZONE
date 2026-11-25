import { Injectable, inject } from '@angular/core';
import { SimpleSalesReceiptDto } from '../models/pos.models';
import { DailySalesSummaryDto, TodaySalesInvoiceSummaryDto } from '../models/dashboard.models';
import { TenantStateService } from './tenant-state.service';

export interface BarcodeLabelPrintPayload {
  productName: string;
  barcodeNumber: string;
  sellingPrice: number;
}

/**
 * Hardware Peripheral Printer Controller Service
 * FINZONE POS System
 * Reference: Implementation-Plans/Frontend/03-FRONTEND-ARCHITECTURE-AND-STRUCTURE.md (Section 5.2)
 *
 * Enforces:
 * - DEC-07: 80mm continuous thermal paper receipt with strictly 9 approved fields.
 * - DEC-01: 38x25mm adhesive label roll with strictly Selling Price (purchase price & supplier forbidden).
 */
@Injectable({
  providedIn: 'root'
})
export class ThermalPrinterService {
  private readonly tenantState = inject(TenantStateService, { optional: true });

  private get currencyLabel(): string {
    return this.tenantState?.currencyLabel() || 'ج.م';
  }
  /**
   * Print 80mm Continuous Thermal Receipt (Decision 07)
   * Strictly renders the 9 approved items.
   * Cashier name, customer name, payment methods, and tax lines are 100% excluded.
   */
  printThermalReceipt(receipt: SimpleSalesReceiptDto): boolean {
    if (!receipt) {
      return false;
    }

    const receiptHtml = this.generateReceiptHtml(receipt);
    return this.executePrintJob(receiptHtml, `Receipt-${receipt.invoiceNumber}`);
  }

  /**
   * Print 38x25mm Adhesive Barcode Label (Decision 01)
   * Strictly displays Store Name, Product Name, Code 128 Barcode, and Selling Price.
   * Purchase price and supplier name are 100% forbidden.
   */
  printBarcodeLabel(label: BarcodeLabelPrintPayload): boolean {
    if (!label) {
      return false;
    }

    const labelHtml = this.generateLabelHtml(label);
    return this.executePrintJob(labelHtml, `Label-${label.barcodeNumber}`);
  }

  /**
   * Print 80mm Daily Sales Operations Report (Workflow A)
   * Daily sales report bounded strictly by Cairo local calendar day (DEC-12).
   */
  printDailySalesReport(summary: DailySalesSummaryDto | null, invoices: TodaySalesInvoiceSummaryDto[] = []): boolean {
    const reportHtml = this.generateDailyReportHtml(summary, invoices);
    return this.executePrintJob(reportHtml, `DailyReport-${summary?.dateLocal || 'today'}`);
  }

  /**
   * Generate 80mm thermal receipt HTML conforming strictly to DEC-07.
   */
  generateReceiptHtml(receipt: SimpleSalesReceiptDto): string {
    const itemsHtml = receipt.items
      .map(
        (item) => `
        <tr>
          <td style="text-align: right; padding: 2px 0;">${item.productName}</td>
          <td style="text-align: center; padding: 2px 0;">${item.quantity}</td>
          <td style="text-align: left; padding: 2px 0;">${item.unitSellingPrice.toFixed(2)}</td>
          <td style="text-align: left; padding: 2px 0;">${(item.quantity * item.unitSellingPrice).toFixed(2)}</td>
        </tr>`
      )
      .join('');

    return `
      <div class="thermal-receipt" style="width: 72mm; margin: 0 auto; padding: 2mm; font-family: monospace; font-size: 11px; line-height: 1.3; color: black; direction: rtl;">
        <!-- 1. Store Name -->
        <div style="text-align: center; font-weight: bold; font-size: 14px; border-bottom: 1px dashed black; padding-bottom: 4px; margin-bottom: 6px;">
          ${receipt.storeName || 'MONO'}
        </div>

        <!-- 2. Invoice Number & 3. Cairo Date/Time -->
        <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 4px;">
          <span>رقم الفاتورة:</span>
          <strong>${receipt.invoiceNumber}</strong>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 10px; border-bottom: 1px dashed black; padding-bottom: 4px; margin-bottom: 6px;">
          <span>التاريخ والوقت:</span>
          <span>${receipt.dateTimeLocal}</span>
        </div>

        <!-- Items Table -->
        <table style="width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 6px;">
          <thead>
            <tr style="border-bottom: 1px solid black;">
              <th style="text-align: right; padding-bottom: 2px;">الصنف</th>
              <th style="text-align: center; padding-bottom: 2px;">الكمية</th>
              <th style="text-align: left; padding-bottom: 2px;">السعر</th>
              <th style="text-align: left; padding-bottom: 2px;">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>

        <!-- Totals & Balances -->
        <div style="border-top: 1px dashed black; padding-top: 4px; space-y: 2px;">
          <!-- 4. Total Amount -->
          <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 12px; margin-bottom: 2px;">
            <span>الإجمالي الكلي:</span>
            <span>${receipt.totalAmount.toFixed(2)} ${this.currencyLabel}</span>
          </div>
          <!-- 5. Paid Amount -->
          <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px;">
            <span>المدفوع:</span>
            <span>${receipt.paidAmount.toFixed(2)} ${this.currencyLabel}</span>
          </div>
          <!-- 6. Remaining Amount -->
          <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: bold;">
            <span>المتبقي الآجل:</span>
            <span>${receipt.remainingAmount.toFixed(2)} ${this.currencyLabel}</span>
          </div>
        </div>

        <!-- 7. Approved Arabic Footer Note -->
        <div style="text-align: center; font-size: 10px; font-weight: bold; margin-top: 8px; padding-top: 4px; border-top: 1px dashed black;">
          شكراً لزيارتكم
        </div>
      </div>
    `;
  }

  /**
   * Generate 38x25mm adhesive label HTML conforming strictly to DEC-01 and MZ-Z5808 Redesigned Barcode Specification.
   * Product name, brand name, store name, and decorative borders are 100% removed.
   * Strictly contains ONLY: 1) Barcode, 2) Barcode number, 3) Selling price.
   * Supports both 'double' (two 38x12.5mm sections stacked vertically) and 'single' (one full 38x25mm label).
   */
  generateLabelHtml(label: BarcodeLabelPrintPayload, layout: 'double' | 'single' = 'double'): string {
    if (layout === 'single') {
      return `
        <div class="adhesive-label" style="width: 38mm; height: 25mm; max-height: 25mm; box-sizing: border-box; padding: 1mm 1.5mm; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; text-align: center; direction: rtl; display: flex; flex-direction: column; justify-content: center; align-items: center; overflow: hidden; color: black; background: white;">
          <div style="font-family: monospace; font-size: 14pt; font-weight: 800; letter-spacing: 2px; color: #000000; line-height: 1; margin-bottom: 1mm;">
            *${label.barcodeNumber}*
          </div>
          <div style="font-family: monospace; font-size: 8.5pt; font-weight: 800; letter-spacing: 1.2px; color: #000000; line-height: 1; margin-bottom: 0.8mm;">
            ${label.barcodeNumber}
          </div>
          <div style="display: flex; align-items: center; justify-content: center; gap: 3px; font-size: 7.5pt; font-weight: 700; color: #000000; line-height: 1;">
            <span>السعر:</span>
            <span style="font-size: 8.5pt; font-weight: 900;">${label.sellingPrice.toFixed(2)} ${this.currencyLabel}</span>
          </div>
        </div>
      `;
    }

    const renderHalf = () => `
      <div style="width: 38mm; height: 12.2mm; max-height: 12.2mm; box-sizing: border-box; padding: 0.4mm 1.5mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; overflow: hidden;">
        <div style="font-family: monospace; font-size: 9pt; font-weight: 800; letter-spacing: 1.5px; color: #000000; line-height: 1; margin-bottom: 0.5mm;">
          *${label.barcodeNumber}*
        </div>
        <div style="font-family: monospace; font-size: 6pt; font-weight: 800; letter-spacing: 0.8px; color: #000000; line-height: 1; margin-bottom: 0.3mm;">
          ${label.barcodeNumber}
        </div>
        <div style="display: flex; align-items: center; justify-content: center; gap: 2px; font-size: 5.2pt; font-weight: 700; color: #000000; line-height: 1;">
          <span>السعر:</span>
          <span style="font-size: 6pt; font-weight: 900;">${label.sellingPrice.toFixed(2)} ${this.currencyLabel}</span>
        </div>
      </div>
    `;

    return `
      <div class="adhesive-label" style="width: 38mm; height: 25mm; max-height: 25mm; box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; text-align: center; direction: rtl; display: flex; flex-direction: column; justify-content: space-between; align-items: center; overflow: hidden; color: black; background: white;">
        ${renderHalf()}
        <div style="width: 90%; height: 0; border-bottom: 0.3pt dashed #777777; margin: 0 auto;"></div>
        ${renderHalf()}
      </div>
    `;
  }

  /**
   * Generate 80mm Daily Sales Report HTML.
   */
  generateDailyReportHtml(summary: DailySalesSummaryDto | null, invoices: TodaySalesInvoiceSummaryDto[] = [], storeName?: string): string {
    const invRows = invoices
      .map(
        (inv) => `
        <tr>
          <td style="text-align: right; padding: 2px 0; font-weight: bold;">${inv.invoiceNumber}</td>
          <td style="text-align: center; padding: 2px 0;">${inv.dateTimeLocal ? inv.dateTimeLocal.slice(-8) : ''}</td>
          <td style="text-align: left; padding: 2px 0; font-weight: bold;">${inv.totalAmount.toFixed(2)}</td>
          <td style="text-align: left; padding: 2px 0;">${inv.paidAmount.toFixed(2)}</td>
        </tr>`
      )
      .join('');

    return `
      <div class="daily-report" style="width: 76mm; margin: 0 auto; padding: 2mm; font-family: monospace, sans-serif; font-size: 11px; line-height: 1.3; color: black; direction: rtl;">
        <div style="text-align: center; font-weight: bold; font-size: 14px; border-bottom: 1.5px solid black; padding-bottom: 4px; margin-bottom: 6px;">
          ${storeName || 'MONO'}
          <div style="font-size: 12px; margin-top: 2px;">تقرير العمليات والمبيعات اليومية</div>
          <div style="font-size: 10px; font-weight: normal; margin-top: 2px;">تاريخ التقرير: ${summary?.dateLocal || 'اليوم'} • توقيت القاهرة</div>
        </div>

        <div style="border-bottom: 1px dashed black; padding-bottom: 4px; margin-bottom: 6px;">
          <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 12px; margin-bottom: 2px;">
            <span>إجمالي المبيعات:</span>
            <span>${(summary?.totalSalesAmount || 0).toFixed(2)} ${this.currencyLabel}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px;">
            <span>عدد الفواتير المكتملة:</span>
            <span>${summary?.totalInvoicesCount || 0} فاتورة</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px;">
            <span>السداد النقدي (كاش):</span>
            <span>${(summary?.cashPaymentsTotal || 0).toFixed(2)} ${this.currencyLabel}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px;">
            <span>السداد الإلكتروني:</span>
            <span>${(summary?.electronicWalletPaymentsTotal || 0).toFixed(2)} ${this.currencyLabel}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: bold; margin-bottom: 2px;">
            <span>إجمالي المحصل:</span>
            <span>${(summary?.totalPaidAmount || 0).toFixed(2)} ${this.currencyLabel}</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: bold;">
            <span>المتبقي الآجل:</span>
            <span>${(summary?.totalRemainingAmount || 0).toFixed(2)} ${this.currencyLabel}</span>
          </div>
        </div>

        <div style="font-size: 11px; font-weight: bold; margin-bottom: 4px;">
          بيان الفواتير المكتملة (${invoices.length})
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 8px;">
          <thead>
            <tr style="border-bottom: 1px solid black;">
              <th style="text-align: right; padding-bottom: 2px;">الفاتورة</th>
              <th style="text-align: center; padding-bottom: 2px;">الوقت</th>
              <th style="text-align: left; padding-bottom: 2px;">الإجمالي</th>
              <th style="text-align: left; padding-bottom: 2px;">المدفوع</th>
            </tr>
          </thead>
          <tbody>
            ${invRows || '<tr><td colspan="4" style="text-align: center; padding: 4px;">لا توجد فواتير</td></tr>'}
          </tbody>
        </table>

        <div style="text-align: center; font-size: 9px; padding-top: 6px; border-top: 1px dashed black;">
          نظام MONO لإدارة نقاط البيع • تقرير إداري معتمد
        </div>
      </div>
    `;
  }

  /**
   * Execute print job via isolated hidden iframe or window print.
   */
  executePrintJob(contentHtml: string, jobTitle: string): boolean {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return false;
    }

    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';

      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        document.body.removeChild(iframe);
        return false;
      }

      doc.open();
      doc.write(`
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
          <head>
            <meta charset="utf-8" />
            <title>${jobTitle}</title>
            <style>
              body {
                margin: 0;
                padding: 0;
                background: white;
                color: black;
              }
            </style>
          </head>
          <body>
            ${contentHtml}
            <script>
              window.onload = function() {
                var content = document.querySelector('.thermal-receipt, .adhesive-label, .daily-report');
                if (content) {
                  var isLabel = content.classList.contains('adhesive-label');
                  var h = Math.ceil(content.offsetHeight * 25.4 / 96) + 2;
                  var style = document.createElement('style');
                  style.innerHTML = isLabel 
                    ? '@page { size: 38mm 25mm; margin: 0; }'
                    : '@page { size: 72mm ' + Math.max(h, 25) + 'mm; margin: 0; }';
                  document.head.appendChild(style);
                }
                window.focus();
                window.print();
              };
            </script>
          </body>
        </html>
      `);
      doc.close();

      // Clean up iframe after printing using afterprint listener with safe fallback
      const cleanupIframe = () => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      };

      try {
        iframe.contentWindow?.addEventListener('afterprint', cleanupIframe, { once: true });
      } catch {
        // Fallback for restricted iframe access
      }

      // Safe fallback timer (120s) ensuring iframe is never removed prematurely while user interacts with print dialog
      setTimeout(cleanupIframe, 120000);

      return true;
    } catch (err) {
      console.error('Thermal print error:', err);
      return false;
    }
  }
}
