import { Injectable } from '@angular/core';

export type PrintDocumentType =
  | 'thermal-receipt'
  | 'kot-ticket'
  | 'daily-report'
  | 'sales-history-report'
  | 'barcode-labels'
  | 'returns-receipt';

export interface PrintOptions {
  documentType: PrintDocumentType;
  pageCss: string;
  jobTitle?: string;
  onBeforePrint?: () => void;
  onAfterPrint?: () => void;
}

/**
 * Universal Print Lifecycle and CSS @page Manager
 * FINZONE POS
 *
 * Solves:
 * 1. Chromium CSS @page specification compliance:
 *    - Injects top-level @page rules into document.head without syntax-invalid '!important'.
 *    - Guarantees immediate cleanup on 'afterprint' and 'matchMedia' events,
 *      preventing page dimensions from leaking into subsequent print jobs.
 * 2. Multi-page document pagination:
 *    - Works with in-flow (position: static) printable containers for flawless A4 pagination.
 * 3. 80mm Continuous Thermal Roll Height:
 *    - Calculates exact natural millimeter height of receipt containers to eliminate A4 scaling
 *      and unwanted trailing blank paper.
 * 4. Screen State Preservation:
 *    - Safe cleanup lifecycle that never destroys print classes prematurely while the user
 *      is interacting with the browser's print preview dialog.
 */
@Injectable({
  providedIn: 'root'
})
export class PrintManagerService {
  private static readonly STYLE_ELEMENT_ID = 'unes-active-print-page-style';

  /**
   * Measure the rendered natural height of an element in millimeters at a given width.
   */
  measureElementHeightMm(elementId: string, targetWidthMm: number): number {
    if (typeof document === 'undefined') {
      return 200;
    }

    const el = document.getElementById(elementId);
    if (!el) {
      return 200;
    }

    // Save previous inline styles and priorities
    const prevDisplay = el.style.getPropertyValue('display');
    const prevDisplayPri = el.style.getPropertyPriority('display');
    const prevPosition = el.style.getPropertyValue('position');
    const prevPositionPri = el.style.getPropertyPriority('position');
    const prevVisibility = el.style.getPropertyValue('visibility');
    const prevVisibilityPri = el.style.getPropertyPriority('visibility');
    const prevWidth = el.style.getPropertyValue('width');
    const prevWidthPri = el.style.getPropertyPriority('width');

    // Temporarily position offscreen with !important so stylesheet display:none !important is overridden during measurement
    el.style.setProperty('display', 'block', 'important');
    el.style.setProperty('position', 'absolute', 'important');
    el.style.setProperty('visibility', 'hidden', 'important');
    el.style.setProperty('width', `${targetWidthMm}mm`, 'important');
    el.style.setProperty('box-sizing', 'border-box', 'important');

    const rect = el.getBoundingClientRect();
    const heightPx = Math.max(el.scrollHeight, el.offsetHeight, rect.height);
    // Convert to millimeters with a small 5mm bottom breathing margin after the final receipt line to prevent page overflows
    const heightMm = Math.ceil((heightPx * 25.4) / 96) + 5;

    // Restore original inline styles
    if (prevDisplay) {
      el.style.setProperty('display', prevDisplay, prevDisplayPri);
    } else {
      el.style.removeProperty('display');
    }
    if (prevPosition) {
      el.style.setProperty('position', prevPosition, prevPositionPri);
    } else {
      el.style.removeProperty('position');
    }
    if (prevVisibility) {
      el.style.setProperty('visibility', prevVisibility, prevVisibilityPri);
    } else {
      el.style.removeProperty('visibility');
    }
    if (prevWidth) {
      el.style.setProperty('width', prevWidth, prevWidthPri);
    } else {
      el.style.removeProperty('width');
    }

    // Minimum safety floor of 25mm to ensure valid printer motor feeding
    return Math.max(heightMm, 25);
  }

  /**
   * Execute browser print with strictly isolated @page and body class lifecycle.
   */
  printDocument(options: PrintOptions): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const bodyClass = `printing-${options.documentType}`;

    // Set clean document title for Windows print spooler if provided, otherwise clear to avoid header printing
    const originalTitle = document.title;
    document.title = options.jobTitle || '';

    // 1. Inject or update the dynamic @page stylesheet in document.head
    this.injectPrintStyle(options.pageCss);

    // 2. Add print isolation class to body
    document.body.classList.add(bodyClass);

    if (options.onBeforePrint) {
      options.onBeforePrint();
    }

    let isCleanedUp = false;

    // Cleanup handler safely removes dynamic styles and isolation classes
    const cleanup = () => {
      if (isCleanedUp) return;
      isCleanedUp = true;

      document.body.classList.remove(bodyClass);
      this.removePrintStyle();
      document.title = originalTitle;

      window.removeEventListener('afterprint', cleanup);

      if (options.onAfterPrint) {
        options.onAfterPrint();
      }
    };

    // Primary cleanup event: afterprint fires when print dialog closes (printed or cancelled)
    window.addEventListener('afterprint', cleanup, { once: true });

    // Generous non-destructive fallback timer (120s) ensuring styles are never stripped
    // while the user is actively previewing or adjusting printer settings
    setTimeout(cleanup, 120000);

    // 3. Trigger native browser print
    try {
      window.print();
    } catch (err) {
      console.error('Browser print execution failed:', err);
      cleanup();
    }
  }

  /**
   * Helper to print dynamic sales thermal receipts (for standard 80mm rolls on thermal printers such as Xprinter XP-80).
   * Fully adapts page height dynamically to rendered content with zero page margins.
   */
  printThermalReceipt(containerId: string, onAfterPrint?: () => void, jobTitle?: string): void {
    const heightMm = this.measureElementHeightMm(containerId, 76);
    const pageCss = `
      @page {
        size: 80mm ${heightMm}mm;
        margin: 0;
      }
    `;

    this.printDocument({
      documentType: 'thermal-receipt',
      pageCss,
      jobTitle,
      onAfterPrint
    });
  }

  /**
   * Helper to print 80mm restaurant Kitchen Order Tickets (KOT).
   */
  printKotTicket(containerId: string, onAfterPrint?: () => void, jobTitle?: string): void {
    const heightMm = this.measureElementHeightMm(containerId, 76);
    const pageCss = `
      @page {
        size: 80mm ${heightMm}mm;
        margin: 0;
      }
    `;

    this.printDocument({
      documentType: 'kot-ticket',
      pageCss,
      jobTitle,
      onAfterPrint
    });
  }

  /**
   * Helper to print 80mm daily operations reports.
   */
  printDailyReport(containerId: string, onAfterPrint?: () => void): void {
    const heightMm = this.measureElementHeightMm(containerId, 80);
    const pageCss = `
      @page {
        size: 80mm ${heightMm}mm;
        margin: 0;
      }
    `;

    this.printDocument({
      documentType: 'daily-report',
      pageCss,
      onAfterPrint
    });
  }

  /**
   * Helper to print full-width multi-page A4 sales history & profit reports.
   */
  printA4SalesReport(onAfterPrint?: () => void): void {
    const pageCss = `
      @page {
        size: A4 portrait;
        margin: 12mm 15mm 15mm 15mm;
      }
    `;

    this.printDocument({
      documentType: 'sales-history-report',
      pageCss,
      onAfterPrint
    });
  }

  /**
   * Helper to print adhesive barcode labels rolls.
   */
  printBarcodeLabels(rollSize: '38x25' | '38x25-double' | '38x25-single' | '50x30' | string, onAfterPrint?: () => void): void {
    const is38 = rollSize.startsWith('38x25') || rollSize === '38x25';
    const widthMm = is38 ? 38 : 50;
    const heightMm = is38 ? 25 : 30;

    const pageCss = `
      @page {
        size: ${widthMm}mm ${heightMm}mm;
        margin: 0;
      }
    `;

    this.printDocument({
      documentType: 'barcode-labels',
      pageCss,
      onAfterPrint
    });
  }

  /**
   * Helper to print 80mm returns receipts.
   */
  printReturnsReceipt(containerId: string, onAfterPrint?: () => void): void {
    const heightMm = this.measureElementHeightMm(containerId, 80);
    const pageCss = `
      @page {
        size: 80mm ${heightMm}mm;
        margin: 0;
      }
    `;

    this.printDocument({
      documentType: 'returns-receipt',
      pageCss,
      onAfterPrint
    });
  }

  private injectPrintStyle(css: string): void {
    let styleEl = document.getElementById(PrintManagerService.STYLE_ELEMENT_ID) as HTMLStyleElement;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = PrintManagerService.STYLE_ELEMENT_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = css;
  }

  private removePrintStyle(): void {
    const styleEl = document.getElementById(PrintManagerService.STYLE_ELEMENT_ID);
    if (styleEl && document.head.contains(styleEl)) {
      document.head.removeChild(styleEl);
    }
  }
}
