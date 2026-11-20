import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { CameraBarcodeScannerModalComponent } from './camera-barcode-scanner-modal.component';
import {
  CameraBarcodeScannerService,
  CameraErrorInfo
} from '../../../core/services/camera-barcode-scanner.service';

describe('CameraBarcodeScannerModalComponent', () => {
  let component: CameraBarcodeScannerModalComponent;
  let fixture: ComponentFixture<CameraBarcodeScannerModalComponent>;
  let mockScannerService: jasmine.SpyObj<CameraBarcodeScannerService>;
  let mockStream: MediaStream;

  beforeEach(async () => {
    mockStream = typeof MediaStream !== 'undefined'
      ? new MediaStream()
      : ({ getTracks: () => [], getVideoTracks: () => [] } as unknown as MediaStream);

    mockScannerService = jasmine.createSpyObj('CameraBarcodeScannerService', [
      'requestCameraStream',
      'getVideoDevices',
      'startDetection',
      'stopActiveStream',
      'hasTorch',
      'isTorchOn',
      'toggleTorch'
    ]);

    mockScannerService.requestCameraStream.and.returnValue(Promise.resolve(mockStream));
    mockScannerService.getVideoDevices.and.returnValue(Promise.resolve([]));
    mockScannerService.startDetection.and.returnValue(Promise.resolve(() => {}));
    mockScannerService.hasTorch.and.returnValue(false);
    mockScannerService.isTorchOn.and.returnValue(false);

    await TestBed.configureTestingModule({
      imports: [CameraBarcodeScannerModalComponent],
      providers: [
        { provide: CameraBarcodeScannerService, useValue: mockScannerService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CameraBarcodeScannerModalComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    component.ngOnDestroy();
  });

  it('should create and initialize camera stream on ngOnInit', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mockScannerService.requestCameraStream).toHaveBeenCalled();
  });

  it('should display Arabic modal title and instructions', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('مسح باركود العطر بالكاميرا');
    expect(element.textContent).toContain('وجّه الكاميرا نحو باركود الصنف');
  });

  it('should show supported barcode formats (Code 128, EAN-13, EAN-8, UPC-A, UPC-E)', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Code 128');
    expect(element.textContent).toContain('EAN-13');
    expect(element.textContent).toContain('EAN-8');
    expect(element.textContent).toContain('UPC-A');
    expect(element.textContent).toContain('UPC-E');
  });

  it('should emit barcodeDetected with exact value and preserve leading zeros', fakeAsync(() => {
    fixture.detectChanges();
    tick(100);

    let emittedBarcode = '';
    component.barcodeDetected.subscribe((code) => {
      emittedBarcode = code;
    });

    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    // Simulate detection of barcode with leading zeros (e.g. UPC-A: 012345678905)
    (component as any).handleScanSuccess('012345678905');

    expect(component.status()).toBe('detected');
    expect(component.detectedBarcode()).toBe('012345678905');
    expect(mockScannerService.stopActiveStream).toHaveBeenCalled();

    // Advance timer past the 280ms visual confirmation delay
    tick(300);

    expect(emittedBarcode).toBe('012345678905');
    expect(closedEmitted).toBeTrue();
  }));

  it('should prevent repeated detections in the same session', fakeAsync(() => {
    fixture.detectChanges();
    tick(100);

    let detectCallCount = 0;
    component.barcodeDetected.subscribe(() => {
      detectCallCount++;
    });

    // First detection
    (component as any).handleScanSuccess('6221000111222');
    // Rapid duplicate detection while visual confirmation is playing
    (component as any).handleScanSuccess('6221000111222');

    tick(300);

    expect(detectCallCount).toBe(1);
  }));

  it('should stop stream and emit closed when user clicks cancel button', () => {
    let closedEmitted = false;
    component.closed.subscribe(() => {
      closedEmitted = true;
    });

    component.onCancel();

    expect(mockScannerService.stopActiveStream).toHaveBeenCalled();
    expect(closedEmitted).toBeTrue();
  });

  it('should stop stream on ngOnDestroy to ensure camera hardware LED turns off', () => {
    component.ngOnDestroy();
    expect(mockScannerService.stopActiveStream).toHaveBeenCalled();
  });

  it('should display friendly Arabic error message on permission denial and allow retry', async () => {
    const errorInfo: CameraErrorInfo = {
      type: 'PERMISSION_DENIED',
      title: 'إذن الكاميرا مطلوب',
      message: 'تم رفض إذن الوصول إلى الكاميرا. يُرجى تفعيل إذن الكاميرا من إعدادات المتصفح.'
    };

    mockScannerService.requestCameraStream.and.returnValue(Promise.reject(errorInfo));

    const errFixture = TestBed.createComponent(CameraBarcodeScannerModalComponent);
    const errComponent = errFixture.componentInstance;
    errFixture.detectChanges();
    await errFixture.whenStable();
    errFixture.detectChanges();

    expect(errComponent.status()).toBe('error');
    expect(errComponent.errorDetails()).toEqual(errorInfo);

    const el = errFixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('إذن الكاميرا مطلوب');
    expect(el.textContent).toContain('تم رفض إذن الوصول إلى الكاميرا');

    // Clicking retry attempts to initialize scanner again
    mockScannerService.requestCameraStream.calls.reset();
    errComponent.retry();
    expect(mockScannerService.requestCameraStream).toHaveBeenCalled();
  });
});
