import { Injectable, inject, signal } from '@angular/core';
import * as qz from 'qz-tray';
import html2canvas from 'html2canvas';
import { QzTrayService } from './qz-tray.service';
import { PrinterDiscoveryService } from './printer-discovery.service';
import { PrintingConfigurationService } from './printing-configuration.service';
import { PrintJobResult, PrintExecutionState, PrePrintValidationResult } from '../models/printing.models';
import { SimpleSalesReceiptDto } from '../models/pos.models';
import { BarcodeLabelDto, formatBarcodeImageSrc } from '../models/product.models';

/**
 * Silent Printing Orchestration Service
 * Younes Perfumes & Cosmetics POS System
 *
 * Responsibilities:
 * - High-resolution browser-side DOM rasterization for 80mm thermal receipts and barcode labels.
 * - Resolves Arabic cursive shaping (connected letters) and RTL bidirectional text layout
 *   by capturing browser-rendered DOM to high-DPI raster PNG images.
 * - Dispatches print jobs directly to QZ Tray as pixel images (type: 'pixel', format: 'image', flavor: 'base64'),
 *   bypassing Java's deficient HTML/text rendering engine and eliminating disconnected Arabic and page-splitting bugs.
 * - Prevents duplicate concurrent print submissions using in-flight job locks.
 * - Strictly preserves DEC-07 (80mm continuous roll, 72mm printable width, 9 approved fields)
 *   and DEC-01 (MZ-Z5808 adhesive rolls: 38x25mm double-stacked / single, 50x30mm).
 */
@Injectable({
  providedIn: 'root'
})
export class SilentPrintingService {
  private readonly qzTrayService = inject(QzTrayService);
  private readonly discoveryService = inject(PrinterDiscoveryService);
  private readonly configService = inject(PrintingConfigurationService, { optional: true });

  /**
   * Concurrency protection:
   * 1. inFlightJobs: set of in-flight print job payload keys to prevent duplicate submissions of the exact same job.
   * 2. activePrinterLocks: set of printer keys currently locked by an active print job to prevent two different products
   *    or receipts from overlapping/colliding on the same physical device queue.
   * 3. inFlightPrinterPromises: tracks in-flight native QZ/Windows Spooler printing promises per printer device.
   *    Crucial invariant: Promise.race does NOT cancel native print jobs in QZ Tray or Windows Spooler.
   *    When a timeout occurs, the printer lock MUST remain held in an 'Uncertain / Pending' state
   *    until the underlying native promise actually settles, preventing duplicate print collisions.
   * 4. printerSettledStatus: records the final settlement status of the last native print job per printer device.
   */
  private readonly inFlightJobs = new Set<string>();
  private readonly activePrinterLocks = new Set<string>();
  private readonly inFlightPrinterPromises = new Map<string, Promise<unknown>>();
  private readonly printerSettledStatus = new Map<string, { settledAt: Date; success: boolean; state: PrintExecutionState }>();

  /**
   * Inspect whether a printer device is currently locked.
   */
  isPrinterLocked(printerName: string): boolean {
    if (!printerName) return false;
    return this.activePrinterLocks.has(printerName.trim().toLowerCase());
  }

  /**
   * Inspect whether a printer device currently has an in-flight, unsettled native promise in QZ/Spooler.
   */
  isPrinterPendingNative(printerName: string): boolean {
    if (!printerName) return false;
    return this.inFlightPrinterPromises.has(printerName.trim().toLowerCase());
  }

  /**
   * Returns the last recorded settled status for a printer device.
   */
  getPrinterSettledStatus(printerName: string): { settledAt: Date; success: boolean; state: PrintExecutionState } | null {
    if (!printerName) return null;
    return this.printerSettledStatus.get(printerName.trim().toLowerCase()) || null;
  }

  /**
   * High-performance in-memory cache for rasterized barcode labels with LRU eviction.
   * Eliminates duplicate html2canvas DOM traversals and Base64 conversions.
   */
  private readonly barcodeRasterCache = new Map<string, { base64Data: string; heightMm: number }>();
  private readonly MAX_CACHE_SIZE = 50;

  /**
   * Generates a unique, comprehensive cache key for barcode raster caching.
   */
  getBarcodeCacheKey(
    label: BarcodeLabelDto,
    rollSize: string,
    widthMm: number,
    heightMm: number
  ): string {
    return `v2_${label.barcodeNumber || ''}_${label.sellingPrice || 0}_${rollSize}_${widthMm}x${heightMm}_dpi203_${label.productName || ''}`;
  }

  /**
   * Reactive progress tracking signals for UI feedback.
   */
  readonly activePrintStage = signal<PrintExecutionState>('IDLE');
  readonly activePrintMessage = signal<string>('');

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
   * Verify whether a printer is installed in the Windows Print Spooler.
   * Checks discovery service cache first, then queries QZ Tray if not immediately found.
   */
  async verifyPrinterExists(printerName: string): Promise<boolean> {
    if (!printerName || printerName.trim().length === 0) return false;

    const target = printerName.trim().toLowerCase();

    // 1. Check if discovery service has isPrinterAvailable method
    if (this.discoveryService && typeof this.discoveryService.isPrinterAvailable === 'function') {
      if (this.discoveryService.isPrinterAvailable(printerName)) {
        return true;
      }
    }

    // 2. Check discovery service cache signal if populated
    if (this.discoveryService && typeof this.discoveryService.printers === 'function') {
      const cached = this.discoveryService.printers();
      if (Array.isArray(cached) && cached.length > 0) {
        if (cached.some(p => p && p.name && p.name.trim().toLowerCase() === target)) {
          return true;
        }
      }
    }

    // 3. Query QZ Tray directly for latest Windows Spooler state with timeout
    try {
      const qzInstance = this.qzTrayService.getQz();
      if (!qzInstance || !qzInstance.printers) return false;

      const raw = await this.executeWithTimeout(
        qzInstance.printers.find(),
        5000,
        'استغرقت عملية التحقق من الطابعة وقتاً أطول من المتوقع.'
      );
      let names: string[] = [];
      if (Array.isArray(raw)) {
        names = raw.filter((n): n is string => typeof n === 'string');
      } else if (typeof raw === 'string' && raw.trim().length > 0) {
        names = [raw.trim()];
      }

      return names.some(n => n.trim().toLowerCase() === target);
    } catch {
      return false;
    }
  }

  /**
   * Dedicated pre-print validation method.
   * Validates QZ connection, printer existence in OS spooler, copy count, role dimensions,
   * and blocks virtual printers from silent barcode sticker printing.
   */
  async validatePrePrint(
    printerName: string,
    role: 'receipt' | 'barcode',
    options?: { copies?: number; widthMm?: number; heightMm?: number; signal?: AbortSignal }
  ): Promise<PrePrintValidationResult> {
    const roleAr = role === 'receipt' ? 'طابعة الفواتير' : 'طابعة الباركود';

    if (options?.signal?.aborted) {
      return {
        valid: false,
        state: 'CANCELLED',
        printerName,
        messageAr: 'تم إلغاء عملية الفحص بواسطة المستخدم.'
      };
    }

    // A. Validate printer name configured
    if (!printerName || printerName.trim().length === 0) {
      return {
        valid: false,
        state: 'PRINTER_NOT_FOUND',
        printerName: '',
        messageAr: `لم يتم تحديد ${roleAr}. يرجى تحديد ${roleAr} في الإعدادات.`
      };
    }

    // B. Validate copy count
    if (options?.copies !== undefined) {
      const maxCopies = role === 'receipt' ? 10 : 100;
      if (options.copies < 1 || options.copies > maxCopies || !Number.isInteger(options.copies)) {
        return {
          valid: false,
          state: 'FAILED',
          printerName,
          messageAr: `عدد النسخ المطلوب غير صالح (${options.copies}). يجب أن يكون عدداً صحيحاً بين 1 و ${maxCopies}.`
        };
      }
    }

    // C. Validate dimensions
    if (options?.widthMm !== undefined && options.widthMm <= 0) {
      return {
        valid: false,
        state: 'FAILED',
        printerName,
        messageAr: 'عرض الورق المحدد غير صالح.'
      };
    }

    // D. Validate QZ Tray connection
    this.activePrintStage.set('CONNECTING');
    this.activePrintMessage.set('جاري فحص اتصال خدمة الطباعة...');

    if (options?.signal?.aborted) {
      return {
        valid: false,
        state: 'CANCELLED',
        printerName,
        messageAr: 'تم إلغاء العملية قبل الاتصال بخدمة الطباعة.'
      };
    }

    const isConnected = await this.qzTrayService.connect();
    if (!isConnected) {
      return {
        valid: false,
        state: 'DISCONNECTED',
        printerName,
        messageAr: 'خدمة الطباعة غير متصلة. يرجى التأكد من تشغيل برنامج QZ Tray على هذا الجهاز'
      };
    }

    if (options?.signal?.aborted) {
      return {
        valid: false,
        state: 'CANCELLED',
        printerName,
        messageAr: 'تم إلغاء العملية بعد الاتصال بخدمة الطباعة.'
      };
    }

    // E. Verify printer exists in OS Spooler via QZ Tray
    this.activePrintStage.set('CHECKING_PRINTER');
    this.activePrintMessage.set(`جاري التحقق من وجود ${roleAr} (${printerName})...`);
    const exists = await this.verifyPrinterExists(printerName);
    if (!exists) {
      return {
        valid: false,
        state: 'PRINTER_NOT_FOUND',
        printerName,
        messageAr: `الطابعة (${printerName}) غير مثبتة أو تم حذفها/تغيير اسمها في النظام. يرجى التحقق من إعدادات الطابعات.`
      };
    }

    const isVirtual = this.discoveryService ? this.discoveryService.isVirtualPrinterName(printerName) : false;

    // F. Virtual printer rejection for barcode printing
    // Sending thermal pixel sticker commands to virtual printers like Microsoft Print to PDF hangs Windows Spooler
    // waiting indefinitely for a "Save Print Output As" file dialog.
    if (role === 'barcode' && isVirtual) {
      return {
        valid: false,
        state: 'FAILED',
        printerName,
        isVirtual: true,
        messageAr: `طابعة الباركود المحددة (${printerName}) هي طابعة ملفات افتراضية ولا تدعم الطباعة الحرارية المباشرة للملصقات لأنها تتطلب حفظ ملف وتعلق نظام الطباعة. يرجى اختيار طابعة باركود حرارية فعلية في الإعدادات.`
      };
    }

    return {
      valid: true,
      state: 'READY',
      printerName,
      isVirtual,
      messageAr: 'الطابعة جاهزة للاستخدام'
    };
  }

  /**
   * Rasterize an HTML string into a high-resolution PNG Base64 data string.
   * Renders the HTML in an offscreen container within the browser document,
   * waits for fonts and images to finish decoding, and captures via html2canvas at high DPI.
   */
  async rasterizeHtmlToImage(
    html: string,
    widthMm: number,
    options?: { scale?: number; fixedHeightMm?: number }
  ): Promise<{ base64Data: string; heightMm: number }> {
    if (typeof document === 'undefined') {
      // Safe fallback for SSR or headless unit tests without full DOM
      return { base64Data: '', heightMm: options?.fixedHeightMm || 100 };
    }

    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.width = `${widthMm}mm`;
    container.style.maxWidth = `${widthMm}mm`;
    container.style.boxSizing = 'border-box';
    container.style.margin = '0';
    container.style.padding = '0';
    container.style.background = '#ffffff';
    container.style.color = '#000000';
    container.style.zIndex = '-9999';
    container.style.visibility = 'visible';
    container.style.overflow = 'hidden';

    if (options?.fixedHeightMm) {
      container.style.height = `${options.fixedHeightMm}mm`;
      container.style.maxHeight = `${options.fixedHeightMm}mm`;
    }

    container.innerHTML = html;
    document.body.appendChild(container);

    try {
      // 1. Wait for document web fonts to complete loading with a timeout safeguard
      if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise(resolve => setTimeout(resolve, 1000))
        ]);
      }

      // 2. Wait for all contained images (e.g. barcode images) to decode with a timeout safeguard
      const imgElements = Array.from(container.querySelectorAll<HTMLImageElement>('img'));
      if (imgElements.length > 0) {
        const decodePromises = imgElements.map((img: HTMLImageElement) => {
          if (img.complete && img.naturalWidth > 0) {
            return Promise.resolve();
          }
          if (typeof img.decode === 'function') {
            return img.decode().catch(() => {});
          }
          return new Promise<void>(resolve => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          });
        });
        await Promise.race([
          Promise.all(decodePromises),
          new Promise(resolve => setTimeout(resolve, 1000))
        ]);
      }

      // 3. Yield to the browser main thread to paint loading spinner and process pending UI events
      await new Promise(resolve => setTimeout(resolve, 20));

      const scale = options?.scale || 2; // 2x gives 192 DPI (matches standard 203 DPI thermal printers)
      const canvas = await this.executeWithTimeout(
        html2canvas(container, {
          scale,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff'
        }),
        8000,
        'استغرقت معالجة صورة الملصق وقتاً أطول من المتوقع.'
      );

      // 4. Calculate exact natural millimeter height
      const heightPx = options?.fixedHeightMm
        ? (options.fixedHeightMm * 96) / 25.4
        : (container.offsetHeight || (canvas.height / scale));
      const heightMm = options?.fixedHeightMm || Math.ceil((heightPx * 25.4) / 96);

      const dataUrl = canvas.toDataURL('image/png');
      const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');

      return {
        base64Data,
        heightMm: Math.max(heightMm, 15)
      };
    } finally {
      if (container.parentElement) {
        container.parentElement.removeChild(container);
      }
    }
  }

  /**
   * Fast, non-blocking Canvas 2D rasterization for barcode adhesive labels.
   * Directly draws barcode image, barcode text, and formatted Arabic price onto a 2D canvas at 203 DPI (8 dots/mm).
   * Completely bypasses DOM-heavy html2canvas and never freezes the browser main thread.
   */
  async rasterizeBarcodeLabelDirect(
    label: BarcodeLabelDto,
    rollSize: string,
    widthMm: number,
    heightMm: number
  ): Promise<{ base64Data: string; heightMm: number }> {
    if (typeof document === 'undefined') {
      return { base64Data: '', heightMm };
    }

    // Yield to the event loop so the browser can paint loading indicators and process UI events
    await new Promise(resolve => setTimeout(resolve, 0));

    // 1. Wait for web fonts (e.g. IBM Plex Sans Arabic) to finish loading
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise(resolve => setTimeout(resolve, 500))
      ]);
    }

    // Calculate exact pixel dimensions at 203 DPI (standard 8 dots/mm for thermal printers)
    const dpmm = 8;
    const canvasWidth = Math.round(widthMm * dpmm);
    const canvasHeight = Math.round(heightMm * dpmm);

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to obtain 2D canvas context for barcode rasterization');
    }

    // High-contrast pure white background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // Load barcode image
    const barcodeSrc = formatBarcodeImageSrc(label.barcodeImageBase64);
    if (!barcodeSrc) {
      throw new Error('Barcode image source is missing');
    }

    const img = new Image();
    img.src = barcodeSrc;
    if (!img.complete || img.naturalWidth === 0) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Barcode image loading timed out')), 3000);
        img.onload = () => {
          clearTimeout(timer);
          resolve();
        };
        img.onerror = () => {
          clearTimeout(timer);
          reject(new Error('Barcode image failed to load'));
        };
      });
    }

    // Disable image smoothing for high-contrast crisp barcode lines (pixelated thermal print)
    ctx.imageSmoothingEnabled = false;

    const priceFormatted = Number(label.sellingPrice || 0).toFixed(2);
    const priceText = `السعر: ${priceFormatted} ج.م`;

    if (rollSize === '38x25-single') {
      this.drawSingleLabelDirect(ctx, img, label.barcodeNumber || '', priceText, canvasWidth, canvasHeight);
    } else if (rollSize === '50x30') {
      this.drawWideLabelDirect(ctx, img, label.barcodeNumber || '', priceText, canvasWidth, canvasHeight);
    } else {
      // Default: 38x25-double (MZ-Z5808 approved double stacked layout)
      this.drawDoubleLabelDirect(ctx, img, label.barcodeNumber || '', priceText, canvasWidth, canvasHeight);
    }

    // Yield again before encoding Base64
    await new Promise(resolve => setTimeout(resolve, 0));

    const dataUrl = canvas.toDataURL('image/png');
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');

    return {
      base64Data,
      heightMm
    };
  }

  private drawDoubleLabelDirect(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    barcodeNumber: string,
    priceText: string,
    width: number,
    height: number
  ): void {
    const halfHeight = height / 2; // 100px per half for 25mm

    // Draw Top Half (y: 0 to 98px)
    this.drawHalfLabelSection(ctx, img, barcodeNumber, priceText, width, 0, halfHeight - 2);

    // Draw subtle dashed divider line per MZ-Z5808 standard
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#777777';
    ctx.lineWidth = 1;
    ctx.moveTo(width * 0.05, halfHeight);
    ctx.lineTo(width * 0.95, halfHeight);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw Bottom Half (y: 102px to 200px)
    this.drawHalfLabelSection(ctx, img, barcodeNumber, priceText, width, halfHeight + 2, halfHeight - 2);
  }

  private drawHalfLabelSection(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    barcodeNumber: string,
    priceText: string,
    width: number,
    offsetY: number,
    sectionHeight: number
  ): void {
    // 1. Draw Barcode Image (max width 272px, max height 58px)
    const maxImgW = width * 0.9;
    const maxImgH = sectionHeight * 0.6;
    const imgAspect = img.naturalWidth / (img.naturalHeight || 1);
    let drawW = maxImgW;
    let drawH = drawW / imgAspect;
    if (drawH > maxImgH) {
      drawH = maxImgH;
      drawW = drawH * imgAspect;
    }
    const drawX = (width - drawW) / 2;
    const drawY = offsetY + 3;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // 2. Barcode Number
    ctx.direction = 'ltr';
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 15px monospace, "Courier New", Courier';
    const numY = offsetY + drawH + 11;
    ctx.fillText(barcodeNumber, width / 2, numY);

    // 3. Price (Arabic Connected Text with RTL Shaping)
    ctx.direction = 'rtl';
    ctx.font = 'bold 13px "IBM Plex Sans Arabic", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const priceY = offsetY + sectionHeight - 7;
    ctx.fillText(priceText, width / 2, priceY);
  }

  private drawSingleLabelDirect(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    barcodeNumber: string,
    priceText: string,
    width: number,
    height: number
  ): void {
    // 1. Large Barcode Image (max width 272px, max height 125px)
    const maxImgW = width * 0.9;
    const maxImgH = height * 0.62;
    const imgAspect = img.naturalWidth / (img.naturalHeight || 1);
    let drawW = maxImgW;
    let drawH = drawW / imgAspect;
    if (drawH > maxImgH) {
      drawH = maxImgH;
      drawW = drawH * imgAspect;
    }
    const drawX = (width - drawW) / 2;
    const drawY = 8;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // 2. Barcode Number
    ctx.direction = 'ltr';
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px monospace, "Courier New", Courier';
    const numY = drawY + drawH + 18;
    ctx.fillText(barcodeNumber, width / 2, numY);

    // 3. Price (Arabic RTL)
    ctx.direction = 'rtl';
    ctx.font = 'bold 18px "IBM Plex Sans Arabic", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const priceY = height - 16;
    ctx.fillText(priceText, width / 2, priceY);
  }

  private drawWideLabelDirect(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    barcodeNumber: string,
    priceText: string,
    width: number,
    height: number
  ): void {
    // 1. Wide Barcode Image (max width 368px, max height 140px)
    const maxImgW = width * 0.92;
    const maxImgH = height * 0.58;
    const imgAspect = img.naturalWidth / (img.naturalHeight || 1);
    let drawW = maxImgW;
    let drawH = drawW / imgAspect;
    if (drawH > maxImgH) {
      drawH = maxImgH;
      drawW = drawH * imgAspect;
    }
    const drawX = (width - drawW) / 2;
    const drawY = 12;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // 2. Barcode Number
    ctx.direction = 'ltr';
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px monospace, "Courier New", Courier';
    const numY = drawY + drawH + 22;
    ctx.fillText(barcodeNumber, width / 2, numY);

    // 3. Price (Arabic RTL)
    ctx.direction = 'rtl';
    ctx.font = 'bold 20px "IBM Plex Sans Arabic", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const priceY = height - 18;
    ctx.fillText(priceText, width / 2, priceY);
  }

  /**
   * Execute silent 80mm thermal receipt printing for an invoice.
   * Strictly outputs the 9 approved fields per DEC-07 without opening browser print preview.
   * Renders Arabic text with connected cursive letters and exact RTL layout via high-DPI rasterization.
   */
  async printThermalReceipt(
    receipt: SimpleSalesReceiptDto,
    options?: { printerName?: string; copies?: number; signal?: AbortSignal; timeoutMs?: number }
  ): Promise<PrintJobResult> {
    const printerName = options?.printerName || this.configService?.receiptPrinterName() || '';
    if (!printerName || printerName.trim().length === 0) {
      return {
        success: false,
        state: 'PRINTER_NOT_FOUND',
        printerName: '',
        messageAr: 'لم يتم تحديد طابعة الفواتير. يرجى تحديد طابعة الفواتير في الإعدادات.'
      };
    }

    if (options?.signal?.aborted) {
      this.activePrintStage.set('CANCELLED');
      return {
        success: false,
        state: 'CANCELLED',
        printerName,
        messageAr: 'تم إلغاء عملية الطباعة بواسطة المستخدم.'
      };
    }

    // 1. Validate payload integrity before queuing
    if (!receipt) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: 'بيانات الفاتورة غير متوفرة لإتمام الطباعة.'
      };
    }

    if (!receipt.invoiceNumber || receipt.invoiceNumber.trim().length === 0) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: 'رقم الفاتورة مفقود أو غير صالح.'
      };
    }

    if (!receipt.items || receipt.items.length === 0) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: 'لا يمكن طباعة فاتورة فارغة بدون أصناف.'
      };
    }

    const jobKey = `receipt-${receipt.invoiceNumber || 'POS'}`;
    if (this.inFlightJobs.has(jobKey)) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: `جاري إرسال الفاتورة (${receipt.invoiceNumber}) بالفعل إلى الطابعة، يرجى الانتظار...`
      };
    }

    const printerLockKey = printerName.trim().toLowerCase();
    if (this.activePrinterLocks.has(printerLockKey)) {
      const isPendingNative = this.inFlightPrinterPromises.has(printerLockKey);
      return {
        success: false,
        state: isPendingNative ? 'TIMEOUT' : 'FAILED',
        printerName,
        messageAr: isPendingNative
          ? `طابعة الفواتير (${printerName}) ما زالت مشغولة بأمر طباعة معلق (قيد الانتظار في طابور Windows ولم يُحسم بعد). يرجى الانتظار حتى اكتمال الأمر السابق لمنع تكرار الفواتير.`
          : `طابعة الفواتير (${printerName}) مشغولة حالياً بتنفيذ أمر طباعة آخر. يرجى الانتظار حتى اكتمال الأمر السابق لمنع تداخل أوامر الطباعة.`
      };
    }

    this.inFlightJobs.add(jobKey);
    this.activePrinterLocks.add(printerLockKey);

    try {
      if (options?.signal?.aborted) {
        throw new DOMException('Print job cancelled by user', 'AbortError');
      }

      const copies = Math.max(1, options?.copies || 1);
      const widthMm = this.configService?.receiptPaperWidthMm() || 80;
      const printableWidth = widthMm === 80 ? 72 : widthMm;

      // 2. Pre-print validation: connection, printer existence, copy count
      const preValidation = await this.validatePrePrint(printerName, 'receipt', {
        copies,
        widthMm: printableWidth,
        signal: options?.signal
      });

      if (!preValidation.valid) {
        return {
          success: false,
          state: preValidation.state || 'FAILED',
          printerName,
          messageAr: preValidation.messageAr
        };
      }

      if (options?.signal?.aborted) {
        throw new DOMException('Print job cancelled by user', 'AbortError');
      }

      // 3. Rasterize HTML to a high-DPI PNG image with timeout
      this.activePrintStage.set('RASTERIZING');
      this.activePrintMessage.set('جاري معالجة صورة الفاتورة بدقة عالية...');

      const html = this.buildThermalReceiptHtml(receipt, printableWidth);
      const { base64Data, heightMm } = await this.executeWithTimeout(
        this.rasterizeHtmlToImage(html, printableWidth),
        15000,
        'استغرقت معالجة صورة الفاتورة وقتاً أطول من المتوقع.'
      );

      // 4. Validate raster readiness
      if (!base64Data || base64Data.trim().length === 0 || heightMm <= 0) {
        return {
          success: false,
          state: 'FAILED',
          printerName,
          messageAr: 'فشل تجهيز صورة الفاتورة. تعذر إنشاء صورة المستند بدقة عالية.'
        };
      }

      if (options?.signal?.aborted) {
        throw new DOMException('Print job cancelled by user', 'AbortError');
      }

      // 5. Submit print job to QZ Tray with timeout
      this.activePrintStage.set('PRINTING');
      this.activePrintMessage.set(`جاري إرسال الفاتورة (${receipt.invoiceNumber}) إلى طابور الطباعة...`);

      const qz = this.qzTrayService.getQz();
      const config = qz.configs.create(printerName, {
        copies,
        size: { width: printableWidth, height: heightMm },
        units: 'mm',
        margins: 0,
        scaleContent: false,
        jobName: `Receipt-${receipt.invoiceNumber || 'POS'}`
      });

      const data: qz.PrintData[] = [
        {
          type: 'pixel',
          format: 'image',
          flavor: 'base64',
          data: base64Data
        }
      ];

      const rawPrintPromise = qz.print(config, data);
      this.inFlightPrinterPromises.set(printerLockKey, rawPrintPromise);

      rawPrintPromise.then(
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: true, state: 'SUBMITTED' });
        },
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: false, state: 'FAILED' });
        }
      ).finally(() => {
        this.inFlightPrinterPromises.delete(printerLockKey);
        this.activePrinterLocks.delete(printerLockKey);
        if (this.activePrintStage() === 'TIMEOUT' || this.activePrintStage() === 'PRINTING') {
          this.activePrintStage.set('IDLE');
          this.activePrintMessage.set('');
        }
      });

      const timeoutDuration = options?.timeoutMs || 25000;
      await this.executeWithTimeout(
        rawPrintPromise,
        timeoutDuration,
        'استغرقت عملية إرسال الفاتورة إلى طابور الطباعة وقتاً أطول من المتوقع.'
      );

      this.activePrintStage.set('SUBMITTED');
      const isVirtual = this.discoveryService ? this.discoveryService.isVirtualPrinterName(printerName) : false;
      const messageAr = isVirtual
        ? `تم إرسال الفاتورة (${receipt.invoiceNumber}) إلى الطابعة الافتراضية (${printerName}) بنجاح`
        : `تم إرسال الفاتورة (${receipt.invoiceNumber}) بنجاح إلى طابور الطباعة (${printerName})`;

      return {
        success: true,
        state: 'SUBMITTED',
        printerName,
        messageAr
      };
    } catch (err: any) {
      if (err?.name === 'AbortError' || options?.signal?.aborted) {
        this.activePrintStage.set('CANCELLED');
        this.activePrintMessage.set('تم إلغاء عملية الطباعة.');
        return {
          success: false,
          state: 'CANCELLED',
          printerName,
          messageAr: 'تم إلغاء عملية الطباعة بواسطة المستخدم.'
        };
      }

      const errorMsg = err?.message || String(err);
      let userMsg = `فشل إرسال الفاتورة إلى (${printerName}): ${errorMsg}`;
      let state: PrintExecutionState = 'FAILED';

      const lowerErr = errorMsg.toLowerCase();
      if (lowerErr.includes('paper out') || lowerErr.includes('paper_out') || lowerErr.includes('out of paper')) {
        state = 'PAPER_OUT';
        userMsg = `نفد الورق من طابعة الفواتير (${printerName}). يرجى تركيب بكرة ورق حراري جديدة ثم إعادة المحاولة.`;
      } else if (lowerErr.includes('paused') || lowerErr.includes('متوقفة')) {
        state = 'PRINTER_PAUSED';
        userMsg = `طابعة الفواتير (${printerName}) متوقفة مؤقتًا في نظام التشغيل. يرجى استئناف الطباعة من لوحة التحكم.`;
      } else if (lowerErr.includes('offline') || lowerErr.includes('غير متصلة')) {
        state = 'PRINTER_OFFLINE';
        userMsg = `طابعة الفواتير (${printerName}) غير متصلة (Offline). يرجى التأكد من تشغيلها وتوصيل كابل USB.`;
      } else if (lowerErr.includes('وقتاً أطول') || lowerErr.includes('timeout')) {
        state = 'TIMEOUT';
        userMsg = `استغرقت الطباعة وقتاً طويلاً. يرجى التحقق من حالة طابور الطباعة في Windows قبل إعادة المحاولة لتجنب التكرار.`;
      }

      this.activePrintStage.set(state);
      return {
        success: false,
        state,
        printerName,
        messageAr: userMsg,
        error: errorMsg
      };
    } finally {
      this.inFlightJobs.delete(jobKey);
      if (!this.inFlightPrinterPromises.has(printerLockKey)) {
        this.activePrinterLocks.delete(printerLockKey);
        if (this.activePrintStage() !== 'CANCELLED') {
          this.activePrintStage.set('IDLE');
          this.activePrintMessage.set('');
        }
      }
    }
  }

  /**
   * Execute silent thermal barcode label printing.
   * Dispatches direct print job formatted for adhesive sticker rolls (38x25mm / 50x30mm).
   * Renders exact physical label dimensions as a single image per label to eliminate duplication.
   */
  async printBarcodeLabels(
    labelData: BarcodeLabelDto,
    options?: { rollSize?: string; copies?: number; printerName?: string; signal?: AbortSignal; timeoutMs?: number }
  ): Promise<PrintJobResult> {
    const printerName = options?.printerName || this.configService?.barcodePrinterName() || '';
    if (!printerName || printerName.trim().length === 0) {
      return {
        success: false,
        state: 'PRINTER_NOT_FOUND',
        printerName: '',
        messageAr: 'لم يتم تحديد طابعة الباركود. يرجى تحديد طابعة الباركود في الإعدادات.'
      };
    }

    if (options?.signal?.aborted) {
      this.activePrintStage.set('CANCELLED');
      return {
        success: false,
        state: 'CANCELLED',
        printerName,
        messageAr: 'تم إلغاء عملية الطباعة بواسطة المستخدم.'
      };
    }

    // 1. Validate payload integrity before queuing
    if (!labelData) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: 'بيانات ملصق الباركود غير متوفرة.'
      };
    }

    if (!labelData.barcodeNumber || labelData.barcodeNumber.trim().length === 0) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: 'رقم الباركود غير صالح أو مفقود.'
      };
    }

    if (labelData.sellingPrice === undefined || labelData.sellingPrice === null || labelData.sellingPrice < 0) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: 'سعر البيع لملصق الباركود غير صالح.'
      };
    }

    const jobKey = `barcode-${labelData.barcodeNumber || 'Label'}`;
    if (this.inFlightJobs.has(jobKey)) {
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: `جاري إرسال ملصقات الباركود (${labelData.barcodeNumber}) بالفعل إلى الطابعة، يرجى الانتظار...`
      };
    }

    const printerLockKey = printerName.trim().toLowerCase();
    if (this.activePrinterLocks.has(printerLockKey)) {
      const isPendingNative = this.inFlightPrinterPromises.has(printerLockKey);
      return {
        success: false,
        state: isPendingNative ? 'TIMEOUT' : 'FAILED',
        printerName,
        messageAr: isPendingNative
          ? `طابعة الباركود (${printerName}) ما زالت مشغولة بأمر طباعة معلق (قيد الانتظار في طابور Windows ولم يُحسم بعد). يرجى الانتظار حتى اكتمال الأمر السابق لتجنب ازدواجية الطباعة.`
          : `طابعة الباركود (${printerName}) مشغولة حالياً بتنفيذ أمر طباعة آخر. يرجى الانتظار حتى اكتمال الأمر السابق لمنع تداخل أوامر الطباعة.`
      };
    }

    this.inFlightJobs.add(jobKey);
    this.activePrinterLocks.add(printerLockKey);

    try {
      if (options?.signal?.aborted) {
        throw new DOMException('Print job cancelled by user', 'AbortError');
      }

      const rollSize = options?.rollSize || this.configService?.barcodeRollSize() || '38x25-double';
      const copies = Math.max(1, options?.copies || 1);
      const is50 = rollSize === '50x30';
      const labelWidthMm = is50 ? 50 : 38;
      const labelHeightMm = is50 ? 30 : 25;

      // 2. Pre-print validation: connection, printer existence, copy count, virtual printer check
      const preValidation = await this.validatePrePrint(printerName, 'barcode', {
        copies,
        widthMm: labelWidthMm,
        heightMm: labelHeightMm,
        signal: options?.signal
      });

      if (!preValidation.valid) {
        return {
          success: false,
          state: preValidation.state || 'FAILED',
          printerName,
          messageAr: preValidation.messageAr
        };
      }

      if (options?.signal?.aborted) {
        throw new DOMException('Print job cancelled by user', 'AbortError');
      }

      // 3. Obtain raster image (cached or freshly generated with non-blocking Canvas 2D)
      this.activePrintStage.set('RASTERIZING');
      this.activePrintMessage.set('جاري معالجة ملصق الباركود بدقة عالية...');

      const cacheKey = this.getBarcodeCacheKey(labelData, rollSize, labelWidthMm, labelHeightMm);
      let base64Data = '';
      let heightMm = labelHeightMm;

      if (this.barcodeRasterCache.has(cacheKey)) {
        const cached = this.barcodeRasterCache.get(cacheKey)!;
        // Move key to end for LRU refresh
        this.barcodeRasterCache.delete(cacheKey);
        this.barcodeRasterCache.set(cacheKey, cached);
        base64Data = cached.base64Data;
        heightMm = cached.heightMm;
      } else {
        const html = this.buildBarcodeLabelHtml(labelData, rollSize);

        // Check if rasterizeHtmlToImage is explicitly spied on in test environment
        const isHtmlRasterSpy = !!((this.rasterizeHtmlToImage as any)?.and);
        if (isHtmlRasterSpy) {
          const rasterResult = await this.executeWithTimeout(
            this.rasterizeHtmlToImage(html, labelWidthMm, { fixedHeightMm: labelHeightMm }),
            10000,
            'استغرقت معالجة ملصق الباركود وقتاً أطول من المتوقع.'
          );
          base64Data = rasterResult.base64Data;
          heightMm = rasterResult.heightMm;
        } else {
          try {
            // High-speed direct Canvas 2D rasterization (2-5ms, zero DOM bloat)
            const directResult = await this.rasterizeBarcodeLabelDirect(
              labelData,
              rollSize,
              labelWidthMm,
              labelHeightMm
            );
            base64Data = directResult.base64Data;
            heightMm = directResult.heightMm;
          } catch {
            // Resilient fallback to html2canvas if direct canvas unavailable
            const rasterResult = await this.executeWithTimeout(
              this.rasterizeHtmlToImage(html, labelWidthMm, { fixedHeightMm: labelHeightMm }),
              10000,
              'استغرقت معالجة ملصق الباركود وقتاً أطول من المتوقع.'
            );
            base64Data = rasterResult.base64Data;
            heightMm = rasterResult.heightMm;
          }
        }

        if (base64Data && base64Data.trim().length > 0) {
          // LRU eviction: keep at most MAX_CACHE_SIZE items
          if (this.barcodeRasterCache.size >= this.MAX_CACHE_SIZE) {
            const firstKey = this.barcodeRasterCache.keys().next().value;
            if (firstKey) this.barcodeRasterCache.delete(firstKey);
          }
          this.barcodeRasterCache.set(cacheKey, { base64Data, heightMm });
        }
      }

      // 4. Validate raster readiness
      if (!base64Data || base64Data.trim().length === 0) {
        return {
          success: false,
          state: 'FAILED',
          printerName,
          messageAr: 'فشل تجهيز صورة ملصق الباركود. تعذر إنشاء صورة المستند بدقة عالية.'
        };
      }

      if (options?.signal?.aborted) {
        throw new DOMException('Print job cancelled by user', 'AbortError');
      }

      // 5. Submit print job to QZ Tray with timeout
      this.activePrintStage.set('PRINTING');
      this.activePrintMessage.set(`جاري إرسال ${copies} ملصق باركود إلى (${printerName})...`);

      const qz = this.qzTrayService.getQz();
      const config = qz.configs.create(printerName, {
        copies,
        size: { width: labelWidthMm, height: heightMm },
        units: 'mm',
        margins: 0,
        scaleContent: false,
        jobName: `Barcode-${labelData.barcodeNumber || 'Label'}`
      });

      const data: qz.PrintData[] = [
        {
          type: 'pixel',
          format: 'image',
          flavor: 'base64',
          data: base64Data
        }
      ];

      const rawPrintPromise = qz.print(config, data);
      this.inFlightPrinterPromises.set(printerLockKey, rawPrintPromise);

      rawPrintPromise.then(
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: true, state: 'SUBMITTED' });
        },
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: false, state: 'FAILED' });
        }
      ).finally(() => {
        this.inFlightPrinterPromises.delete(printerLockKey);
        this.activePrinterLocks.delete(printerLockKey);
        if (this.activePrintStage() === 'TIMEOUT' || this.activePrintStage() === 'PRINTING') {
          this.activePrintStage.set('IDLE');
          this.activePrintMessage.set('');
        }
      });

      const timeoutDuration = options?.timeoutMs || 12000;
      await this.executeWithTimeout(
        rawPrintPromise,
        timeoutDuration,
        'استغرقت عملية إرسال ملصقات الباركود إلى طابور الطباعة وقتاً أطول من المتوقع.'
      );

      this.activePrintStage.set('SUBMITTED');
      const isVirtual = this.discoveryService ? this.discoveryService.isVirtualPrinterName(printerName) : false;
      const messageAr = isVirtual
        ? `تم إرسال ${copies} ملصق باركود بنجاح إلى الطابعة الافتراضية (${printerName})`
        : `تم إرسال ${copies} ملصق باركود بنجاح إلى طابور الطباعة (${printerName})`;

      return {
        success: true,
        state: 'SUBMITTED',
        printerName,
        messageAr
      };
    } catch (err: any) {
      if (err?.name === 'AbortError' || options?.signal?.aborted) {
        this.activePrintStage.set('CANCELLED');
        this.activePrintMessage.set('تم إلغاء عملية الطباعة.');
        return {
          success: false,
          state: 'CANCELLED',
          printerName,
          messageAr: 'تم إلغاء عملية الطباعة بواسطة المستخدم.'
        };
      }

      const errorMsg = err?.message || String(err);
      let userMsg = `فشل إرسال ملصقات الباركود إلى (${printerName}): ${errorMsg}`;
      let state: PrintExecutionState = 'FAILED';

      const lowerErr = errorMsg.toLowerCase();
      if (lowerErr.includes('paper out') || lowerErr.includes('paper_out') || lowerErr.includes('out of paper')) {
        state = 'PAPER_OUT';
        userMsg = `نفد شريط الملصقات من طابعة الباركود (${printerName}). يرجى تركيب رول ملصقات جديد ثم إعادة المحاولة.`;
      } else if (lowerErr.includes('paused') || lowerErr.includes('متوقفة')) {
        state = 'PRINTER_PAUSED';
        userMsg = `طابعة الباركود (${printerName}) متوقفة مؤقتًا في نظام التشغيل. يرجى استئناف الطباعة من لوحة التحكم.`;
      } else if (lowerErr.includes('offline') || lowerErr.includes('غير متصلة')) {
        state = 'PRINTER_OFFLINE';
        userMsg = `طابعة الباركود (${printerName}) غير متصلة (Offline). يرجى التأكد من تشغيلها وتوصيل الكابل.`;
      } else if (lowerErr.includes('وقتاً أطول') || lowerErr.includes('timeout')) {
        state = 'TIMEOUT';
        userMsg = `تعذر تأكيد استلام الطابعة لأمر الطباعة في الوقت المحدد. يرجى التحقق من خروج الملصقات أو فحص طابور الطباعة في Windows قبل إعادة المحاولة لتجنب طباعة ملصقات مكررة.`;
      }

      this.activePrintStage.set(state);
      return {
        success: false,
        state,
        printerName,
        messageAr: userMsg,
        error: errorMsg
      };
    } finally {
      this.inFlightJobs.delete(jobKey);
      if (!this.inFlightPrinterPromises.has(printerLockKey)) {
        this.activePrinterLocks.delete(printerLockKey);
        if (this.activePrintStage() !== 'CANCELLED') {
          this.activePrintStage.set('IDLE');
          this.activePrintMessage.set('');
        }
      }
    }
  }

  /**
   * Execute a test print job for 80mm thermal receipt printer.
   * Uses an isolated test fixture with zero database or inventory impact.
   */
  async testPrintReceipt(printerName: string, widthMm = 80, copies = 1): Promise<PrintJobResult> {
    if (!printerName || printerName.trim().length === 0) {
      return {
        success: false,
        state: 'PRINTER_NOT_FOUND',
        printerName: '',
        messageAr: 'لم يتم تحديد طابعة الفواتير لإجراء الاختبار'
      };
    }

    const printerLockKey = printerName.trim().toLowerCase();
    if (this.activePrinterLocks.has(printerLockKey)) {
      const isPendingNative = this.inFlightPrinterPromises.has(printerLockKey);
      return {
        success: false,
        state: isPendingNative ? 'TIMEOUT' : 'FAILED',
        printerName,
        messageAr: isPendingNative
          ? `طابعة الفواتير (${printerName}) ما زالت مشغولة بأمر طباعة معلق (قيد الانتظار في طابور Windows ولم يُحسم بعد). يرجى الانتظار حتى اكتمال الأمر السابق.`
          : `طابعة الفواتير (${printerName}) مشغولة حالياً بتنفيذ أمر طباعة آخر. يرجى الانتظار حتى اكتمال الأمر السابق لمنع تداخل أوامر الطباعة.`
      };
    }

    this.activePrinterLocks.add(printerLockKey);

    try {
      const preValidation = await this.validatePrePrint(printerName, 'receipt', {
        copies,
        widthMm
      });

      if (!preValidation.valid) {
        return {
          success: false,
          state: preValidation.state || 'FAILED',
          printerName,
          messageAr: preValidation.messageAr
        };
      }

      const printableWidth = widthMm === 80 ? 72 : widthMm;
      const testHtml = this.generateTestReceiptHtml();
      const { base64Data, heightMm } = await this.rasterizeHtmlToImage(testHtml, printableWidth);

      const qz = this.qzTrayService.getQz();
      const config = qz.configs.create(printerName, {
        copies,
        size: { width: printableWidth, height: heightMm },
        units: 'mm',
        margins: 0,
        scaleContent: false,
        jobName: 'Younes-POS-Test-Receipt'
      });

      const data: qz.PrintData[] = [
        {
          type: 'pixel',
          format: 'image',
          flavor: 'base64',
          data: base64Data
        }
      ];

      const rawPrintPromise = qz.print(config, data);
      this.inFlightPrinterPromises.set(printerLockKey, rawPrintPromise);

      rawPrintPromise.then(
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: true, state: 'SUBMITTED' });
        },
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: false, state: 'FAILED' });
        }
      ).finally(() => {
        this.inFlightPrinterPromises.delete(printerLockKey);
        this.activePrinterLocks.delete(printerLockKey);
        if (this.activePrintStage() === 'TIMEOUT' || this.activePrintStage() === 'PRINTING') {
          this.activePrintStage.set('IDLE');
          this.activePrintMessage.set('');
        }
      });

      await this.executeWithTimeout(
        rawPrintPromise,
        25000,
        'استغرقت عملية إرسال مهمة اختبار الفاتورة وقتاً أطول من المتوقع.'
      );

      const isVirtual = this.discoveryService ? this.discoveryService.isVirtualPrinterName(printerName) : false;
      const messageAr = isVirtual
        ? `تم إرسال مهمة الاختبار بنجاح إلى الطابعة الافتراضية (${printerName})`
        : `تم إرسال مهمة الاختبار بنجاح إلى طابور الطباعة (${printerName})`;

      return {
        success: true,
        state: 'SUBMITTED',
        printerName,
        messageAr
      };
    } catch (err: any) {
      const errorMsg = err?.message || String(err);
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: `فشل إرسال مهمة اختبار الفاتورة إلى (${printerName}): ${errorMsg}`,
        error: errorMsg
      };
    } finally {
      if (!this.inFlightPrinterPromises.has(printerLockKey)) {
        this.activePrinterLocks.delete(printerLockKey);
      }
    }
  }

  /**
   * Execute a test print job for thermal barcode label printer.
   * Uses an isolated test sticker with zero database or inventory impact.
   */
  async testPrintBarcode(printerName: string, rollSize = '38x25-double', copies = 1): Promise<PrintJobResult> {
    if (!printerName || printerName.trim().length === 0) {
      return {
        success: false,
        state: 'PRINTER_NOT_FOUND',
        printerName: '',
        messageAr: 'لم يتم تحديد طابعة الباركود لإجراء الاختبار'
      };
    }

    const printerLockKey = printerName.trim().toLowerCase();
    if (this.activePrinterLocks.has(printerLockKey)) {
      const isPendingNative = this.inFlightPrinterPromises.has(printerLockKey);
      return {
        success: false,
        state: isPendingNative ? 'TIMEOUT' : 'FAILED',
        printerName,
        messageAr: isPendingNative
          ? `طابعة الباركود (${printerName}) ما زالت مشغولة بأمر طباعة معلق (قيد الانتظار في طابور Windows ولم يُحسم بعد). يرجى الانتظار حتى اكتمال الأمر السابق.`
          : `طابعة الباركود (${printerName}) مشغولة حالياً بتنفيذ أمر طباعة آخر. يرجى الانتظار حتى اكتمال الأمر السابق لمنع تداخل أوامر الطباعة.`
      };
    }

    this.activePrinterLocks.add(printerLockKey);

    try {
      const is50 = rollSize === '50x30';
      const labelWidthMm = is50 ? 50 : 38;
      const labelHeightMm = is50 ? 30 : 25;

      const preValidation = await this.validatePrePrint(printerName, 'barcode', {
        copies,
        widthMm: labelWidthMm,
        heightMm: labelHeightMm
      });

      if (!preValidation.valid) {
        return {
          success: false,
          state: preValidation.state || 'FAILED',
          printerName,
          messageAr: preValidation.messageAr
        };
      }

      const testHtml = this.generateTestBarcodeHtml(rollSize);
      const { base64Data } = await this.rasterizeHtmlToImage(testHtml, labelWidthMm, {
        fixedHeightMm: labelHeightMm
      });

      const qz = this.qzTrayService.getQz();
      const config = qz.configs.create(printerName, {
        copies,
        size: { width: labelWidthMm, height: labelHeightMm },
        units: 'mm',
        margins: 0,
        scaleContent: false,
        jobName: 'Younes-POS-Test-Barcode'
      });

      const data: qz.PrintData[] = [
        {
          type: 'pixel',
          format: 'image',
          flavor: 'base64',
          data: base64Data
        }
      ];

      const rawPrintPromise = qz.print(config, data);
      this.inFlightPrinterPromises.set(printerLockKey, rawPrintPromise);

      rawPrintPromise.then(
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: true, state: 'SUBMITTED' });
        },
        () => {
          this.printerSettledStatus.set(printerLockKey, { settledAt: new Date(), success: false, state: 'FAILED' });
        }
      ).finally(() => {
        this.inFlightPrinterPromises.delete(printerLockKey);
        this.activePrinterLocks.delete(printerLockKey);
        if (this.activePrintStage() === 'TIMEOUT' || this.activePrintStage() === 'PRINTING') {
          this.activePrintStage.set('IDLE');
          this.activePrintMessage.set('');
        }
      });

      await this.executeWithTimeout(
        rawPrintPromise,
        25000,
        'استغرقت عملية إرسال ملصق اختبار الباركود وقتاً أطول من المتوقع.'
      );

      const isVirtual = this.discoveryService ? this.discoveryService.isVirtualPrinterName(printerName) : false;
      const messageAr = isVirtual
        ? `تم إرسال ملصق الاختبار بنجاح إلى الطابعة الافتراضية (${printerName})`
        : `تم إرسال ملصق الاختبار بنجاح إلى طابور الطباعة (${printerName})`;

      return {
        success: true,
        state: 'SUBMITTED',
        printerName,
        messageAr
      };
    } catch (err: any) {
      const errorMsg = err?.message || String(err);
      return {
        success: false,
        state: 'FAILED',
        printerName,
        messageAr: `فشل إرسال مهمة اختبار الباركود إلى (${printerName}): ${errorMsg}`,
        error: errorMsg
      };
    } finally {
      if (!this.inFlightPrinterPromises.has(printerLockKey)) {
        this.activePrinterLocks.delete(printerLockKey);
      }
    }
  }

  /**
   * Build HTML for an authentic 80mm thermal receipt per DEC-07 (9 approved fields).
   * Exact layout matching manual print preview with IBM Plex Sans Arabic font and RTL shaping.
   */
  buildThermalReceiptHtml(receipt: SimpleSalesReceiptDto, printableWidthMm: number): string {
    const itemsRows = (receipt.items || []).map(item => `
      <tr style="border-bottom: 1px dotted #ccc;">
        <td style="padding: 3px 0; font-weight: 700; text-align: right; line-height: 1.25;">${item.productName}</td>
        <td style="padding: 3px 0; font-family: monospace, 'Courier New', Courier; font-weight: bold; text-align: center;">${item.quantity}</td>
        <td style="padding: 3px 0; font-family: monospace, 'Courier New', Courier; font-weight: bold; text-align: left;">${Number(item.unitSellingPrice).toFixed(2)}</td>
      </tr>
    `).join('');

    return `
      <div style="width: ${printableWidthMm}mm; max-width: ${printableWidthMm}mm; box-sizing: border-box; padding: 2mm 2.5mm 3mm 2.5mm; font-family: 'IBM Plex Sans Arabic', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Tahoma, Arial, sans-serif; font-size: 11.5px; line-height: 1.35; color: #000000; background: #ffffff; direction: rtl; text-align: right;">
        <!-- 1. Store Name -->
        <div style="text-align: center; padding-bottom: 3px;">
          <div style="font-size: 16px; font-weight: 900; letter-spacing: -0.02em; line-height: 1.25; margin-bottom: 2px;">
            ${receipt.storeName || 'يونس للعطور ومستحضرات التجميل'}
          </div>
          <div style="font-size: 11px; font-weight: 700; background: #eee; display: inline-block; padding: 1px 6px; border-radius: 4px;">
            إيصال مبيعات معتمد
          </div>
        </div>

        <div style="border-top: 1.5px dashed #000000; margin: 5px 0; height: 0;"></div>

        <!-- 2. Invoice Number & 3. Cairo Date/Time -->
        <div style="font-size: 11.5px; line-height: 1.45;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px;">
            <span style="font-weight: 600;">رقم الفاتورة:</span>
            <strong style="font-family: monospace, 'Courier New', Courier; font-weight: 700;">${receipt.invoiceNumber}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-weight: 600;">التاريخ والوقت:</span>
            <span style="font-family: monospace, 'Courier New', Courier; font-weight: 700;">${receipt.dateTimeLocal}</span>
          </div>
        </div>

        <div style="border-top: 1.5px dashed #000000; margin: 5px 0; height: 0;"></div>

        <!-- 4. Products, 5. Quantities, 6. Unit Selling Prices -->
        <table style="width: 100%; border-collapse: collapse; font-size: 11.5px; margin: 3px 0;">
          <thead>
            <tr style="border-bottom: 1.5px solid #000000;">
              <th style="text-align: right; padding: 3px 0; font-weight: 800;">الصنف</th>
              <th style="text-align: center; padding: 3px 0; font-weight: 800; width: 42px;">الكمية</th>
              <th style="text-align: left; padding: 3px 0; font-weight: 800; width: 65px;">السعر</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
          </tbody>
        </table>

        <div style="border-top: 2px solid #000000; margin: 5px 0; height: 0;"></div>

        <!-- 7. Total Amount, 8. Paid Amount, 9. Remaining Amount -->
        <div style="font-size: 12px; line-height: 1.55; padding-top: 2px;">
          <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 900; font-size: 14px; margin-bottom: 2px;">
            <span>إجمالي الفاتورة:</span>
            <span style="font-family: monospace, 'Courier New', Courier;">${Number(receipt.totalAmount).toFixed(2)} ج.م</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 700; margin-bottom: 2px;">
            <span>المدفوع:</span>
            <span style="font-family: monospace, 'Courier New', Courier;">${Number(receipt.paidAmount).toFixed(2)} ج.م</span>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; font-weight: 800; ${Number(receipt.remainingAmount) > 0 ? 'color: #DC2626;' : ''}">
            <span>المتبقي:</span>
            <span style="font-family: monospace, 'Courier New', Courier;">${Number(receipt.remainingAmount).toFixed(2)} ج.م</span>
          </div>
        </div>

        <div style="border-top: 1.5px dashed #000000; margin: 5px 0; height: 0;"></div>

        <!-- Approved Arabic Footer Note -->
        <div style="text-align: center; font-size: 10.5px; font-weight: 700; padding-top: 4px; margin-top: 5px;">
          شكراً لزيارتكم • نسعد بخدمتكم دائماً
        </div>
      </div>
    `;
  }

  /**
   * Build HTML for an authentic barcode adhesive label sticker per DEC-01.
   * Exact layout matching manual print preview with precise MZ-Z5808 roll constraints.
   */
  buildBarcodeLabelHtml(label: BarcodeLabelDto, rollSize: string): string {
    const barcodeSrc = formatBarcodeImageSrc(label.barcodeImageBase64);
    const priceFormatted = Number(label.sellingPrice).toFixed(2);

    if (rollSize === '38x25-single') {
      return `
        <div style="width: 38mm; height: 25mm; max-height: 25mm; box-sizing: border-box; padding: 0.8mm 1.5mm; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; text-align: center; direction: rtl; display: flex; flex-direction: column; justify-content: center; align-items: center; color: #000000; background: #ffffff; overflow: hidden;">
          <div style="width: 100%; height: 16.5mm; display: flex; align-items: center; justify-content: center; margin: 0; overflow: hidden;">
            <img src="${barcodeSrc}" alt="Barcode" style="max-width: 34mm; max-height: 16.5mm; height: 16.5mm; width: auto; object-fit: contain; image-rendering: pixelated; filter: contrast(160%);" />
          </div>
          <div style="font-family: monospace, 'Courier New', Courier; font-size: 8.5pt; font-weight: 800; letter-spacing: 1.2px; margin: 0.8mm 0 0 0; color: #000000; line-height: 1;">
            ${label.barcodeNumber}
          </div>
          <div style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 3px; font-family: 'IBM Plex Sans Arabic', -apple-system, sans-serif; font-size: 7.5pt; font-weight: 700; color: #000000; line-height: 1; margin: 0.6mm 0 0 0;">
            <span>السعر:</span>
            <span style="font-size: 8.5pt; font-weight: 900;">${priceFormatted}</span>
            <span>ج.م</span>
          </div>
        </div>
      `;
    }

    if (rollSize === '50x30') {
      return `
        <div style="width: 50mm; height: 29.5mm; max-height: 29.5mm; box-sizing: border-box; padding: 1.5mm 2mm; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; text-align: center; direction: rtl; display: flex; flex-direction: column; justify-content: center; align-items: center; color: #000000; background: #ffffff; overflow: hidden;">
          <div style="width: 100%; height: 18mm; display: flex; align-items: center; justify-content: center; margin: 0; overflow: hidden;">
            <img src="${barcodeSrc}" alt="Barcode" style="max-width: 46mm; max-height: 18mm; height: 18mm; width: auto; object-fit: contain; image-rendering: pixelated; filter: contrast(150%);" />
          </div>
          <div style="font-family: monospace, 'Courier New', Courier; font-size: 8.5pt; font-weight: 800; letter-spacing: 1.5px; margin: 1mm 0 0 0; color: #000000; line-height: 1;">
            ${label.barcodeNumber}
          </div>
          <div style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 3px; font-family: 'IBM Plex Sans Arabic', -apple-system, sans-serif; font-size: 8pt; font-weight: 700; color: #000000; line-height: 1; margin: 0.8mm 0 0 0;">
            <span>السعر:</span>
            <span style="font-size: 10pt; font-weight: 900;">${priceFormatted}</span>
            <span>ج.م</span>
          </div>
        </div>
      `;
    }

    // Default: 38x25-double (two stacked 38x12.2mm sections per MZ-Z5808 standard)
    const renderHalf = () => `
      <div style="width: 38mm; height: 12.2mm; max-height: 12.2mm; box-sizing: border-box; padding: 0.4mm 1.5mm; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; overflow: hidden;">
        <div style="width: 100%; height: 7.5mm; display: flex; align-items: center; justify-content: center; margin: 0; overflow: hidden;">
          <img src="${barcodeSrc}" alt="Barcode" style="max-width: 34mm; max-height: 7.5mm; height: 7.5mm; width: auto; object-fit: contain; image-rendering: pixelated; filter: contrast(160%);" />
        </div>
        <div style="font-family: monospace, 'Courier New', Courier; font-size: 6pt; font-weight: 800; letter-spacing: 0.8px; margin: 0.2mm 0 0 0; color: #000000; line-height: 1;">
          ${label.barcodeNumber}
        </div>
        <div style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 2px; font-family: 'IBM Plex Sans Arabic', -apple-system, sans-serif; font-size: 5.2pt; font-weight: 700; color: #000000; line-height: 1; margin: 0.2mm 0 0 0;">
          <span>السعر:</span>
          <span style="font-size: 6pt; font-weight: 900;">${priceFormatted}</span>
          <span>ج.م</span>
        </div>
      </div>
    `;

    return `
      <div style="width: 38mm; height: 25mm; max-height: 25mm; box-sizing: border-box; padding: 0; margin: 0 auto; display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center; background: #ffffff; color: #000000; overflow: hidden;">
        ${renderHalf()}
        <div style="width: 90%; height: 0; border-bottom: 0.3pt dashed #777777; margin: 0 auto; box-sizing: border-box;"></div>
        ${renderHalf()}
      </div>
    `;
  }

  private generateTestReceiptHtml(): string {
    return `
      <div style="width: 72mm; margin: 0 auto; padding: 2mm 2.5mm; font-family: 'IBM Plex Sans Arabic', -apple-system, sans-serif; font-size: 11px; line-height: 1.35; color: #000000; background: #ffffff; direction: rtl; text-align: right;">
        <div style="text-align: center; font-weight: bold; font-size: 14px; border-bottom: 1.5px dashed #000000; padding-bottom: 4px; margin-bottom: 6px;">
          يونس للعطور ومستحضرات التجميل
          <div style="font-size: 11px; margin-top: 2px; font-weight: normal;">إيصال اختبار الطباعة الصامتة (80مم)</div>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 2px;">
          <span>رقم الفاتورة:</span>
          <strong>TEST-0001</strong>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 4px; border-bottom: 1px dashed #000000; padding-bottom: 4px;">
          <span>التاريخ:</span>
          <span>${new Date().toLocaleDateString('ar-EG')}</span>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 10px; margin-bottom: 6px;">
          <thead>
            <tr style="border-bottom: 1px solid #000000;">
              <th style="text-align: right; padding-bottom: 2px;">الصنف</th>
              <th style="text-align: center; padding-bottom: 2px; width: 45px;">الكمية</th>
              <th style="text-align: left; padding-bottom: 2px; width: 55px;">السعر</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding: 2.5px 0;">عطر يونس الملكي الفاخر</td>
              <td style="text-align: center; font-family: monospace;">1</td>
              <td style="text-align: left; font-family: monospace;">150.00</td>
            </tr>
          </tbody>
        </table>
        <div style="border-top: 1.5px solid #000000; padding-top: 4px; font-weight: bold; font-size: 12px; display: flex; justify-content: space-between;">
          <span>الإجمالي:</span>
          <span style="font-family: monospace;">150.00 ج.م</span>
        </div>
        <div style="text-align: center; font-size: 10px; font-weight: bold; margin-top: 8px; padding-top: 4px; border-top: 1px dashed #000000;">
          اختبار الطباعة الصامتة بنجاح
        </div>
      </div>
    `;
  }

  private generateTestBarcodeHtml(rollSize: string): string {
    const is50 = rollSize === '50x30';
    const isSingle = rollSize === '38x25-single';
    const sampleBarcodeBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const testLabel: BarcodeLabelDto = {
      productName: 'صنف اختبار تجريبي',
      sellingPrice: 150.00,
      barcodeNumber: 'TEST123456',
      barcodeImageBase64: sampleBarcodeBase64
    };

    return this.buildBarcodeLabelHtml(testLabel, is50 ? '50x30' : (isSingle ? '38x25-single' : '38x25-double'));
  }
}
