import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BarcodeLabelPrintModalComponent } from './barcode-label-print-modal.component';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { PrintManagerService } from '../../core/services/print-manager.service';
import { BarcodeLabelDto } from '../../core/models/product.models';

describe('BarcodeLabelPrintModalComponent (Native Thermal Label Printing)', () => {
  let component: BarcodeLabelPrintModalComponent;
  let fixture: ComponentFixture<BarcodeLabelPrintModalComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let printManagerSpy: jasmine.SpyObj<PrintManagerService>;

  const mockLabel: BarcodeLabelDto = {
    productName: 'عطر رويال عود فاخر 100مل',
    sellingPrice: 850,
    barcodeImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    barcodeNumber: '100001'
  };

  beforeEach(async () => {
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['getBarcodeLabel']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError', 'showWarning']);
    printManagerSpy = jasmine.createSpyObj('PrintManagerService', ['printBarcodeLabels']);

    productsServiceSpy.getBarcodeLabel.and.returnValue(of(mockLabel));

    await TestBed.configureTestingModule({
      imports: [BarcodeLabelPrintModalComponent],
      providers: [
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        { provide: PrintManagerService, useValue: printManagerSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BarcodeLabelPrintModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component with 10 default copies and 38x25-double layout', () => {
    expect(component).toBeTruthy();
    expect(component.copies()).toBe(10);
    expect(component.selectedRollSize).toBe('38x25-double');
  });

  it('should fetch and display label data when isOpen is true and productId is provided', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    fixture.detectChanges();

    expect(productsServiceSpy.getBarcodeLabel).toHaveBeenCalledWith(1);
    expect(component.labelData()).toEqual(mockLabel);
    expect(component.error()).toBeNull();
  });

  it('should render on-screen preview with strictly Barcode, Code 128 number, and Selling Price (DEC-01)', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('100001');
    expect(element.textContent).toContain('850.00');

    // DEC-01: Product name is omitted from physical sticker
    const previewContainer = element.querySelector('#thermal-label-preview');
    expect(previewContainer).toBeTruthy();
    expect(previewContainer?.textContent).not.toContain('عطر رويال عود فاخر 100مل');
  });

  it('should populate isolated print container with the exact number of requested copies for double layout', () => {
    component.labelData.set(mockLabel);
    component.copies.set(3);
    component.selectedRollSize = '38x25-double';
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const printContainer = element.querySelector('#barcode-isolated-print-container');
    expect(printContainer).toBeTruthy();
    expect(printContainer?.classList.contains('print-roll-38x25-double')).toBeTrue();

    const pages = printContainer?.querySelectorAll('.thermal-label-page');
    expect(pages?.length).toBe(3);

    pages?.forEach((page) => {
      const topHalf = page.querySelector('.top-half');
      const bottomHalf = page.querySelector('.bottom-half');
      expect(topHalf).toBeTruthy();
      expect(bottomHalf).toBeTruthy();

      expect(topHalf?.querySelector('.label-print-barcode-num')?.textContent).toContain('100001');
      expect(topHalf?.querySelector('.label-print-price-val')?.textContent).toContain('850.00');

      expect(bottomHalf?.querySelector('.label-print-barcode-num')?.textContent).toContain('100001');
      expect(bottomHalf?.querySelector('.label-print-price-val')?.textContent).toContain('850.00');
    });
  });

  it('should populate isolated print container for single layout (38x25-single)', () => {
    component.labelData.set(mockLabel);
    component.copies.set(2);
    component.selectedRollSize = '38x25-single';
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const printContainer = element.querySelector('#barcode-isolated-print-container');
    expect(printContainer).toBeTruthy();
    expect(printContainer?.classList.contains('print-roll-38x25-single')).toBeTrue();

    const pages = printContainer?.querySelectorAll('.thermal-label-page');
    expect(pages?.length).toBe(2);

    pages?.forEach((page) => {
      expect(page.classList.contains('label-single')).toBeTrue();
      expect(page.querySelector('.label-print-barcode-num')?.textContent).toContain('100001');
      expect(page.querySelector('.label-print-price-val')?.textContent).toContain('850.00');
    });
  });

  it('should respect selected label dimensions (50x30 wide roll)', () => {
    component.labelData.set(mockLabel);
    component.copies.set(2);
    component.selectedRollSize = '50x30';
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const printContainer = element.querySelector('#barcode-isolated-print-container');
    expect(printContainer?.classList.contains('print-roll-50x30')).toBeTrue();
  });

  it('should adjust copy counts within 1 and 100 bounds and support quick presets', () => {
    component.copies.set(10);

    component.incrementCopies();
    expect(component.copies()).toBe(11);

    component.decrementCopies();
    expect(component.copies()).toBe(10);

    component.setPresetCopies(50);
    expect(component.copies()).toBe(50);

    // Test bounds
    component.onCopiesChange(150);
    expect(component.copies()).toBe(100);

    component.onCopiesChange(-5);
    expect(component.copies()).toBe(1);
  });

  it('should invoke PrintManagerService.printBarcodeLabels on printLabels()', (done) => {
    component.labelData.set(mockLabel);
    component.copies.set(20);
    component.selectedRollSize = '38x25-double';

    component.printLabels();

    expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith('تم تجهيز أمر طباعة 20 ملصق حراري');
    setTimeout(() => {
      expect(printManagerSpy.printBarcodeLabels).toHaveBeenCalledWith('38x25-double', jasmine.any(Function));
      done();
    }, 50);
  });

  it('should invoke PrintManagerService.printBarcodeLabels on manualBrowserPrint()', (done) => {
    component.labelData.set(mockLabel);
    component.copies.set(15);
    component.selectedRollSize = '50x30';

    component.manualBrowserPrint();

    setTimeout(() => {
      expect(printManagerSpy.printBarcodeLabels).toHaveBeenCalledWith('50x30', jasmine.any(Function));
      done();
    }, 50);
  });

  it('should emit closed event on onClose', () => {
    spyOn(component.closed, 'emit');
    component.onClose();
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should enable fashion garment tag options when label attributes contain fashion sizes and colors', () => {
    const fashionLabel: BarcodeLabelDto = {
      ...mockLabel,
      attributesJson: JSON.stringify({
        styleCode: 'POLO26',
        availableSizes: ['M', 'L'],
        availableColors: [{ name: 'أسود', hex: '#111827' }],
        variants: [
          { size: 'M', color: 'أسود', sku: 'POLO26-M-1118' },
          { size: 'L', color: 'أسود', sku: 'POLO26-L-1118' }
        ]
      })
    };
    productsServiceSpy.getBarcodeLabel.and.returnValue(of(fashionLabel));

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="fashion-tag-selector"]')).toBeTruthy();
    expect(component.includeGarmentTag()).toBeTrue();
    expect(component.garmentVariantSku()).toBe('POLO26-M-1118');
    expect(el.textContent).toContain('المقاس: M | اللون: أسود');
  });
});
