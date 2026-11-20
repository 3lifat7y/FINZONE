import { Injectable, inject, signal, computed } from '@angular/core';
import { QzTrayService } from './qz-tray.service';
import { DiscoveredPrinter, PrinterRole, PrinterValidationResult } from '../models/printing.models';

/**
 * Windows Printer Discovery and Status Service
 * Younes Perfumes & Cosmetics POS System
 *
 * Responsibilities:
 * - Discovers installed Windows printers through QZ Tray API (qz.printers.find()).
 * - Identifies virtual printers (Microsoft Print to PDF, etc.) for testing/dev environments.
 * - Suggests printer roles (Receipt vs Barcode) based on printer names and driver signatures.
 * - Detects empty printer spoolers, missing printers, or renamed printers.
 * - Provides reactive signals for discovered printers to Settings and POS components.
 */
@Injectable({
  providedIn: 'root'
})
export class PrinterDiscoveryService {
  private readonly qzTrayService = inject(QzTrayService);

  readonly printers = signal<DiscoveredPrinter[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly lastRefreshedAt = signal<Date | null>(null);

  readonly allPrinterNames = computed(() => this.printers().map(p => p.name));
  readonly hasPrinters = computed(() => this.printers().length > 0);

  readonly receiptPrinterCandidates = computed(() =>
    this.printers().filter(p => !p.isVirtual && (p.suggestedRole === 'receipt' || p.suggestedRole === 'other'))
  );

  readonly barcodePrinterCandidates = computed(() =>
    this.printers().filter(p => !p.isVirtual && (p.suggestedRole === 'barcode' || p.suggestedRole === 'other'))
  );

  readonly virtualPrinters = computed(() =>
    this.printers().filter(p => p.isVirtual)
  );

  /**
   * Safe execution wrapper with a strict timeout limit.
   */
  private async executeWithTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    timeoutErrorMsg: string
  ): Promise<T> {
    let timer: any;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(timeoutErrorMsg));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Discover all installed Windows printers on the cashier workstation.
   * @param forceRefresh If true, forces a fresh query to QZ Tray even if cached.
   */
  async discoverPrinters(forceRefresh = false): Promise<DiscoveredPrinter[]> {
    if (!forceRefresh && this.printers().length > 0) {
      return this.printers();
    }

    this.isLoading.set(true);
    this.error.set(null);

    try {
      const isConnected = await this.qzTrayService.connect();
      if (!isConnected) {
        throw new Error('تعذر الاتصال ببرنامج QZ Tray لاكتشاف الطابعات');
      }

      const qz = this.qzTrayService.getQz();
      const rawResult = await this.executeWithTimeout(
        qz.printers.find(),
        6000,
        'استغرقت عملية استرجاع قائمة الطابعات من نظام التشغيل وقتاً أطول من المتوقع.'
      );

      let printerNames: string[] = [];
      if (Array.isArray(rawResult)) {
        printerNames = rawResult.filter((name): name is string => typeof name === 'string' && name.trim().length > 0);
      } else if (typeof rawResult === 'string' && rawResult.trim().length > 0) {
        printerNames = [rawResult.trim()];
      }

      if (printerNames.length === 0) {
        this.printers.set([]);
        this.error.set('لا توجد أي طابعات مثبتة على هذا الجهاز');
        return [];
      }

      let defaultPrinterName: string | null = null;
      try {
        defaultPrinterName = await this.executeWithTimeout(
          qz.printers.getDefault(),
          2500,
          'default printer query timeout'
        );
      } catch {
        // Safe fallback if default printer query is not supported or times out
      }

      const discovered: DiscoveredPrinter[] = printerNames.map(name => {
        const isVirtual = this.isVirtualPrinterName(name);
        const suggestedRole = this.classifyPrinterRole(name, isVirtual);
        return {
          name,
          isDefault: defaultPrinterName === name,
          isVirtual,
          suggestedRole
        };
      });

      this.printers.set(discovered);
      this.lastRefreshedAt.set(new Date());
      return discovered;
    } catch (err: any) {
      const errMsg = err?.message || 'فشل في استرجاع قائمة الطابعات من نظام التشغيل';
      this.error.set(errMsg);
      return this.printers();
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Force refresh the discovered printers list from Windows Spooler.
   */
  async refreshPrinters(): Promise<DiscoveredPrinter[]> {
    return this.discoverPrinters(true);
  }

  /**
   * Check whether a specific printer name is currently installed and available.
   */
  isPrinterAvailable(printerName: string | null): boolean {
    if (!printerName || !printerName.trim()) return false;
    const target = printerName.trim().toLowerCase();
    return this.printers().some(p => p.name && p.name.trim().toLowerCase() === target);
  }

  /**
   * Validate a configured printer name for a specific role (receipt or barcode).
   */
  validatePrinter(printerName: string | null, role: PrinterRole): PrinterValidationResult {
    const roleAr = role === 'receipt' ? 'طابعة الفواتير' : 'طابعة الباركود';

    if (!printerName || printerName.trim().length === 0) {
      return {
        valid: false,
        messageAr: `لم يتم تحديد ${roleAr}`
      };
    }

    const target = printerName.trim().toLowerCase();
    const found = this.printers().find(p => p.name && p.name.trim().toLowerCase() === target);
    if (!found) {
      return {
        valid: false,
        messageAr: `الطابعة (${printerName}) غير مثبتة أو تم حذفها/تغيير اسمها في النظام`
      };
    }

    if (found.isVirtual) {
      return {
        valid: true,
        isVirtual: true,
        messageAr: `طابعة افتراضية (${printerName}) - مخصصة للاختبار والتطوير البرمجي فقط`
      };
    }

    return {
      valid: true,
      isVirtual: false
    };
  }

  /**
   * Detect if a printer name corresponds to a Windows Virtual / PDF printer.
   */
  isVirtualPrinterName(name: string): boolean {
    if (!name) return false;
    const lower = name.toLowerCase();
    return (
      lower.includes('pdf') ||
      lower.includes('onenote') ||
      lower.includes('xps') ||
      lower.includes('fax') ||
      lower.includes('document writer') ||
      lower.includes('virtual') ||
      lower.includes('cuteftp') ||
      lower.includes('foxit')
    );
  }

  /**
   * Classify suggested printer role based on printer name semantics.
   */
  classifyPrinterRole(name: string, isVirtual: boolean): 'receipt' | 'barcode' | 'virtual' | 'other' {
    if (isVirtual) {
      return 'virtual';
    }

    const lower = name.toLowerCase();

    // Barcode thermal label signatures
    if (
      lower.includes('barcode') ||
      lower.includes('label') ||
      lower.includes('باركود') ||
      lower.includes('ملصق') ||
      lower.includes('eml') ||
      lower.includes('tsc') ||
      lower.includes('zebra') ||
      lower.includes('godex') ||
      lower.includes('argox') ||
      lower.includes('gprinter') ||
      lower.includes('dymo') ||
      lower.includes('datamax') ||
      lower.includes('intermec') ||
      lower.includes('postek')
    ) {
      return 'barcode';
    }

    // Receipt thermal signatures
    if (
      lower.includes('فاتور') ||
      lower.includes('ايصال') ||
      lower.includes('إيصال') ||
      lower.includes('receipt') ||
      lower.includes('pos') ||
      lower.includes('thermal') ||
      lower.includes('xprinter') ||
      lower.includes('xp-80') ||
      lower.includes('xp-') ||
      lower.includes('80mm') ||
      lower.includes('58mm') ||
      lower.includes('bixolon') ||
      lower.includes('hprt') ||
      lower.includes('snbc') ||
      lower.includes('rongta')
    ) {
      return 'receipt';
    }

    return 'other';
  }
}
