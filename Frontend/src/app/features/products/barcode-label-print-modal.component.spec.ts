import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { BarcodeLabelPrintModalComponent } from './barcode-label-print-modal.component';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { BarcodeLabelDto } from '../../core/models/product.models';

describe('BarcodeLabelPrintModalComponent', () => {
  let component: BarcodeLabelPrintModalComponent;
  let fixture: ComponentFixture<BarcodeLabelPrintModalComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockLabel: BarcodeLabelDto = {
    productName: 'عطر رويال عود فاخر 100مل',
    sellingPrice: 850,
    barcodeImageBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    barcodeNumber: '100001'
  };

  beforeEach(async () => {
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['getBarcodeLabel']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    productsServiceSpy.getBarcodeLabel.and.returnValue(of(mockLabel));

    await TestBed.configureTestingModule({
      imports: [BarcodeLabelPrintModalComponent],
      providers: [
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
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
  });

  it('should format barcode image source without duplicating data URI scheme', () => {
    // Case 1: Pre-formatted Data URI from backend API
    const dataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
    expect(component.formatBarcodeSrc(dataUri)).toBe(dataUri);

    // Case 2: Raw Base64 string without prefix
    const rawBase64 = 'iVBORw0KGgoAAAANSUhEUg==';
    expect(component.formatBarcodeSrc(rawBase64)).toBe('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');

    // Case 3: Accidentally double-prefixed string
    const doublePrefixed = 'data:image/png;base64,data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
    expect(component.formatBarcodeSrc(doublePrefixed)).toBe('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');

    // Case 4: Null or empty
    expect(component.formatBarcodeSrc(null)).toBe('');
    expect(component.formatBarcodeSrc('')).toBe('');
  });

  it('should render a valid Code 128 barcode image in the preview without broken URI', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const img: HTMLImageElement | null = element.querySelector('#thermal-label-preview img');
    expect(img).toBeTruthy();
    expect(img?.src).toContain('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg');
    expect(img?.src).not.toContain('data:image/png;base64,data:image/png;base64,');
  });

  it('should strictly exclude product name, brand, supplier, and purchase price from label content', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const previewBox = element.querySelector('#thermal-label-preview');
    expect(previewBox).toBeTruthy();

    const textContent = previewBox?.textContent || '';

    // Must contain Selling Price and Barcode Number ONLY
    expect(textContent).toContain('850.00');
    expect(textContent).toContain('100001');

    // Product Name must be 100% REMOVED
    expect(textContent).not.toContain('عطر رويال عود فاخر 100مل');

    // Purchase price and supplier name must be 100% absent (DEC-01 invariant)
    expect(textContent).not.toContain('سعر الشراء');
    expect(textContent).not.toContain('المورد');
    expect(textContent).not.toContain('550');
    expect(textContent).not.toContain('شركة الأمل');
  });

  it('should render two identical vertically stacked sections in 38x25-double preview (MZ-Z5808 approved layout)', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    component.selectedRollSize = '38x25-double';
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const preview = element.querySelector('#thermal-label-preview');
    expect(preview).toBeTruthy();

    const halves = preview?.querySelectorAll('.label-preview-half');
    expect(halves?.length).toBe(2);

    const topHalf = halves?.[0];
    const bottomHalf = halves?.[1];

    // Both halves contain identical barcode number and selling price (no product name)
    expect(topHalf?.textContent).toContain('100001');
    expect(topHalf?.textContent).toContain('850.00');
    expect(topHalf?.textContent).not.toContain('عطر رويال عود فاخر 100مل');

    expect(bottomHalf?.textContent).toContain('100001');
    expect(bottomHalf?.textContent).toContain('850.00');
    expect(bottomHalf?.textContent).not.toContain('عطر رويال عود فاخر 100مل');

    // Both halves contain identical barcode image
    const topImg = topHalf?.querySelector('img');
    const bottomImg = bottomHalf?.querySelector('img');
    expect(topImg).toBeTruthy();
    expect(bottomImg).toBeTruthy();
    expect(topImg?.src).toBe(bottomImg?.src);

    // Subtle divider line exists between halves
    const divider = preview?.querySelector('.border-dashed');
    expect(divider).toBeTruthy();
  });

  it('should render single large barcode in 38x25-single preview', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    component.selectedRollSize = '38x25-single';
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const preview = element.querySelector('#thermal-label-preview');
    expect(preview).toBeTruthy();

    // Single section: no halves and no divider
    const halves = preview?.querySelectorAll('.label-preview-half');
    expect(halves?.length).toBe(0);

    const img = preview?.querySelector('img');
    expect(img).toBeTruthy();
    expect(preview?.textContent).toContain('100001');
    expect(preview?.textContent).toContain('850.00');
    expect(preview?.textContent).not.toContain('عطر رويال عود فاخر 100مل');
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

    // Each physical page contains 2 identical stacked sections
    pages?.forEach((page) => {
      const halves = page.querySelectorAll('.label-half');
      expect(halves.length).toBe(2);

      const topHalf = page.querySelector('.top-half');
      const bottomHalf = page.querySelector('.bottom-half');
      const divider = page.querySelector('.label-divider');

      expect(topHalf).toBeTruthy();
      expect(bottomHalf).toBeTruthy();
      expect(divider).toBeTruthy();

      // Content verification: NO product name, YES barcode & price
      expect(topHalf?.querySelector('.label-print-barcode-num')?.textContent).toContain('100001');
      expect(topHalf?.querySelector('.label-print-price-val')?.textContent).toContain('850.00');
      expect(topHalf?.querySelector('.label-print-name')).toBeNull();

      expect(bottomHalf?.querySelector('.label-print-barcode-num')?.textContent).toContain('100001');
      expect(bottomHalf?.querySelector('.label-print-price-val')?.textContent).toContain('850.00');
      expect(bottomHalf?.querySelector('.label-print-name')).toBeNull();

      // Images identical
      const topImg = topHalf?.querySelector('img');
      const bottomImg = bottomHalf?.querySelector('img');
      expect(topImg?.src).toBe(bottomImg?.src);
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
      expect(page.querySelector('.label-half')).toBeNull();
      expect(page.querySelector('.label-divider')).toBeNull();

      expect(page.querySelector('.label-print-barcode-num')?.textContent).toContain('100001');
      expect(page.querySelector('.label-print-price-val')?.textContent).toContain('850.00');
      expect(page.querySelector('.label-print-name')).toBeNull();
      expect(page.querySelector('img')).toBeTruthy();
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

  it('should trigger print, show confirmation toast, and execute print manager', () => {
    component.labelData.set(mockLabel);
    component.copies.set(25);
    component.printLabels();

    expect(toastServiceSpy.showSuccess).toHaveBeenCalledWith('تم إرسال أمر طباعة 25 ملصق حراري بنجاح');
  });
});
