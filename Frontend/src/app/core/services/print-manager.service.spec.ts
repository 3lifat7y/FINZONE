import { TestBed } from '@angular/core/testing';
import { PrintManagerService } from './print-manager.service';

describe('PrintManagerService (Universal Native Printing Service)', () => {
  let service: PrintManagerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PrintManagerService]
    });
    service = TestBed.inject(PrintManagerService);
  });

  afterEach(() => {
    // Clean up any remaining print styles or body classes
    const styleEl = document.getElementById('unes-active-print-page-style');
    if (styleEl && document.head.contains(styleEl)) {
      document.head.removeChild(styleEl);
    }
    document.body.className = '';
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('measureElementHeightMm', () => {
    it('should return safe fallback of 200mm if element does not exist', () => {
      const height = service.measureElementHeightMm('non-existent-element-xyz', 72);
      expect(height).toBe(200);
    });

    it('should measure rendered element height with minimum safety floor of 25mm', () => {
      const testEl = document.createElement('div');
      testEl.id = 'test-measure-el';
      testEl.textContent = 'Receipt Line 1';
      document.body.appendChild(testEl);

      const height = service.measureElementHeightMm('test-measure-el', 72);
      expect(height).toBeGreaterThanOrEqual(25);

      document.body.removeChild(testEl);
    });
  });

  describe('printDocument lifecycle and CSS @page injection', () => {
    it('should inject @page style, add body isolation class, invoke window.print(), and clean up on afterprint', () => {
      const printSpy = spyOn(window, 'print');
      let afterPrintTriggered = false;

      service.printDocument({
        documentType: 'thermal-receipt',
        pageCss: '@page { size: 72mm 150mm; margin: 0; }',
        onAfterPrint: () => {
          afterPrintTriggered = true;
        }
      });

      expect(printSpy).toHaveBeenCalled();
      expect(document.body.classList.contains('printing-thermal-receipt')).toBeTrue();

      const styleEl = document.getElementById('unes-active-print-page-style');
      expect(styleEl).toBeTruthy();
      expect(styleEl?.textContent).toContain('72mm 150mm');

      // Dispatch afterprint event
      window.dispatchEvent(new Event('afterprint'));

      expect(document.body.classList.contains('printing-thermal-receipt')).toBeFalse();
      expect(document.getElementById('unes-active-print-page-style')).toBeNull();
      expect(afterPrintTriggered).toBeTrue();
    });
  });

  describe('specific document print helpers', () => {
    it('should print thermal receipts with 72mm width and thermal-receipt body class', () => {
      const printSpy = spyOn(window, 'print');
      const testReceiptEl = document.createElement('div');
      testReceiptEl.id = 'test-receipt';
      document.body.appendChild(testReceiptEl);

      service.printThermalReceipt('test-receipt');

      expect(printSpy).toHaveBeenCalled();
      expect(document.body.classList.contains('printing-thermal-receipt')).toBeTrue();

      window.dispatchEvent(new Event('afterprint'));
      document.body.removeChild(testReceiptEl);
    });

    it('should print barcode labels with barcode-labels body class and specific roll dimensions', () => {
      const printSpy = spyOn(window, 'print');

      service.printBarcodeLabels('38x25-double');
      expect(printSpy).toHaveBeenCalled();
      expect(document.body.classList.contains('printing-barcode-labels')).toBeTrue();

      const styleEl = document.getElementById('unes-active-print-page-style');
      expect(styleEl?.textContent).toContain('38mm 25mm');

      window.dispatchEvent(new Event('afterprint'));
    });

    it('should print A4 sales reports with A4 portrait CSS and sales-history-report body class', () => {
      const printSpy = spyOn(window, 'print');

      service.printA4SalesReport();
      expect(printSpy).toHaveBeenCalled();
      expect(document.body.classList.contains('printing-sales-history-report')).toBeTrue();

      const styleEl = document.getElementById('unes-active-print-page-style');
      expect(styleEl?.textContent).toContain('A4 portrait');

      window.dispatchEvent(new Event('afterprint'));
    });

    it('should print daily reports with daily-report body class', () => {
      const printSpy = spyOn(window, 'print');
      const testReportEl = document.createElement('div');
      testReportEl.id = 'test-daily-report';
      document.body.appendChild(testReportEl);

      service.printDailyReport('test-daily-report');
      expect(printSpy).toHaveBeenCalled();
      expect(document.body.classList.contains('printing-daily-report')).toBeTrue();

      window.dispatchEvent(new Event('afterprint'));
      document.body.removeChild(testReportEl);
    });

    it('should print returns receipts with returns-receipt body class', () => {
      const printSpy = spyOn(window, 'print');
      const testReturnsEl = document.createElement('div');
      testReturnsEl.id = 'test-returns-receipt';
      document.body.appendChild(testReturnsEl);

      service.printReturnsReceipt('test-returns-receipt');
      expect(printSpy).toHaveBeenCalled();
      expect(document.body.classList.contains('printing-returns-receipt')).toBeTrue();

      window.dispatchEvent(new Event('afterprint'));
      document.body.removeChild(testReturnsEl);
    });
  });
});
