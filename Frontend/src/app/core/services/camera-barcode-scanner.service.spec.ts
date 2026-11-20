import { TestBed } from '@angular/core/testing';
import {
  CameraBarcodeScannerService,
  CameraErrorInfo,
  SUPPORTED_BARCODE_FORMATS
} from './camera-barcode-scanner.service';

describe('CameraBarcodeScannerService', () => {
  let service: CameraBarcodeScannerService;
  let originalMediaDevices: any;
  let originalBarcodeDetector: any;
  let originalIsSecureContext: any;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CameraBarcodeScannerService]
    });
    service = TestBed.inject(CameraBarcodeScannerService);

    originalMediaDevices = navigator.mediaDevices;
    originalBarcodeDetector = (window as any).BarcodeDetector;
    originalIsSecureContext = window.isSecureContext;
  });

  afterEach(() => {
    service.stopActiveStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      value: originalMediaDevices,
      configurable: true,
      writable: true
    });
    (window as any).BarcodeDetector = originalBarcodeDetector;
    Object.defineProperty(window, 'isSecureContext', {
      value: originalIsSecureContext,
      configurable: true,
      writable: true
    });
  });

  function createMockTrack(label: string = 'camera'): MediaStreamTrack {
    return {
      kind: 'video',
      label,
      enabled: true,
      readyState: 'live',
      stop: jasmine.createSpy('stop'),
      applyConstraints: jasmine.createSpy('applyConstraints').and.returnValue(Promise.resolve()),
      getCapabilities: () => ({ torch: true })
    } as unknown as MediaStreamTrack;
  }

  function createMockStream(tracks: MediaStreamTrack[] = [createMockTrack()]): MediaStream {
    return {
      getTracks: () => tracks,
      getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
      getAudioTracks: () => []
    } as unknown as MediaStream;
  }

  describe('Device & Browser Support Verification', () => {
    it('should correctly detect mediaDevices support', () => {
      expect(service.isMediaDevicesSupported()).toBeTrue();
    });

    it('should report secure context for localhost or https', () => {
      expect(service.isSecureContext()).toBeTrue();
    });

    it('should report whether native BarcodeDetector is available', () => {
      const isAvailable = service.isNativeBarcodeDetectorSupported();
      expect(typeof isAvailable).toBe('boolean');
    });

    it('should define required barcode formats including Code 128, EAN-13, EAN-8, UPC-A, UPC-E', () => {
      expect(SUPPORTED_BARCODE_FORMATS).toContain('code_128');
      expect(SUPPORTED_BARCODE_FORMATS).toContain('ean_13');
      expect(SUPPORTED_BARCODE_FORMATS).toContain('ean_8');
      expect(SUPPORTED_BARCODE_FORMATS).toContain('upc_a');
      expect(SUPPORTED_BARCODE_FORMATS).toContain('upc_e');
    });
  });

  describe('Rear Camera Stream Acquisition & Fallbacks', () => {
    it('should request rear camera with environment facingMode by default', async () => {
      const mockTrack = createMockTrack();
      const mockStream = createMockStream([mockTrack]);
      const getUserMediaSpy = jasmine.createSpy('getUserMedia').and.returnValue(Promise.resolve(mockStream));

      Object.defineProperty(navigator, 'mediaDevices', {
        value: { getUserMedia: getUserMediaSpy },
        configurable: true
      });

      const stream = await service.requestCameraStream();

      expect(getUserMediaSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({
          audio: false,
          video: jasmine.objectContaining({
            facingMode: { ideal: 'environment' }
          })
        })
      );
      expect(stream).toBe(mockStream);
      expect(service.isScanning()).toBeTrue();
    });

    it('should fallback to general video constraint if environment facingMode fails', async () => {
      const mockTrack = createMockTrack();
      const mockStream = createMockStream([mockTrack]);
      const overconstrainedErr = new Error('Constraint not satisfied');
      overconstrainedErr.name = 'OverconstrainedError';

      const getUserMediaSpy = jasmine.createSpy('getUserMedia').and.callFake((constraints: any) => {
        if (constraints?.video?.facingMode) {
          return Promise.reject(overconstrainedErr);
        }
        return Promise.resolve(mockStream);
      });

      Object.defineProperty(navigator, 'mediaDevices', {
        value: { getUserMedia: getUserMediaSpy },
        configurable: true
      });

      const stream = await service.requestCameraStream();

      expect(getUserMediaSpy.calls.count()).toBe(2);
      expect(getUserMediaSpy.calls.argsFor(1)[0]).toEqual({
        audio: false,
        video: true
      });
      expect(stream).toBe(mockStream);
    });

    it('should handle camera permission denial gracefully (NotAllowedError)', async () => {
      const deniedErr = new Error('Permission denied');
      deniedErr.name = 'NotAllowedError';

      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: jasmine.createSpy('getUserMedia').and.rejectWith(deniedErr)
        },
        configurable: true
      });

      try {
        await service.requestCameraStream();
        fail('Should have thrown an error');
      } catch (err: any) {
        expect(err.type).toBe('PERMISSION_DENIED');
        expect(err.message).toContain('تم رفض إذن الوصول إلى الكاميرا');
        expect(service.isScanning()).toBeFalse();
      }
    });

    it('should handle missing camera gracefully (NotFoundError)', async () => {
      const notFoundErr = new Error('No device found');
      notFoundErr.name = 'NotFoundError';

      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: jasmine.createSpy('getUserMedia').and.rejectWith(notFoundErr)
        },
        configurable: true
      });

      try {
        await service.requestCameraStream();
        fail('Should have thrown an error');
      } catch (err: any) {
        expect(err.type).toBe('NO_CAMERA');
        expect(err.message).toContain('تعذر العثور على كاميرا');
      }
    });

    it('should handle busy/locked camera gracefully (NotReadableError)', async () => {
      const busyErr = new Error('Camera in use');
      busyErr.name = 'NotReadableError';

      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: jasmine.createSpy('getUserMedia').and.rejectWith(busyErr)
        },
        configurable: true
      });

      try {
        await service.requestCameraStream();
        fail('Should have thrown an error');
      } catch (err: any) {
        expect(err.type).toBe('CAMERA_BUSY');
        expect(err.message).toContain('قيد الاستخدام');
      }
    });
  });

  describe('Torch / Flashlight Controls', () => {
    it('should detect torch capability and toggle torch state', async () => {
      const mockTrack = createMockTrack();
      const mockStream = createMockStream([mockTrack]);

      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: jasmine.createSpy('getUserMedia').and.returnValue(Promise.resolve(mockStream))
        },
        configurable: true
      });

      await service.requestCameraStream();
      expect(service.hasTorch()).toBeTrue();
      expect(service.isTorchOn()).toBeFalse();

      const newState = await service.toggleTorch();
      expect(newState).toBeTrue();
      expect(service.isTorchOn()).toBeTrue();
      expect(mockTrack.applyConstraints).toHaveBeenCalledWith({
        advanced: [{ torch: true } as any]
      });
    });
  });

  describe('Stream Lifecycle & Resource Teardown', () => {
    it('should stop all MediaStream tracks and reset state on stopActiveStream()', async () => {
      const mockTrack1 = createMockTrack();
      const mockTrack2 = createMockTrack();
      const mockStream = createMockStream([mockTrack1, mockTrack2]);

      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: jasmine.createSpy('getUserMedia').and.returnValue(Promise.resolve(mockStream))
        },
        configurable: true
      });

      await service.requestCameraStream();
      expect(service.isScanning()).toBeTrue();

      service.stopActiveStream();

      expect(mockTrack1.stop).toHaveBeenCalled();
      expect(mockTrack2.stop).toHaveBeenCalled();
      expect(service.isScanning()).toBeFalse();
      expect(service.hasTorch()).toBeFalse();
    });
  });

  describe('Barcode Detection Engine & Format Support', () => {
    it('should detect barcode using native BarcodeDetector preserving leading zeros', async () => {
      const mockDetect = jasmine.createSpy('detect').and.returnValue(
        Promise.resolve([
          {
            rawValue: '012345678905',
            format: 'upc_a'
          }
        ])
      );

      (window as any).BarcodeDetector = class MockBarcodeDetector {
        static getSupportedFormats() {
          return Promise.resolve(['code_128', 'ean_13', 'ean_8', 'upc_a', 'upc_e']);
        }
        detect = mockDetect;
      };

      const mockVideo = {
        readyState: HTMLMediaElement.HAVE_CURRENT_DATA
      } as unknown as HTMLVideoElement;

      let detectedBarcode = '';
      const cleanup = await service.startDetection(mockVideo, (res) => {
        detectedBarcode = res.barcode;
      });

      // Wait a tick for the requestAnimationFrame callback
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(detectedBarcode).toBe('012345678905');
      expect(detectedBarcode.startsWith('0')).toBeTrue();

      cleanup();
    });

    it('should detect Code 128 barcode format', async () => {
      const mockDetect = jasmine.createSpy('detect').and.returnValue(
        Promise.resolve([
          {
            rawValue: '00987654321',
            format: 'code_128'
          }
        ])
      );

      (window as any).BarcodeDetector = class MockBarcodeDetector {
        static getSupportedFormats() {
          return Promise.resolve(['code_128']);
        }
        detect = mockDetect;
      };

      const mockVideo = {
        readyState: HTMLMediaElement.HAVE_CURRENT_DATA
      } as unknown as HTMLVideoElement;

      let detectedBarcode = '';
      const cleanup = await service.startDetection(mockVideo, (res) => {
        detectedBarcode = res.barcode;
      });

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(detectedBarcode).toBe('00987654321');
      cleanup();
    });

    it('should fallback to ZXing when BarcodeDetector is not present in window', async () => {
      delete (window as any).BarcodeDetector;

      const mockVideo = {
        readyState: HTMLMediaElement.HAVE_CURRENT_DATA
      } as unknown as HTMLVideoElement;

      // When starting detection without native BarcodeDetector, it should initialize ZXing reader
      const cleanup = await service.startDetection(mockVideo, () => {});
      expect(typeof cleanup).toBe('function');
      cleanup();
    });
  });
});
