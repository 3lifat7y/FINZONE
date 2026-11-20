import { TestBed } from '@angular/core/testing';
import { ThermalPrinterService } from './thermal-printer.service';
import { SimpleSalesReceiptDto } from '../models/pos.models';

describe('ThermalPrinterService (Peripherals: 80mm Receipt & 38x25mm Label)', () => {
  let service: ThermalPrinterService;

  const mockReceipt: SimpleSalesReceiptDto = {
    storeName: 'يونس للعطور ومستحضرات التجميل',
    invoiceNumber: 'INV-20261106-0001',
    dateTimeLocal: '2026-11-06 14:30:00',
    items: [
      {
        productName: 'عطر يونس مسك',
        quantity: 2,
        unitSellingPrice: 450.0
      }
    ],
    totalAmount: 900.0,
    paidAmount: 900.0,
    remainingAmount: 0.0
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ThermalPrinterService]
    });
    service = TestBed.inject(ThermalPrinterService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should generate thermal receipt HTML strictly conforming to Decision 07 (9 approved fields)', () => {
    const html = service.generateReceiptHtml(mockReceipt);

    // 1. Store Name
    expect(html).toContain('يونس للعطور ومستحضرات التجميل');
    // 2. Invoice Number
    expect(html).toContain('INV-20261106-0001');
    // 3. Cairo Date/Time
    expect(html).toContain('2026-11-06 14:30:00');
    // 4. Items Table
    expect(html).toContain('عطر يونس مسك');
    expect(html).toContain('450.00');
    expect(html).toContain('900.00');
    // 5. Total Amount
    expect(html).toContain('الإجمالي الكلي:');
    // 6. Paid Amount
    expect(html).toContain('المدفوع:');
    // 7. Remaining Amount
    expect(html).toContain('المتبقي الآجل:');
    // 8. Thank-you footer
    expect(html).toContain('شكراً لزيارتكم');

    // Forbidden Fields (MUST NOT exist per DEC-07)
    expect(html).not.toContain('الكاشير:');
    expect(html).not.toContain('اسم العميل:');
    expect(html).not.toContain('ضريبة');
    expect(html).not.toContain('VAT');
  });

  it('should generate 38x25mm adhesive label HTML strictly conforming to Decision 01 (Selling Price) and Redesigned Readability', () => {
    const labelPayload = {
      productName: 'عطر يونس روز',
      barcodeNumber: '622000000001',
      sellingPrice: 850.0
    };

    const htmlDouble = service.generateLabelHtml(labelPayload, 'double');

    // 1. Barcode Number
    expect(htmlDouble).toContain('*622000000001*');
    expect(htmlDouble).toContain('622000000001');
    // 2. Selling Price strictly displayed
    expect(htmlDouble).toContain('850.00 ج.م');

    // Forbidden fields (MUST NOT exist: Product Name, Store Name, Supplier, Purchase Price)
    expect(htmlDouble).not.toContain('عطر يونس روز');
    expect(htmlDouble).not.toContain('يونس للعطور');
    expect(htmlDouble).not.toContain('سعر الشراء');
    expect(htmlDouble).not.toContain('المورد');
    expect(htmlDouble).not.toContain('تكلفة');

    // Single label layout verification
    const htmlSingle = service.generateLabelHtml(labelPayload, 'single');
    expect(htmlSingle).toContain('*622000000001*');
    expect(htmlSingle).toContain('622000000001');
    expect(htmlSingle).toContain('850.00 ج.م');
    expect(htmlSingle).not.toContain('عطر يونس روز');
  });

  it('should safely execute print job with isolated iframe', () => {
    spyOn(document.body, 'appendChild').and.callThrough();

    const result = service.printThermalReceipt(mockReceipt);
    expect(result).toBeTrue();
    expect(document.body.appendChild).toHaveBeenCalled();
  });
});
