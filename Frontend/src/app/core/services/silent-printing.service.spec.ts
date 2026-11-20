import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { SilentPrintingService } from './silent-printing.service';
import { QzTrayService } from './qz-tray.service';
import { PrinterDiscoveryService } from './printer-discovery.service';
import { PrintingConfigurationService } from './printing-configuration.service';
import { SimpleSalesReceiptDto } from '../models/pos.models';
import { BarcodeLabelDto } from '../models/product.models';
import * as qz from 'qz-tray';

describe('SilentPrintingService (Phases 03, 05, 06 Printing)', () => {
  let service: SilentPrintingService;
  let mockQzTrayService: {
    connect: jasmine.Spy;
    getQz: jasmine.Spy;
  };
  let mockDiscoveryService: {
    isVirtualPrinterName: jasmine.Spy;
    isPrinterAvailable: jasmine.Spy;
    printers: ReturnType<typeof signal<any[]>>;
    refreshPrinters: jasmine.Spy;
  };
  let mockConfigService: {
    receiptPrinterName: ReturnType<typeof signal<string>>;
    barcodePrinterName: ReturnType<typeof signal<string>>;
    receiptPaperWidthMm: ReturnType<typeof signal<number>>;
    barcodeRollSize: ReturnType<typeof signal<string>>;
  };

  const sampleReceipt: SimpleSalesReceiptDto = {
    storeName: 'يونس للعطور ومستحضرات التجميل',
    invoiceNumber: 'INV-20261117-001',
    dateTimeLocal: '17/11/2026 01:00',
    items: [
      { productName: 'مسك الطهارة 100مل', quantity: 2, unitSellingPrice: 300 }
    ],
    totalAmount: 600,
    paidAmount: 600,
    remainingAmount: 0
  };

  const sampleBarcode: BarcodeLabelDto = {
    productName: 'مسك الطهارة 100مل',
    sellingPrice: 300,
    barcodeNumber: '20261117001',
    barcodeImageBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  };

  beforeEach(() => {
    mockQzTrayService = {
      connect: jasmine.createSpy('connect').and.returnValue(Promise.resolve(true)),
      getQz: jasmine.createSpy('getQz').and.returnValue(qz)
    };

    mockDiscoveryService = {
      isVirtualPrinterName: jasmine.createSpy('isVirtualPrinterName').and.callFake((name: string) =>
        name.toLowerCase().includes('pdf')
      ),
      isPrinterAvailable: jasmine.createSpy('isPrinterAvailable').and.returnValue(true),
      printers: signal([
        { name: 'الفاتوره', isVirtual: false },
        { name: 'Barcode', isVirtual: false },
        { name: 'Microsoft Print to PDF', isVirtual: true }
      ]),
      refreshPrinters: jasmine.createSpy('refreshPrinters').and.returnValue(Promise.resolve([]))
    };

    mockConfigService = {
      receiptPrinterName: signal('الفاتوره'),
      barcodePrinterName: signal('Barcode'),
      receiptPaperWidthMm: signal(80),
      barcodeRollSize: signal('38x25-double')
    };

    TestBed.configureTestingModule({
      providers: [
        SilentPrintingService,
        { provide: QzTrayService, useValue: mockQzTrayService },
        { provide: PrinterDiscoveryService, useValue: mockDiscoveryService },
        { provide: PrintingConfigurationService, useValue: mockConfigService }
      ]
    });

    service = TestBed.inject(SilentPrintingService);
  });

  afterEach(() => {
    jasmine.getEnv().allowRespy(true);
  });

  it('should successfully submit a test receipt print job to QZ Tray', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'الفاتوره', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    const printSpy = spyOn(qz, 'print').and.returnValue(Promise.resolve());

    const result = await service.testPrintReceipt('الفاتوره', 80, 1);

    expect(result.success).toBeTrue();
    expect(result.state).toBe('SUBMITTED');
    expect(result.printerName).toBe('الفاتوره');
    expect(result.messageAr).toContain('تم إرسال مهمة الاختبار بنجاح إلى طابور الطباعة');
    expect(qz.configs.create).toHaveBeenCalledWith('الفاتوره', jasmine.objectContaining({
      copies: 1,
      size: jasmine.objectContaining({ width: 72 }),
      units: 'mm'
    }));
    expect(printSpy).toHaveBeenCalledWith(mockConfig as any, [
      jasmine.objectContaining({
        type: 'pixel',
        format: 'image',
        flavor: 'base64'
      })
    ]);
  });

  it('should reject test receipt print when printer name is empty', async () => {
    const result = await service.testPrintReceipt('', 80, 1);
    expect(result.success).toBeFalse();
    expect(result.messageAr).toBe('لم يتم تحديد طابعة الفواتير لإجراء الاختبار');
    expect(mockQzTrayService.connect).not.toHaveBeenCalled();
  });

  it('should reject test receipt print when QZ Tray fails to connect', async () => {
    mockQzTrayService.connect.and.returnValue(Promise.resolve(false));

    const result = await service.testPrintReceipt('الفاتوره', 80, 1);
    expect(result.success).toBeFalse();
    expect(result.messageAr).toContain('خدمة الطباعة غير متصلة');
  });

  it('should handle QZ Tray print rejection gracefully for test receipt', async () => {
    spyOn(qz.configs, 'create').and.returnValue({} as any);
    spyOn(qz, 'print').and.returnValue(Promise.reject(new Error('Printer paper out')));

    const result = await service.testPrintReceipt('الفاتوره', 80, 1);
    expect(result.success).toBeFalse();
    expect(result.messageAr).toContain('فشل إرسال مهمة اختبار الفاتورة');
    expect(result.error).toContain('Printer paper out');
  });

  it('should successfully submit a test barcode label print job to QZ Tray', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    const printSpy = spyOn(qz, 'print').and.returnValue(Promise.resolve());

    const result = await service.testPrintBarcode('Barcode', '38x25-double', 2);

    expect(result.success).toBeTrue();
    expect(result.state).toBe('SUBMITTED');
    expect(result.printerName).toBe('Barcode');
    expect(result.messageAr).toContain('تم إرسال ملصق الاختبار بنجاح إلى طابور الطباعة');
    expect(qz.configs.create).toHaveBeenCalledWith('Barcode', jasmine.objectContaining({
      copies: 2,
      size: { width: 38, height: 25 },
      units: 'mm'
    }));
    expect(printSpy).toHaveBeenCalledWith(mockConfig as any, [
      jasmine.objectContaining({
        type: 'pixel',
        format: 'image',
        flavor: 'base64'
      })
    ]);
  });

  it('should format 50x30 dimensions when 50x30 rollSize is selected for barcode test', async () => {
    spyOn(qz.configs, 'create').and.returnValue({} as any);
    spyOn(qz, 'print').and.returnValue(Promise.resolve());

    await service.testPrintBarcode('Barcode', '50x30', 1);

    expect(qz.configs.create).toHaveBeenCalledWith('Barcode', jasmine.objectContaining({
      size: { width: 50, height: 30 }
    }));
  });

  it('should badge message as virtual printer when printing to Microsoft Print to PDF', async () => {
    spyOn(qz.configs, 'create').and.returnValue({} as any);
    spyOn(qz, 'print').and.returnValue(Promise.resolve());

    const result = await service.testPrintReceipt('Microsoft Print to PDF', 80, 1);
    expect(result.success).toBeTrue();
    expect(result.messageAr).toContain('الطابعة الافتراضية');
  });

  it('should print actual thermal receipt silently using configured printer', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'الفاتوره', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    const printSpy = spyOn(qz, 'print').and.returnValue(Promise.resolve());

    const result = await service.printThermalReceipt(sampleReceipt);

    expect(result.success).toBeTrue();
    expect(result.state).toBe('SUBMITTED');
    expect(result.printerName).toBe('الفاتوره');
    expect(result.messageAr).toContain('تم إرسال الفاتورة (INV-20261117-001) بنجاح');
    expect(qz.configs.create).toHaveBeenCalledWith('الفاتوره', jasmine.objectContaining({
      size: jasmine.objectContaining({ width: 72 }),
      units: 'mm',
      jobName: 'Receipt-INV-20261117-001'
    }));
    expect(printSpy).toHaveBeenCalledWith(mockConfig as any, [
      jasmine.objectContaining({
        type: 'pixel',
        format: 'image',
        flavor: 'base64'
      })
    ]);
  });

  it('should print actual barcode labels silently using configured printer', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    const printSpy = spyOn(qz, 'print').and.returnValue(Promise.resolve());

    const result = await service.printBarcodeLabels(sampleBarcode, { copies: 5 });

    expect(result.success).toBeTrue();
    expect(result.state).toBe('SUBMITTED');
    expect(result.printerName).toBe('Barcode');
    expect(result.messageAr).toContain('تم إرسال 5 ملصق باركود بنجاح');
    expect(qz.configs.create).toHaveBeenCalledWith('Barcode', jasmine.objectContaining({
      copies: 5,
      size: { width: 38, height: 25 },
      jobName: 'Barcode-20261117001'
    }));
    expect(printSpy).toHaveBeenCalledWith(mockConfig as any, [
      jasmine.objectContaining({
        type: 'pixel',
        format: 'image',
        flavor: 'base64'
      })
    ]);
  });

  it('should prevent concurrent duplicate receipt print job submissions for the same invoice', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'الفاتوره', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.callFake(() => new Promise(resolve => setTimeout(resolve, 50)));

    const firstPromise = service.printThermalReceipt(sampleReceipt);
    const secondPromise = service.printThermalReceipt(sampleReceipt);

    const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise]);

    expect(firstResult.success).toBeTrue();
    expect(secondResult.success).toBeFalse();
    expect(secondResult.messageAr).toContain('بالفعل إلى الطابعة');
  });

  it('should prevent concurrent duplicate barcode print job submissions for the same barcode', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.callFake(() => new Promise(resolve => setTimeout(resolve, 50)));

    const firstPromise = service.printBarcodeLabels(sampleBarcode, { copies: 2 });
    const secondPromise = service.printBarcodeLabels(sampleBarcode, { copies: 2 });

    const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise]);

    expect(firstResult.success).toBeTrue();
    expect(secondResult.success).toBeFalse();
    expect(secondResult.messageAr).toContain('بالفعل إلى الطابعة');
  });

  it('should fail pre-print validation when configured printer does not exist in spooler', async () => {
    mockDiscoveryService.isPrinterAvailable.and.returnValue(false);
    mockDiscoveryService.printers.set([]);
    spyOn(qz.printers, 'find').and.returnValue(Promise.resolve([]));

    const result = await service.printThermalReceipt(sampleReceipt);

    expect(result.success).toBeFalse();
    expect(result.state).toBe('PRINTER_NOT_FOUND');
    expect(result.messageAr).toContain('غير مثبتة أو تم حذفها/تغيير اسمها');
  });

  it('should reject receipt print when receipt payload has no items', async () => {
    const emptyItemsReceipt: SimpleSalesReceiptDto = {
      ...sampleReceipt,
      items: []
    };

    const result = await service.printThermalReceipt(emptyItemsReceipt);

    expect(result.success).toBeFalse();
    expect(result.state).toBe('FAILED');
    expect(result.messageAr).toContain('لا يمكن طباعة فاتورة فارغة بدون أصناف');
  });

  it('should reject receipt print when invoiceNumber is empty', async () => {
    const emptyNumberReceipt: SimpleSalesReceiptDto = {
      ...sampleReceipt,
      invoiceNumber: ''
    };

    const result = await service.printThermalReceipt(emptyNumberReceipt);

    expect(result.success).toBeFalse();
    expect(result.state).toBe('FAILED');
    expect(result.messageAr).toContain('رقم الفاتورة مفقود أو غير صالح');
  });

  it('should reject receipt print when copy count is invalid (e.g. 0 or greater than 10)', async () => {
    const result = await service.printThermalReceipt(sampleReceipt, { copies: 15 });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('FAILED');
    expect(result.messageAr).toContain('عدد النسخ المطلوب غير صالح');
  });

  it('should map paper-out error to PAPER_OUT state with dedicated Arabic message', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'الفاتوره', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.returnValue(Promise.reject(new Error('Printer paper out error')));

    const result = await service.printThermalReceipt(sampleReceipt);

    expect(result.success).toBeFalse();
    expect(result.state).toBe('PAPER_OUT');
    expect(result.messageAr).toContain('نفد الورق من طابعة الفواتير');
  });

  it('should map paused printer error to PRINTER_PAUSED state with dedicated Arabic message', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'الفاتوره', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.returnValue(Promise.reject(new Error('Printer is currently paused by admin')));

    const result = await service.printThermalReceipt(sampleReceipt);

    expect(result.success).toBeFalse();
    expect(result.state).toBe('PRINTER_PAUSED');
    expect(result.messageAr).toContain('متوقفة مؤقتًا في نظام التشغيل');
  });

  it('should map offline printer error to PRINTER_OFFLINE state with dedicated Arabic message', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'الفاتوره', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.returnValue(Promise.reject(new Error('Printer is offline')));

    const result = await service.printThermalReceipt(sampleReceipt);

    expect(result.success).toBeFalse();
    expect(result.state).toBe('PRINTER_OFFLINE');
    expect(result.messageAr).toContain('غير متصلة (Offline)');
  });

  it('should handle QZ Tray disconnected during barcode printing and release state to IDLE', async () => {
    mockQzTrayService.connect.and.returnValue(Promise.resolve(false));

    const result = await service.printBarcodeLabels(sampleBarcode, { copies: 2 });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('DISCONNECTED');
    expect(result.messageAr).toContain('خدمة الطباعة غير متصلة');
    expect(service.activePrintStage()).toBe('IDLE');
  });

  it('should handle unavailable barcode printer during pre-print check and release state to IDLE', async () => {
    mockDiscoveryService.isPrinterAvailable.and.returnValue(false);
    mockDiscoveryService.printers.set([]);
    spyOn(qz.printers, 'find').and.returnValue(Promise.resolve([]));

    const result = await service.printBarcodeLabels(sampleBarcode, { copies: 2 });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('PRINTER_NOT_FOUND');
    expect(result.messageAr).toContain('غير مثبتة أو تم حذفها/تغيير اسمها');
    expect(service.activePrintStage()).toBe('IDLE');
  });

  it('should map barcode print rejection to FAILED state and release state to IDLE', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.returnValue(Promise.reject(new Error('Device communication failure')));

    const result = await service.printBarcodeLabels(sampleBarcode, { copies: 2 });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('FAILED');
    expect(result.messageAr).toContain('فشل إرسال ملصقات الباركود');
    expect(service.activePrintStage()).toBe('IDLE');
  });

  it('should map barcode print timeout to TIMEOUT state with spooler warning and release state to IDLE', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.returnValue(Promise.reject(new Error('Operation timeout')));

    const result = await service.printBarcodeLabels(sampleBarcode, { copies: 5 });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('TIMEOUT');
    expect(result.messageAr).toContain('تعذر تأكيد استلام الطابعة لأمر الطباعة في الوقت المحدد');
    expect(result.messageAr).toContain('تجنب طباعة ملصقات مكررة');
    expect(service.activePrintStage()).toBe('IDLE');
  });

  it('should fail gracefully and release state to IDLE when barcode image rasterization fails', async () => {
    spyOn(service as any, 'rasterizeHtmlToImage').and.returnValue(Promise.resolve({ base64Data: '', heightMm: 0 }));

    const result = await service.printBarcodeLabels(sampleBarcode, { copies: 1 });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('FAILED');
    expect(result.messageAr).toContain('فشل تجهيز صورة ملصق الباركود');
    expect(service.activePrintStage()).toBe('IDLE');
  });

  it('should leverage barcode raster cache for multiple prints of the exact same label', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.returnValue(Promise.resolve());
    const rasterSpy = spyOn(service as any, 'rasterizeHtmlToImage').and.returnValue(
      Promise.resolve({ base64Data: 'CACHED_BASE64_DATA', heightMm: 25 })
    );

    // Call 1: Populates cache
    const result1 = await service.printBarcodeLabels(sampleBarcode, { copies: 5 });
    expect(result1.success).toBeTrue();
    expect(rasterSpy).toHaveBeenCalledTimes(1);

    // Call 2: Uses cache directly without calling rasterizeHtmlToImage again
    const result2 = await service.printBarcodeLabels(sampleBarcode, { copies: 10 });
    expect(result2.success).toBeTrue();
    expect(rasterSpy).toHaveBeenCalledTimes(1); // Still 1!
  });

  it('should reject silent barcode label printing when a virtual printer (Microsoft Print to PDF) is selected', async () => {
    mockDiscoveryService.isVirtualPrinterName.and.callFake((name: string) => name.toLowerCase().includes('pdf'));
    mockDiscoveryService.isPrinterAvailable.and.returnValue(true);

    const result = await service.printBarcodeLabels(sampleBarcode, {
      printerName: 'Microsoft Print to PDF',
      copies: 2
    });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('FAILED');
    expect(result.messageAr).toContain('هي طابعة ملفات افتراضية ولا تدعم الطباعة الحرارية المباشرة للملصقات');
  });

  it('should cancel barcode label print job cleanly when AbortSignal is triggered', async () => {
    const abortController = new AbortController();
    abortController.abort(); // already aborted

    const result = await service.printBarcodeLabels(sampleBarcode, {
      copies: 2,
      signal: abortController.signal
    });

    expect(result.success).toBeFalse();
    expect(result.state).toBe('CANCELLED');
    expect(result.messageAr).toContain('تم إلغاء عملية الطباعة');
  });

  it('should generate a comprehensive cache key with barcode, price, rollSize, dimensions, and product name', () => {
    const key = service.getBarcodeCacheKey(sampleBarcode, '38x25-double', 38, 25);
    expect(key).toBe('v2_20261117001_300_38x25-double_38x25_dpi203_مسك الطهارة 100مل');
  });

  it('should prevent two different products from colliding on the same physical printer via activePrinterLocks', async () => {
    const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
    spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
    spyOn(qz, 'print').and.callFake(() => new Promise(resolve => setTimeout(resolve, 60)));

    const productA: BarcodeLabelDto = {
      ...sampleBarcode,
      barcodeNumber: 'PROD_AAA_111',
      productName: 'منتج أ'
    };

    const productB: BarcodeLabelDto = {
      ...sampleBarcode,
      barcodeNumber: 'PROD_BBB_222',
      productName: 'منتج ب'
    };

    const promiseA = service.printBarcodeLabels(productA, { copies: 2, printerName: 'Barcode' });
    const promiseB = service.printBarcodeLabels(productB, { copies: 2, printerName: 'Barcode' });

    const [resA, resB] = await Promise.all([promiseA, promiseB]);

    expect(resA.success).toBeTrue();
    expect(resB.success).toBeFalse();
    expect(resB.messageAr).toContain('مشغولة حالياً بتنفيذ أمر طباعة آخر');

    // After job A finishes, the printer lock is released and printer is free
    const promiseC = await service.printBarcodeLabels(productB, { copies: 2, printerName: 'Barcode' });
    expect(promiseC.success).toBeTrue();
  });

  [1, 6, 50, 100].forEach((copiesCount) => {
    it(`should configure QZ Tray with exact copy count (${copiesCount}) and single pixel image payload`, async () => {
      const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
      const createSpy = spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
      const printSpy = spyOn(qz, 'print').and.returnValue(Promise.resolve());
      spyOn(service as any, 'rasterizeHtmlToImage').and.returnValue(
        Promise.resolve({ base64Data: 'TEST_BASE64', heightMm: 25 })
      );

      const result = await service.printBarcodeLabels(sampleBarcode, {
        rollSize: '38x25-double',
        copies: copiesCount,
        printerName: 'Barcode'
      });

      expect(result.success).toBeTrue();
      expect(createSpy).toHaveBeenCalledWith('Barcode', jasmine.objectContaining({
        copies: copiesCount,
        size: { width: 38, height: 25 }
      }));
      expect(printSpy).toHaveBeenCalledWith(mockConfig as any, jasmine.arrayWithExactContents([
        jasmine.objectContaining({
          type: 'pixel',
          format: 'image',
          flavor: 'base64',
          data: 'TEST_BASE64'
        })
      ]));
    });
  });

  it('should preserve long Arabic product names in the cache key without truncation or corruption', () => {
    const longNameLabel: BarcodeLabelDto = {
      productName: 'عطر يونس الملكي الفاخر بخلاصة دهن العود الكمبودي المعتق وزيت الصندل النقي والمسك الأبيض 100مل',
      sellingPrice: 1250.50,
      barcodeNumber: '6224001234567',
      barcodeImageBase64: 'TEST'
    };

    const key = service.getBarcodeCacheKey(longNameLabel, '50x30', 50, 30);
    expect(key).toContain('عطر يونس الملكي الفاخر بخلاصة دهن العود الكمبودي المعتق');
    expect(key).toContain('6224001234567');
    expect(key).toContain('1250.5');
  });

  describe('Decisive qz.print() Timeout & Non-Cancellable Job Concurrency Invariant', () => {
    it('CRITICAL: must preserve printer lock during ambiguous qz.print timeout and only release when native promise settles', async () => {
      // 1. Arrange: qz.print returns a Promise that remains PENDING
      let resolveNativePrint!: () => void;
      const pendingNativePrintPromise = new Promise<void>((resolve) => {
        resolveNativePrint = resolve;
      });

      const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
      spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
      const printSpy = spyOn(qz, 'print').and.returnValue(pendingNativePrintPromise);

      const productA: BarcodeLabelDto = {
        ...sampleBarcode,
        barcodeNumber: 'PROD_AAA_TIMEOUT_TEST',
        productName: 'منتج أ - اختبار المهلة'
      };

      const productB: BarcodeLabelDto = {
        ...sampleBarcode,
        barcodeNumber: 'PROD_BBB_SECOND_JOB',
        productName: 'منتج ب - أمر طباعة لاحق'
      };

      // 2. Act: Send first print job with a 50ms timeout to trigger timeout expiration
      // executeWithTimeout will reject with TimeoutError, but the underlying pendingNativePrintPromise remains pending!
      const job1Promise = service.printBarcodeLabels(productA, {
        printerName: 'Barcode',
        copies: 3,
        timeoutMs: 50
      });

      const result1 = await job1Promise;

      // Step 2 Verification: Timeout has occurred for the caller
      expect(result1.success).toBeFalse();
      expect(result1.state).toBe('TIMEOUT');
      expect(result1.messageAr).toContain('تعذر تأكيد استلام الطابعة لأمر الطباعة في الوقت المحدد');
      expect(result1.messageAr).toContain('تجنب طباعة ملصقات مكررة');

      // Invariant Verification: Promise.race was NOT treated as cancellation of the underlying native print job!
      // The printer lock is STILL PROTECTED and held in an 'Uncertain / Pending' state
      expect(service.isPrinterLocked('Barcode')).toBeTrue();
      expect(service.isPrinterPendingNative('Barcode')).toBeTrue();
      expect(service.activePrintStage()).toBe('TIMEOUT');

      // 3. Act: After timeout, attempt to send a second print job (productB) to the SAME printer
      const result2 = await service.printBarcodeLabels(productB, {
        printerName: 'Barcode',
        copies: 2
      });

      // 4. Verification: Second job is strictly REJECTED and printer lock is STILL protected
      expect(result2.success).toBeFalse();
      expect(result2.state).toBe('TIMEOUT');
      expect(result2.messageAr).toContain('مشغولة بأمر طباعة معلق');
      expect(result2.messageAr).toContain('تجنب ازدواجية الطباعة');

      // Printer lock remains firmly held
      expect(service.isPrinterLocked('Barcode')).toBeTrue();
      expect(service.isPrinterPendingNative('Barcode')).toBeTrue();
      expect(printSpy).toHaveBeenCalledTimes(1); // qz.print was NEVER called for the second job!

      // 5. Act: Original underlying native promise finally settles in Windows Spooler / QZ Tray
      resolveNativePrint();

      // Allow promise microtasks and settlement handler to execute
      await new Promise(resolve => setTimeout(resolve, 20));

      // Step 5 Verification: System transitions to the correct final settled state
      expect(service.isPrinterPendingNative('Barcode')).toBeFalse();
      expect(service.isPrinterLocked('Barcode')).toBeFalse();
      expect(service.activePrintStage()).toBe('IDLE');

      const settledStatus = service.getPrinterSettledStatus('Barcode');
      expect(settledStatus).not.toBeNull();
      expect(settledStatus?.success).toBeTrue();
      expect(settledStatus?.state).toBe('SUBMITTED');

      // 6. Act & Verification: The lock is now released, and a subsequent new job can be successfully sent
      // For this new job, qz.print resolves immediately
      printSpy.and.returnValue(Promise.resolve());

      const result3 = await service.printBarcodeLabels(productB, {
        printerName: 'Barcode',
        copies: 2
      });

      expect(result3.success).toBeTrue();
      expect(result3.state).toBe('SUBMITTED');
      expect(result3.printerName).toBe('Barcode');
      expect(result3.messageAr).toContain('تم إرسال 2 ملصق باركود بنجاح إلى طابور الطباعة (Barcode)');
      expect(service.isPrinterLocked('Barcode')).toBeFalse();
      expect(printSpy).toHaveBeenCalledTimes(2);
    });

    it('CRITICAL: must preserve printer lock during ambiguous timeout and release lock when native promise rejects', async () => {
      let rejectNativePrint!: (err: any) => void;
      const pendingNativePrintPromise = new Promise<void>((_, reject) => {
        rejectNativePrint = reject;
      });

      const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
      spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
      const printSpy = spyOn(qz, 'print').and.returnValue(pendingNativePrintPromise);

      const productA: BarcodeLabelDto = {
        ...sampleBarcode,
        barcodeNumber: 'PROD_TIMEOUT_FAIL',
        productName: 'منتج فشل متأخر'
      };

      const productB: BarcodeLabelDto = {
        ...sampleBarcode,
        barcodeNumber: 'PROD_SUBSEQUENT',
        productName: 'منتج لاحق'
      };

      // Trigger timeout
      const result1 = await service.printBarcodeLabels(productA, {
        printerName: 'Barcode',
        timeoutMs: 50
      });
      expect(result1.state).toBe('TIMEOUT');
      expect(service.isPrinterLocked('Barcode')).toBeTrue();

      // Reject second job while native job is still pending
      const result2 = await service.printBarcodeLabels(productB, { printerName: 'Barcode' });
      expect(result2.success).toBeFalse();
      expect(result2.messageAr).toContain('مشغولة بأمر طباعة معلق');

      // Native job in Windows spooler rejects with spooler error
      rejectNativePrint(new Error('Windows Print Spooler rejected raw bytes'));
      await new Promise(resolve => setTimeout(resolve, 20));

      // Lock is released and system returns to IDLE
      expect(service.isPrinterLocked('Barcode')).toBeFalse();
      expect(service.isPrinterPendingNative('Barcode')).toBeFalse();
      expect(service.activePrintStage()).toBe('IDLE');

      const settled = service.getPrinterSettledStatus('Barcode');
      expect(settled?.success).toBeFalse();
      expect(settled?.state).toBe('FAILED');

      // Subsequent job can now be submitted
      printSpy.and.returnValue(Promise.resolve());
      const result3 = await service.printBarcodeLabels(productB, { printerName: 'Barcode' });
      expect(result3.success).toBeTrue();
      expect(result3.state).toBe('SUBMITTED');
    });

    it('SECURITY & INTEGRITY: must NEVER release Printer Lock while rawPrintPromise is still Pending, regardless of elapsed time', async () => {
      // 1. Arrange: raw native promise remains permanently unsettled
      const pendingNativePrintPromise = new Promise<void>(() => {}); // Never settles
      const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
      spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
      spyOn(qz, 'print').and.returnValue(pendingNativePrintPromise);

      // 2. Act: Dispatch print job with a 40ms timeout
      const result1 = await service.printBarcodeLabels(sampleBarcode, {
        printerName: 'Barcode',
        timeoutMs: 40
      });

      // 3. Verification: Client-side timeout has fired
      expect(result1.success).toBeFalse();
      expect(result1.state).toBe('TIMEOUT');

      // Crucial Security Rule: Elapsed time is NEVER treated as evidence of print completion
      expect(service.isPrinterLocked('Barcode')).toBeTrue();
      expect(service.isPrinterPendingNative('Barcode')).toBeTrue();

      // Simulate passage of additional time (e.g. waiting another 100ms)
      await new Promise(resolve => setTimeout(resolve, 100));

      // Lock MUST remain firmly protected indefinitely until the native OS spooler promise actually settles
      expect(service.isPrinterLocked('Barcode')).toBeTrue();
      expect(service.isPrinterPendingNative('Barcode')).toBeTrue();
      expect(service.activePrintStage()).toBe('TIMEOUT');
    });

    it('SECURITY & INTEGRITY: must block any subsequent cashier print jobs while the original native job is unsettled', async () => {
      let resolveNativePrint!: () => void;
      const pendingNativePrintPromise = new Promise<void>((resolve) => {
        resolveNativePrint = resolve;
      });

      const mockConfig = { reconfigure: jasmine.createSpy('reconfigure'), printer: 'Barcode', options: {} };
      spyOn(qz.configs, 'create').and.returnValue(mockConfig as any);
      const printSpy = spyOn(qz, 'print').and.returnValue(pendingNativePrintPromise);

      // Initial job times out
      const result1 = await service.printBarcodeLabels(sampleBarcode, {
        printerName: 'Barcode',
        timeoutMs: 40
      });
      expect(result1.state).toBe('TIMEOUT');

      // Cashier attempts repeated clicks to re-submit
      const attempt2 = await service.printBarcodeLabels(sampleBarcode, { printerName: 'Barcode' });
      const attempt3 = await service.printBarcodeLabels(sampleBarcode, { printerName: 'Barcode' });
      const attempt4 = await service.printBarcodeLabels(sampleBarcode, { printerName: 'Barcode' });

      expect(attempt2.success).toBeFalse();
      expect(attempt2.messageAr).toContain('مشغولة بأمر طباعة معلق');
      expect(attempt3.success).toBeFalse();
      expect(attempt3.messageAr).toContain('مشغولة بأمر طباعة معلق');
      expect(attempt4.success).toBeFalse();
      expect(attempt4.messageAr).toContain('مشغولة بأمر طباعة معلق');

      // Native qz.print was called EXACTLY ONCE; no duplicate jobs were dispatched to Windows Spooler
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Now resolve native print (Windows Spooler finished job)
      resolveNativePrint();
      await new Promise(resolve => setTimeout(resolve, 20));

      // Now and only now can a subsequent job proceed
      printSpy.and.returnValue(Promise.resolve());
      const attemptAfterSettlement = await service.printBarcodeLabels(sampleBarcode, { printerName: 'Barcode' });
      expect(attemptAfterSettlement.success).toBeTrue();
      expect(printSpy).toHaveBeenCalledTimes(2);
    });

    it('SECURITY & INTEGRITY: eliminates any forceRelease backdoor, strictly binding lock release to native promise settlement', () => {
      // Verify that no forceReleasePrinterLock method exists on the service instance
      expect((service as any).forceReleasePrinterLock).toBeUndefined();
    });
  });
});
