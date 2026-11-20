import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ManualBarcodeModalComponent } from './manual-barcode-modal.component';
import { ProductsService } from '../../core/services/products.service';
import { BarcodeScannerService } from '../../core/services/barcode-scanner.service';
import { ToastService } from '../../core/services/toast.service';
import { BarcodeDto } from '../../core/models/product.models';

describe('ManualBarcodeModalComponent', () => {
  let component: ManualBarcodeModalComponent;
  let fixture: ComponentFixture<ManualBarcodeModalComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;
  let scannedBarcodeSubject: Subject<string>;

  const mockBarcodeResponse: BarcodeDto = {
    productId: 10,
    barcodeNumber: '012345678905',
    barcodeFormat: 'UPC_A',
    barcodeImageBase64: 'data:image/png;base64,sample',
    isNewlyAssigned: true,
    barcodeSource: 'Manual'
  };

  beforeEach(async () => {
    scannedBarcodeSubject = new Subject<string>();
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['registerManualBarcode']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    const barcodeScannerMock = {
      scannedBarcode$: scannedBarcodeSubject.asObservable()
    };

    await TestBed.configureTestingModule({
      imports: [ManualBarcodeModalComponent],
      providers: [
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: BarcodeScannerService, useValue: barcodeScannerMock },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ManualBarcodeModalComponent);
    component = fixture.componentInstance;
  });

  it('should create successfully', () => {
    expect(component).toBeTruthy();
  });

  it('should validate empty barcode and display validation message', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();

    component.barcodeNumber.set('');
    component.onSubmit();

    expect(component.errorMessage()).toBe('يرجى مسح أو إدخال رقم الباركود أولاً.');
    expect(productsServiceSpy.registerManualBarcode).not.toHaveBeenCalled();
  });

  it('should warn when registering same barcode currently active on product', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 10);
    fixture.componentRef.setInput('currentBarcode', '012345678905');
    fixture.detectChanges();

    component.barcodeNumber.set('012345678905');
    component.onSubmit();

    expect(component.isSameBarcodeWarning()).toBeTrue();
    expect(productsServiceSpy.registerManualBarcode).not.toHaveBeenCalled();
  });

  it('should register manual barcode with leading zero preserved and emit barcodeRegistered', () => {
    productsServiceSpy.registerManualBarcode.and.returnValue(of(mockBarcodeResponse));
    spyOn(component.barcodeRegistered, 'emit');
    spyOn(component.closed, 'emit');

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();

    component.barcodeNumber.set('012345678905');
    component.replacementReason.set('باركود المصنع الدولي');
    component.onSubmit();

    expect(productsServiceSpy.registerManualBarcode).toHaveBeenCalledWith(10, {
      barcodeNumber: '012345678905',
      replacementReason: 'باركود المصنع الدولي'
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.barcodeRegistered.emit).toHaveBeenCalledWith(mockBarcodeResponse);
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should handle conflict error when barcode is registered to another product', () => {
    const errorResponse = {
      status: 409,
      parsedError: {
        detail: 'تعذر تسجيل الباركود: الرمز مسجل بالفعل لمنتج آخر: عطر ميس ديور (معرف #5).'
      }
    };
    productsServiceSpy.registerManualBarcode.and.returnValue(throwError(() => errorResponse));

    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();

    component.barcodeNumber.set('012345678905');
    component.onSubmit();

    expect(component.errorMessage()).toContain('مسجل بالفعل لمنتج آخر');
    expect(component.isSubmitting()).toBeFalse();
  });

  it('should auto-submit when hardware barcode scanner emits while modal is open', fakeAsync(() => {
    productsServiceSpy.registerManualBarcode.and.returnValue(of(mockBarcodeResponse));
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 10);
    fixture.detectChanges();

    scannedBarcodeSubject.next('012345678905');
    tick();

    expect(component.barcodeNumber()).toBe('012345678905');
    expect(productsServiceSpy.registerManualBarcode).toHaveBeenCalledWith(10, {
      barcodeNumber: '012345678905',
      replacementReason: null
    });
  }));

  describe('Mobile Camera Barcode Scanner for Manual Barcode Input', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('productId', 10);
      fixture.componentRef.setInput('productName', 'عطر يونس مسك الهيل');
      fixture.detectChanges();
    });

    it('should render camera button with md:hidden next to the manual barcode input field', () => {
      const cameraBtn = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      expect(cameraBtn).toBeTruthy();
      expect(cameraBtn.classList.contains('md:hidden')).toBeTrue();
      expect(cameraBtn.getAttribute('title')).toContain('مسح الباركود بكاميرا الهاتف');
      expect(cameraBtn.getAttribute('aria-label')).toContain('مسح الباركود بكاميرا الهاتف');
    });

    it('should disable camera button while form submission is in progress', () => {
      component.isSubmitting.set(true);
      fixture.detectChanges();

      const cameraBtn = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      expect(cameraBtn.disabled).toBeTrue();
    });

    it('should open camera scanner modal when camera button is clicked', () => {
      expect(component.isCameraScannerOpen()).toBeFalse();
      expect(fixture.nativeElement.querySelector('app-camera-barcode-scanner-modal')).toBeNull();

      const cameraBtn = fixture.nativeElement.querySelector('.camera-scanner-btn') as HTMLButtonElement;
      cameraBtn.click();
      fixture.detectChanges();

      expect(component.isCameraScannerOpen()).toBeTrue();
      expect(fixture.nativeElement.querySelector('app-camera-barcode-scanner-modal')).toBeTruthy();
    });

    it('should close camera scanner on closeCameraScanner() without changing existing barcode', () => {
      component.barcodeNumber.set('123456');
      component.openCameraScanner();
      fixture.detectChanges();

      expect(component.isCameraScannerOpen()).toBeTrue();

      component.closeCameraScanner();
      fixture.detectChanges();

      expect(component.isCameraScannerOpen()).toBeFalse();
      expect(component.barcodeNumber()).toBe('123456');
      expect(fixture.nativeElement.querySelector('app-camera-barcode-scanner-modal')).toBeNull();
    });

    it('should populate scanned barcode preserving leading zeros, close camera, and NOT auto-submit', fakeAsync(() => {
      component.openCameraScanner();
      fixture.detectChanges();
      expect(component.isCameraScannerOpen()).toBeTrue();

      // Scanned barcode with leading zeros (e.g., UPC-A starting with 00)
      component.onCameraBarcodeDetected('001234567890');
      tick(160);
      fixture.detectChanges();

      // Camera modal closed
      expect(component.isCameraScannerOpen()).toBeFalse();
      // Scanned value populated into input signal as exact string
      expect(component.barcodeNumber()).toBe('001234567890');
      // Critical requirement: strictly do NOT auto-submit so user can review/edit
      expect(productsServiceSpy.registerManualBarcode).not.toHaveBeenCalled();
      expect(component.errorMessage()).toBeNull();
      expect(component.isSameBarcodeWarning()).toBeFalse();
    }));

    it('should allow user to manually edit scanned barcode before submitting', () => {
      productsServiceSpy.registerManualBarcode.and.returnValue(of(mockBarcodeResponse));

      // Scan barcode
      component.onCameraBarcodeDetected('001234567890');
      expect(component.barcodeNumber()).toBe('001234567890');

      // User manually edits the barcode
      component.barcodeNumber.set('001234567891');
      component.onSubmit();

      expect(productsServiceSpy.registerManualBarcode).toHaveBeenCalledWith(10, {
        barcodeNumber: '001234567891',
        replacementReason: null
      });
    });

    it('should validate duplicate barcode when user submits scanned barcode registered to another product', () => {
      const errorResponse = {
        status: 409,
        parsedError: {
          detail: 'تعذر تسجيل الباركود: الرمز مسجل بالفعل لمنتج آخر: عطر ميس ديور (معرف #5).'
        }
      };
      productsServiceSpy.registerManualBarcode.and.returnValue(throwError(() => errorResponse));

      // Scan barcode
      component.onCameraBarcodeDetected('001234567890');
      expect(component.barcodeNumber()).toBe('001234567890');

      // Submit
      component.onSubmit();

      expect(component.errorMessage()).toContain('مسجل بالفعل لمنتج آخر');
      expect(component.isSubmitting()).toBeFalse();
    });
  });
});
