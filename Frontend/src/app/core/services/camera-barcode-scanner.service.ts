import { Injectable, NgZone, inject, signal } from '@angular/core';

/**
 * Camera Barcode Scanner Service
 * Younes Perfumes & Cosmetics POS System
 *
 * Provides resilient, mobile-optimized camera stream management and local barcode detection.
 * Architecture:
 * 1. Checks native browser BarcodeDetector API (fastest, zero-overhead on Android Chrome & modern iOS).
 * 2. Fallbacks gracefully to ZXing (@zxing/library) for browsers lacking native BarcodeDetector.
 * 3. Enforces rear camera via { facingMode: { ideal: 'environment' } }.
 * 4. Gracefully handles permissions, missing hardware, insecure contexts, and busy cameras.
 * 5. Stops all MediaStream tracks immediately when scanning finishes, user cancels, or component destroys.
 * 6. Preserves exact barcode strings (Code 128, EAN-13, EAN-8, UPC-A, UPC-E) including leading zeros.
 */

export interface CameraScanResult {
  barcode: string;
  format?: string;
}

export type CameraErrorType =
  | 'PERMISSION_DENIED'
  | 'NO_CAMERA'
  | 'NOT_SUPPORTED'
  | 'INSECURE_CONTEXT'
  | 'CAMERA_BUSY'
  | 'UNKNOWN';

export interface CameraErrorInfo {
  type: CameraErrorType;
  title: string;
  message: string;
  originalError?: unknown;
}

export const SUPPORTED_BARCODE_FORMATS = [
  'code_128',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e'
] as const;

@Injectable({
  providedIn: 'root'
})
export class CameraBarcodeScannerService {
  private readonly ngZone = inject(NgZone);

  private activeStream: MediaStream | null = null;
  private isScanningSessionActive = false;
  private zxingReader: any = null;

  readonly isScanning = signal<boolean>(false);
  readonly hasTorch = signal<boolean>(false);
  readonly isTorchOn = signal<boolean>(false);

  /**
   * Check whether the browser supports mediaDevices.getUserMedia
   */
  isMediaDevicesSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      !!navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
  }

  /**
   * Check whether the current context is secure (HTTPS or localhost)
   */
  isSecureContext(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    );
  }

  /**
   * Check whether native BarcodeDetector is available
   */
  isNativeBarcodeDetectorSupported(): boolean {
    return typeof window !== 'undefined' && 'BarcodeDetector' in window;
  }

  /**
   * Request camera MediaStream preferring rear-facing camera.
   * Falls back to general video constraint if environment facingMode fails.
   */
  async requestCameraStream(deviceId?: string): Promise<MediaStream> {
    if (this.isScanningSessionActive && this.activeStream) {
      this.stopActiveStream();
    }

    if (!this.isSecureContext()) {
      throw this.createCameraError(
        'INSECURE_CONTEXT',
        'يتطلب تشغيل الكاميرا اتصالاً آمناً (HTTPS) أو بيئة العمل المحلية (localhost).'
      );
    }

    if (!this.isMediaDevicesSupported()) {
      throw this.createCameraError(
        'NOT_SUPPORTED',
        'المتصفح الحالي لا يدعم ميزة الوصول إلى الكاميرا.'
      );
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: deviceId
          ? { deviceId: { exact: deviceId } }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 }
            }
      };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (firstErr: any) {
        // If ideal environment facingMode constraint failed on this device, fallback to any available video input
        if (
          firstErr.name === 'OverconstrainedError' ||
          firstErr.name === 'ConstraintNotSatisfiedError' ||
          !deviceId
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: true
          });
        } else {
          throw firstErr;
        }
      }

      this.activeStream = stream;
      this.isScanningSessionActive = true;
      this.isScanning.set(true);

      // Inspect torch capability on the active track
      this.checkTorchCapability(stream);

      return stream;
    } catch (err: any) {
      throw this.mapMediaError(err);
    }
  }

  /**
   * Check if the active video track supports flashlight / torch
   */
  private checkTorchCapability(stream: MediaStream): void {
    try {
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.getCapabilities === 'function') {
        const capabilities: any = track.getCapabilities();
        const canTorch = !!capabilities?.torch;
        this.hasTorch.set(canTorch);
        this.isTorchOn.set(false);
        return;
      }
    } catch {
      // Ignored if getCapabilities not supported
    }
    this.hasTorch.set(false);
    this.isTorchOn.set(false);
  }

  /**
   * Toggle flashlight / torch on mobile camera
   */
  async toggleTorch(): Promise<boolean> {
    if (!this.activeStream || !this.hasTorch()) return false;
    const track = this.activeStream.getVideoTracks()[0];
    if (!track) return false;

    try {
      const newState = !this.isTorchOn();
      await (track as any).applyConstraints({
        advanced: [{ torch: newState }]
      });
      this.isTorchOn.set(newState);
      return newState;
    } catch {
      return false;
    }
  }

  /**
   * Get list of video input devices for camera switching
   */
  async getVideoDevices(): Promise<MediaDeviceInfo[]> {
    if (!this.isMediaDevicesSupported() || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'videoinput');
    } catch {
      return [];
    }
  }

  /**
   * Create a detection session using either native BarcodeDetector or ZXing fallback.
   * Returns a cleanup function that stops scanning and releases all resources.
   */
  async startDetection(
    videoElement: HTMLVideoElement,
    onDetected: (result: CameraScanResult) => void,
    onError?: (error: CameraErrorInfo) => void
  ): Promise<() => void> {
    let isTerminated = false;
    let isProcessing = false;
    let animFrameId: number | null = null;
    let zxingCleanup: (() => void) | null = null;

    const stopSession = () => {
      isTerminated = true;
      if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
      if (zxingCleanup) {
        zxingCleanup();
        zxingCleanup = null;
      }
      this.stopActiveStream();
    };

    // 1. Evaluate native BarcodeDetector
    if (this.isNativeBarcodeDetectorSupported()) {
      try {
        const BarcodeDetectorClass = (window as any).BarcodeDetector;
        let formatsToUse: string[] = [...SUPPORTED_BARCODE_FORMATS];

        if (typeof BarcodeDetectorClass.getSupportedFormats === 'function') {
          const supported: string[] = await BarcodeDetectorClass.getSupportedFormats();
          formatsToUse = SUPPORTED_BARCODE_FORMATS.filter((f) => supported.includes(f));
        }

        if (formatsToUse.length > 0) {
          const detector = new BarcodeDetectorClass({ formats: formatsToUse });

          const checkFrame = async () => {
            if (isTerminated) return;

            if (
              videoElement &&
              videoElement.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
              !isProcessing
            ) {
              try {
                isProcessing = true;
                const detected = await detector.detect(videoElement);
                if (detected && detected.length > 0 && !isTerminated) {
                  const first = detected[0];
                  const rawValue = first.rawValue ? first.rawValue.trim() : '';
                  if (rawValue.length > 0) {
                    isTerminated = true;
                    this.ngZone.run(() => {
                      onDetected({
                        barcode: rawValue,
                        format: first.format
                      });
                    });
                    stopSession();
                    return;
                  }
                }
              } catch {
                // Frame skip / decoding failed for current frame
              } finally {
                isProcessing = false;
              }
            }

            if (!isTerminated) {
              animFrameId = requestAnimationFrame(checkFrame);
            }
          };

          animFrameId = requestAnimationFrame(checkFrame);
          return stopSession;
        }
      } catch (nativeInitErr) {
        // Fall through to ZXing fallback
        console.warn('Native BarcodeDetector initialization fallback to ZXing:', nativeInitErr);
      }
    }

    // 2. ZXing Fallback Library (@zxing/library)
    try {
      const { BrowserMultiFormatReader, BarcodeFormat, DecodeHintType } = await import('@zxing/library');

      const hints = new Map<any, any>();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.CODE_128,
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E
      ]);
      hints.set(DecodeHintType.TRY_HARDER, true);

      const reader = new BrowserMultiFormatReader(hints, 150);
      this.zxingReader = reader;

      reader.decodeFromVideoElementContinuously(videoElement, (result, decodeErr) => {
        if (isTerminated) return;

        if (result) {
          const rawText = result.getText();
          if (rawText && rawText.trim().length > 0) {
            isTerminated = true;
            try {
              reader.reset();
            } catch {}
            this.ngZone.run(() => {
              onDetected({
                barcode: rawText.trim(),
                format: BarcodeFormat[result.getBarcodeFormat()] || 'UNKNOWN'
              });
            });
            stopSession();
          }
        }
      });

      zxingCleanup = () => {
        try {
          reader.reset();
        } catch {}
      };

      return stopSession;
    } catch (zxingErr) {
      const errInfo = this.createCameraError(
        'NOT_SUPPORTED',
        'تعذر تهيئة محرك مسح الباركود في هذا المتصفح.',
        zxingErr
      );
      if (onError) {
        this.ngZone.run(() => onError(errInfo));
      }
      stopSession();
      return stopSession;
    }
  }

  /**
   * Stop active media stream tracks and reset camera hardware
   */
  stopActiveStream(): void {
    if (this.activeStream) {
      try {
        this.activeStream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
      } catch {}
      this.activeStream = null;
    }

    if (this.zxingReader) {
      try {
        this.zxingReader.reset();
      } catch {}
      this.zxingReader = null;
    }

    this.isScanningSessionActive = false;
    this.isScanning.set(false);
    this.hasTorch.set(false);
    this.isTorchOn.set(false);
  }

  /**
   * Map standard MediaDevices errors into clear Arabic messages
   */
  private mapMediaError(err: any): CameraErrorInfo {
    const errorName = err?.name || '';

    if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
      return this.createCameraError(
        'PERMISSION_DENIED',
        'تم رفض إذن الوصول إلى الكاميرا. يُرجى تفعيل إذن الكاميرا من إعدادات المتصفح لإتمام المسح.',
        err,
        'تم رفض إذن الكاميرا'
      );
    }

    if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
      return this.createCameraError(
        'NO_CAMERA',
        'تعذر العثور على كاميرا متصلة بهذا الجهاز.',
        err,
        'لا توجد كاميرا'
      );
    }

    if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
      return this.createCameraError(
        'CAMERA_BUSY',
        'الكاميرا قيد الاستخدام حالياً بواسطة تطبيق أو تبويب آخر.',
        err,
        'الكاميرا مشغولة'
      );
    }

    if (errorName === 'SecurityError') {
      return this.createCameraError(
        'INSECURE_CONTEXT',
        'يتطلب تشغيل الكاميرا اتصالاً آمناً (HTTPS) أو بيئة العمل المحلية (localhost).',
        err,
        'اتصال غير آمن'
      );
    }

    return this.createCameraError(
      'UNKNOWN',
      'حدث خطأ غير متوقع أثناء تشغيل الكاميرا. يُرجى المحاولة مرة أخرى.',
      err,
      'تعذر تشغيل الكاميرا'
    );
  }

  private createCameraError(
    type: CameraErrorType,
    message: string,
    originalError?: unknown,
    title?: string
  ): CameraErrorInfo {
    const defaultTitles: Record<CameraErrorType, string> = {
      PERMISSION_DENIED: 'إذن الكاميرا مطلوب',
      NO_CAMERA: 'لم يتم العثور على كاميرا',
      NOT_SUPPORTED: 'المتصفح غير مدعوم',
      INSECURE_CONTEXT: 'اتصال غير آمن',
      CAMERA_BUSY: 'الكاميرا قيد الاستخدام',
      UNKNOWN: 'خطأ في الكاميرا'
    };

    return {
      type,
      title: title || defaultTitles[type],
      message,
      originalError
    };
  }
}
