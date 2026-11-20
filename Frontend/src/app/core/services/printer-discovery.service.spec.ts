import { TestBed } from '@angular/core/testing';
import { PrinterDiscoveryService } from './printer-discovery.service';
import { QzTrayService } from './qz-tray.service';
import * as qz from 'qz-tray';

describe('PrinterDiscoveryService (Phase 02 Printer Discovery)', () => {
  let service: PrinterDiscoveryService;
  let qzTrayServiceSpy: jasmine.SpyObj<QzTrayService>;

  beforeEach(() => {
    qzTrayServiceSpy = jasmine.createSpyObj<QzTrayService>('QzTrayService', ['connect', 'getQz']);
    qzTrayServiceSpy.connect.and.returnValue(Promise.resolve(true));
    qzTrayServiceSpy.getQz.and.returnValue(qz);

    TestBed.configureTestingModule({
      providers: [
        PrinterDiscoveryService,
        { provide: QzTrayService, useValue: qzTrayServiceSpy }
      ]
    });

    service = TestBed.inject(PrinterDiscoveryService);
  });

  afterEach(() => {
    jasmine.getEnv().allowRespy(true);
  });

  it('should be created with initial empty printers state', () => {
    expect(service).toBeTruthy();
    expect(service.printers()).toEqual([]);
    expect(service.hasPrinters()).toBeFalse();
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toBeNull();
  });

  it('should discover one printer correctly', async () => {
    spyOn(qz.printers, 'find').and.returnValue(Promise.resolve(['الفاتوره']));
    spyOn(qz.printers, 'getDefault').and.returnValue(Promise.resolve('الفاتوره'));

    const result = await service.discoverPrinters();

    expect(result.length).toBe(1);
    expect(result[0].name).toBe('الفاتوره');
    expect(result[0].isDefault).toBeTrue();
    expect(result[0].isVirtual).toBeFalse();
    expect(result[0].suggestedRole).toBe('receipt');
    expect(service.hasPrinters()).toBeTrue();
    expect(service.allPrinterNames()).toEqual(['الفاتوره']);
  });

  it('should discover multiple printers and categorize receipt, barcode, and virtual roles', async () => {
    const mockPrinters = [
      'الفاتوره',
      'Barcode',
      'Microsoft Print to PDF',
      'PDF-XChange Lite',
      'Generic Office Printer'
    ];
    spyOn(qz.printers, 'find').and.returnValue(Promise.resolve(mockPrinters));
    spyOn(qz.printers, 'getDefault').and.returnValue(Promise.resolve('Microsoft Print to PDF'));

    const result = await service.discoverPrinters();

    expect(result.length).toBe(5);

    // 1. Receipt Printer (الفاتوره)
    const receiptPrinter = result.find(p => p.name === 'الفاتوره');
    expect(receiptPrinter).toBeDefined();
    expect(receiptPrinter?.suggestedRole).toBe('receipt');
    expect(receiptPrinter?.isVirtual).toBeFalse();

    // 2. Barcode Printer (Barcode)
    const barcodePrinter = result.find(p => p.name === 'Barcode');
    expect(barcodePrinter).toBeDefined();
    expect(barcodePrinter?.suggestedRole).toBe('barcode');
    expect(barcodePrinter?.isVirtual).toBeFalse();

    // 3. Virtual Printer (Microsoft Print to PDF)
    const pdfPrinter = result.find(p => p.name === 'Microsoft Print to PDF');
    expect(pdfPrinter).toBeDefined();
    expect(pdfPrinter?.isVirtual).toBeTrue();
    expect(pdfPrinter?.suggestedRole).toBe('virtual');
    expect(pdfPrinter?.isDefault).toBeTrue();

    // Computed lists
    expect(service.virtualPrinters().length).toBe(2); // PDF and PDF-XChange
    expect(service.receiptPrinterCandidates().some(p => p.name === 'الفاتوره')).toBeTrue();
    expect(service.barcodePrinterCandidates().some(p => p.name === 'Barcode')).toBeTrue();
    expect(service.receiptPrinterCandidates().some(p => p.isVirtual)).toBeFalse();
    expect(service.barcodePrinterCandidates().some(p => p.isVirtual)).toBeFalse();
  });

  it('should handle empty printer lists and set error message', async () => {
    spyOn(qz.printers, 'find').and.returnValue(Promise.resolve([]));

    const result = await service.discoverPrinters();

    expect(result.length).toBe(0);
    expect(service.hasPrinters()).toBeFalse();
    expect(service.error()).toBe('لا توجد أي طابعات مثبتة على هذا الجهاز');
  });

  it('should handle discovery when QZ Tray connect fails', async () => {
    qzTrayServiceSpy.connect.and.returnValue(Promise.resolve(false));

    const result = await service.discoverPrinters();

    expect(result.length).toBe(0);
    expect(service.error()).toContain('تعذر الاتصال ببرنامج QZ Tray');
  });

  it('should handle discovery timeout gracefully and clear loading state', async () => {
    spyOn(qz.printers, 'find').and.returnValue(
      new Promise((_, reject) => setTimeout(() => reject(new Error('Discovery timeout')), 10))
    );

    const result = await service.discoverPrinters();

    expect(result.length).toBe(0);
    expect(service.isLoading()).toBeFalse();
    expect(service.error()).toContain('Discovery timeout');
  });

  it('should force refresh printer list when refreshPrinters is called', async () => {
    const findSpy = spyOn(qz.printers, 'find').and.returnValues(
      Promise.resolve(['Printer A']),
      Promise.resolve(['Printer A', 'Printer B'])
    );
    spyOn(qz.printers, 'getDefault').and.returnValue(Promise.resolve('Printer A'));

    // First call caches Printer A
    const firstCall = await service.discoverPrinters();
    expect(firstCall.length).toBe(1);

    // Call without forceRefresh should use cache
    const cachedCall = await service.discoverPrinters(false);
    expect(cachedCall.length).toBe(1);
    expect(findSpy).toHaveBeenCalledTimes(1);

    // Call refreshPrinters() forces new discovery
    const refreshCall = await service.refreshPrinters();
    expect(refreshCall.length).toBe(2);
    expect(findSpy).toHaveBeenCalledTimes(2);
  });

  it('should detect when a printer is removed or renamed during validation', async () => {
    spyOn(qz.printers, 'find').and.returnValue(Promise.resolve(['الفاتوره', 'Microsoft Print to PDF']));
    await service.discoverPrinters();

    // Valid installed printer
    const validResult = service.validatePrinter('الفاتوره', 'receipt');
    expect(validResult.valid).toBeTrue();
    expect(validResult.isVirtual).toBeFalse();

    // Removed or renamed printer (e.g. old name "Old_Receipt_Printer")
    const removedResult = service.validatePrinter('Old_Receipt_Printer', 'receipt');
    expect(removedResult.valid).toBeFalse();
    expect(removedResult.messageAr).toContain('غير مثبتة أو تم حذفها/تغيير اسمها');

    // Missing selection
    const emptyResult = service.validatePrinter(null, 'barcode');
    expect(emptyResult.valid).toBeFalse();
    expect(emptyResult.messageAr).toBe('لم يتم تحديد طابعة الباركود');
  });

  it('should clearly identify virtual printers in validation without presenting them as physical thermal printers', async () => {
    spyOn(qz.printers, 'find').and.returnValue(Promise.resolve(['Microsoft Print to PDF']));
    await service.discoverPrinters();

    const valResult = service.validatePrinter('Microsoft Print to PDF', 'receipt');
    expect(valResult.valid).toBeTrue();
    expect(valResult.isVirtual).toBeTrue();
    expect(valResult.messageAr).toContain('مخصصة للاختبار والتطوير البرمجي فقط');
  });

  it('should correctly classify printer names and virtual status', () => {
    expect(service.isVirtualPrinterName('Microsoft Print to PDF')).toBeTrue();
    expect(service.isVirtualPrinterName('OneNote (Desktop)')).toBeTrue();
    expect(service.isVirtualPrinterName('PDF-XChange Lite')).toBeTrue();
    expect(service.isVirtualPrinterName('Xprinter XP-80')).toBeFalse();
    expect(service.isVirtualPrinterName('الفاتوره')).toBeFalse();
    expect(service.isVirtualPrinterName('Barcode')).toBeFalse();

    expect(service.classifyPrinterRole('الفاتوره', false)).toBe('receipt');
    expect(service.classifyPrinterRole('XP-80C Thermal Receipt', false)).toBe('receipt');
    expect(service.classifyPrinterRole('Barcode Printer EML', false)).toBe('barcode');
    expect(service.classifyPrinterRole('طابعة ملصقات الباركود', false)).toBe('barcode');
    expect(service.classifyPrinterRole('Microsoft Print to PDF', true)).toBe('virtual');
  });
});
