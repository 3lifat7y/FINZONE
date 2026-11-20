import {
  Component,
  OnInit,
  OnDestroy,
  ElementRef,
  ViewChild,
  Output,
  EventEmitter,
  inject,
  signal,
  NgZone
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  CameraBarcodeScannerService,
  CameraErrorInfo,
  CameraScanResult
} from '../../../core/services/camera-barcode-scanner.service';

/**
 * Mobile Camera Barcode Scanner Modal Component
 * Younes Perfumes & Cosmetics POS System
 *
 * Dedicated, mobile-optimized barcode scanning interface:
 * 1. Requests environment rear camera with browser permission prompt.
 * 2. Displays live video feed with targeting reticle and animated laser guide.
 * 3. Detects Code 128, EAN-13, EAN-8, UPC-A, UPC-E barcodes automatically.
 * 4. Stops camera stream immediately upon detection or cancellation.
 * 5. Provides clear Arabic error explanations and retry actions.
 * 6. Preserves exact barcode value including leading zeros.
 */
@Component({
  selector: 'app-camera-barcode-scanner-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      class="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white select-none overflow-hidden animate-fade-in"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="مسح باركود العطر بالكاميرا"
    >
      <!-- TOP CONTROL BAR -->
      <div class="flex items-center justify-between px-4 py-3 bg-[#171020]/95 backdrop-blur-md border-b border-[#453157] z-20 flex-shrink-0">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-lg bg-[#30213D] border border-[#F2BE45]/40 flex items-center justify-center text-[#F2BE45] flex-shrink-0">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <div>
            <h2 class="text-xs sm:text-sm font-bold text-[#F4EFF8] leading-tight">مسح باركود العطر بالكاميرا</h2>
            <p class="text-[10px] text-[#B9AFC2]">وجّه الكاميرا نحو باركود الصنف ليتم مسحه تلقائياً</p>
          </div>
        </div>

        <!-- Action Controls -->
        <div class="flex items-center gap-2">
          <!-- Torch / Flashlight Button (if supported by device) -->
          @if (scannerService.hasTorch()) {
            <button
              type="button"
              (click)="toggleTorch()"
              class="w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer"
              [ngClass]="scannerService.isTorchOn() ? 'bg-[#F2BE45] text-[#171020] shadow-lg shadow-[#F2BE45]/30' : 'bg-[#30213D] text-[#F4EFF8] hover:bg-[#453157]'"
              [title]="scannerService.isTorchOn() ? 'إطفاء الفلاش' : 'تشغيل الفلاش'"
              aria-label="تبديل الفلاش"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </button>
          }

          <!-- Camera Switcher (if multiple cameras available) -->
          @if (availableCameras().length > 1) {
            <button
              type="button"
              (click)="switchCamera()"
              class="w-9 h-9 rounded-full bg-[#30213D] text-[#F4EFF8] hover:bg-[#453157] flex items-center justify-center transition-colors cursor-pointer"
              title="تبديل الكاميرا"
              aria-label="تبديل الكاميرا"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          }

          <!-- Close / Cancel Button -->
          <button
            type="button"
            (click)="onCancel()"
            class="w-9 h-9 rounded-full bg-[#30213D] hover:bg-[#EF4444]/20 text-[#B9AFC2] hover:text-[#EF4444] flex items-center justify-center transition-colors cursor-pointer"
            title="إلغاء والعودة"
            aria-label="إلغاء والعودة"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- MAIN CAMERA VIEWPORT -->
      <div class="relative flex-1 flex items-center justify-center overflow-hidden bg-black min-h-0">
        <!-- Live Video Element -->
        <video
          #videoElement
          class="absolute inset-0 w-full h-full object-cover"
          autoplay
          playsinline
          webkit-playsinline
          muted
        ></video>

        <!-- SCANNING RETICLE / VIEWFINDER (Active scanning state) -->
        @if (status() === 'scanning' || status() === 'detected') {
          <div class="relative w-full h-full flex flex-col items-center justify-center pointer-events-none p-4 z-10">
            <!-- Center Aiming Reticle Frame -->
            <div
              class="relative w-[82vw] max-w-[340px] aspect-[4/3] rounded-2xl transition-all duration-300 flex items-center justify-center"
              [ngClass]="{
                'ring-4 ring-[#10B981] bg-[#10B981]/15 scale-102': status() === 'detected',
                'ring-2 ring-[#F2BE45]/60 bg-transparent': status() === 'scanning'
              }"
            >
              <!-- 4 Corner Guides -->
              <div
                class="absolute -top-1 -right-1 w-6 h-6 border-t-4 border-r-4 rounded-tr-xl transition-colors"
                [ngClass]="status() === 'detected' ? 'border-[#10B981]' : 'border-[#F2BE45]'"
              ></div>
              <div
                class="absolute -top-1 -left-1 w-6 h-6 border-t-4 border-l-4 rounded-tl-xl transition-colors"
                [ngClass]="status() === 'detected' ? 'border-[#10B981]' : 'border-[#F2BE45]'"
              ></div>
              <div
                class="absolute -bottom-1 -right-1 w-6 h-6 border-b-4 border-r-4 rounded-br-xl transition-colors"
                [ngClass]="status() === 'detected' ? 'border-[#10B981]' : 'border-[#F2BE45]'"
              ></div>
              <div
                class="absolute -bottom-1 -left-1 w-6 h-6 border-b-4 border-l-4 rounded-bl-xl transition-colors"
                [ngClass]="status() === 'detected' ? 'border-[#10B981]' : 'border-[#F2BE45]'"
              ></div>

              <!-- Animated Laser Scanning Line -->
              @if (status() === 'scanning') {
                <div class="laser-scanner-line absolute right-3 left-3 h-0.5 bg-gradient-to-r from-transparent via-[#EF4444] to-transparent shadow-[0_0_10px_#EF4444]"></div>
              }

              <!-- Visual Feedback Overlay on Detection -->
              @if (status() === 'detected') {
                <div class="absolute inset-0 flex flex-col items-center justify-center bg-black/50 backdrop-blur-xs rounded-2xl p-4 animate-scale-in pointer-events-none">
                  <div class="w-12 h-12 rounded-full bg-[#10B981] flex items-center justify-center text-white mb-2 shadow-lg shadow-[#10B981]/40">
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <span class="text-xs font-bold text-white mb-1">تم التقاط الباركود</span>
                  <span class="font-mono font-black text-sm text-[#F2BE45] bg-[#171020]/90 px-3 py-1 rounded-lg border border-[#F2BE45]/40 tracking-wider">
                    {{ detectedBarcode() }}
                  </span>
                </div>
              }
            </div>

            <!-- Contextual Arabic Instructions -->
            @if (status() === 'scanning') {
              <div class="mt-5 px-4 py-2 rounded-xl bg-[#171020]/80 backdrop-blur-md border border-[#453157] text-center shadow-lg">
                <p class="text-xs font-medium text-[#F4EFF8]">
                  وجّه الكاميرا نحو باركود الصنف ليتم مسحه تلقائياً
                </p>
                <p class="text-[10px] text-[#B9AFC2] mt-0.5">
                  تأكد من وضوح الإضاءة واستقامة الرمز داخل المستطيل
                </p>
              </div>
            }
          </div>
        }

        <!-- INITIALIZING / REQUESTING PERMISSION STATE -->
        @if (status() === 'requesting') {
          <div class="absolute inset-0 flex flex-col items-center justify-center p-6 bg-[#171020] text-center z-10">
            <div class="w-16 h-16 rounded-2xl bg-[#30213D] border border-[#F2BE45]/50 flex items-center justify-center text-[#F2BE45] mb-4 shadow-lg animate-pulse">
              <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <h3 class="font-bold text-base text-[#F4EFF8] mb-1.5">جارٍ فتح الكاميرا...</h3>
            <p class="text-xs text-[#B9AFC2] max-w-xs mb-5 leading-relaxed">
              يُرجى السماح للمتصفح بالوصول إلى الكاميرا عند ظهور رسالة الإذن.
            </p>
            <div class="w-6 h-6 border-2 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
          </div>
        }

        <!-- ERROR STATE (Permission denied, no camera, insecure context, etc.) -->
        @if (status() === 'error') {
          <div class="absolute inset-0 flex flex-col items-center justify-center p-6 bg-[#171020] text-center z-20">
            <div class="w-16 h-16 rounded-2xl bg-[#7F1D1D]/30 border border-[#EF4444] flex items-center justify-center text-[#EF4444] mb-4">
              <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 class="font-bold text-base text-white mb-2">{{ errorDetails()?.title }}</h3>
            <p class="text-xs text-[#B9AFC2] max-w-sm mb-6 leading-relaxed">
              {{ errorDetails()?.message }}
            </p>

            <div class="flex items-center gap-3">
              <button
                type="button"
                (click)="retry()"
                class="min-h-[40px] px-5 py-2.5 rounded-xl bg-[#F2BE45] text-[#171020] font-bold text-xs hover:bg-[#F6D075] active:scale-95 transition-all shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>إعادة المحاولة</span>
              </button>
              <button
                type="button"
                (click)="onCancel()"
                class="min-h-[40px] px-5 py-2.5 rounded-xl bg-[#30213D] border border-[#453157] text-[#E5DEEC] font-semibold text-xs hover:bg-[#453157] active:scale-95 transition-all cursor-pointer"
              >
                إلغاء والعودة
              </button>
            </div>
          </div>
        }
      </div>

      <!-- BOTTOM BAR: BARCODE FORMATS SUPPORTED -->
      <div class="px-4 py-3 bg-[#171020]/95 border-t border-[#453157] flex flex-col items-center gap-1.5 z-20 flex-shrink-0">
        <div class="flex items-center gap-1.5 text-[11px] text-[#8E829B] font-mono flex-wrap justify-center">
          <span class="font-sans text-[10px]">يدعم التنسيقات:</span>
          <span class="text-[#F2BE45] font-semibold">Code 128</span>
          <span>•</span>
          <span class="text-[#F2BE45] font-semibold">EAN-13</span>
          <span>•</span>
          <span class="text-[#F2BE45] font-semibold">EAN-8</span>
          <span>•</span>
          <span class="text-[#F2BE45] font-semibold">UPC-A</span>
          <span>•</span>
          <span class="text-[#F2BE45] font-semibold">UPC-E</span>
        </div>
        <div class="text-[10px] text-[#B9AFC2]">
          <span>معالجة محلية فورية في المتصفح دون نقل بيانات الكاميرا للخادم</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
    }

    @keyframes laser-sweep {
      0% {
        top: 6%;
      }
      50% {
        top: 92%;
      }
      100% {
        top: 6%;
      }
    }

    .laser-scanner-line {
      animation: laser-sweep 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }

    @keyframes scale-in {
      0% {
        opacity: 0;
        transform: scale(0.9);
      }
      100% {
        opacity: 1;
        transform: scale(1);
      }
    }

    .animate-scale-in {
      animation: scale-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
  `]
})
export class CameraBarcodeScannerModalComponent implements OnInit, OnDestroy {
  @Output() barcodeDetected = new EventEmitter<string>();
  @Output() closed = new EventEmitter<void>();

  @ViewChild('videoElement') videoElementRef?: ElementRef<HTMLVideoElement>;

  readonly scannerService = inject(CameraBarcodeScannerService);
  private readonly ngZone = inject(NgZone);

  readonly status = signal<'requesting' | 'scanning' | 'detected' | 'error'>('requesting');
  readonly detectedBarcode = signal<string | null>(null);
  readonly errorDetails = signal<CameraErrorInfo | null>(null);
  readonly availableCameras = signal<MediaDeviceInfo[]>([]);
  private selectedCameraIndex = 0;

  private stopDetectionFn: (() => void) | null = null;
  private isDestroyed = false;

  async ngOnInit(): Promise<void> {
    await this.initScanner();
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.cleanup();
  }

  /**
   * Initialize camera stream and barcode detector
   */
  async initScanner(deviceId?: string): Promise<void> {
    this.status.set('requesting');
    this.errorDetails.set(null);

    try {
      // 1. Request camera MediaStream (prefers rear environment camera)
      const stream = await this.scannerService.requestCameraStream(deviceId);
      if (this.isDestroyed) {
        this.cleanup();
        return;
      }

      // 2. Discover available cameras for camera flip button
      const cameras = await this.scannerService.getVideoDevices();
      this.availableCameras.set(cameras);

      // 3. Attach stream to video element
      setTimeout(async () => {
        if (this.isDestroyed || !this.videoElementRef) return;
        const video = this.videoElementRef.nativeElement;
        try {
          video.srcObject = stream;
        } catch {
          try {
            (video as any).srcObject = stream;
          } catch {}
        }

        // Ensure video is playing
        try {
          await video.play();
        } catch {
          // In some browsers, play() resolves asynchronously after user gesture
        }

        this.status.set('scanning');

        // 4. Start detection loop (Native BarcodeDetector or ZXing fallback)
        this.stopDetectionFn = await this.scannerService.startDetection(
          video,
          (result: CameraScanResult) => this.handleScanSuccess(result.barcode),
          (err: CameraErrorInfo) => {
            this.status.set('error');
            this.errorDetails.set(err);
          }
        );
      }, 50);
    } catch (err: any) {
      if (this.isDestroyed) return;
      this.status.set('error');
      this.errorDetails.set(err as CameraErrorInfo);
    }
  }

  /**
   * Handles successful barcode detection:
   * - Locks further detections immediately to prevent duplicate triggers
   * - Provides visual, auditory, and haptic feedback
   * - Stops camera MediaStream immediately
   * - Emits barcode string with exact values preserved
   */
  private handleScanSuccess(barcode: string): void {
    if (this.status() === 'detected' || this.isDestroyed) return;

    this.status.set('detected');
    this.detectedBarcode.set(barcode);

    // Stop camera and detection engine immediately
    if (this.stopDetectionFn) {
      this.stopDetectionFn();
      this.stopDetectionFn = null;
    }
    this.scannerService.stopActiveStream();

    // Haptic feedback on supported mobile devices
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([40, 30, 40]);
      } catch {}
    }

    // Audio cue feedback
    this.playSuccessBeep();

    // Allow user to briefly see the detected barcode (280ms) then close and emit
    setTimeout(() => {
      if (this.isDestroyed) return;
      this.barcodeDetected.emit(barcode);
      this.closed.emit();
    }, 280);
  }

  /**
   * User pressed cancel or close button
   */
  onCancel(): void {
    this.cleanup();
    this.closed.emit();
  }

  /**
   * Retry after error (e.g. permission or busy camera)
   */
  retry(): void {
    this.initScanner();
  }

  /**
   * Toggle flashlight on mobile device
   */
  async toggleTorch(): Promise<void> {
    await this.scannerService.toggleTorch();
  }

  /**
   * Switch between available cameras
   */
  async switchCamera(): Promise<void> {
    const cameras = this.availableCameras();
    if (cameras.length <= 1) return;

    this.selectedCameraIndex = (this.selectedCameraIndex + 1) % cameras.length;
    const nextCamera = cameras[this.selectedCameraIndex];

    this.cleanup();
    await this.initScanner(nextCamera.deviceId);
  }

  private cleanup(): void {
    if (this.stopDetectionFn) {
      try {
        this.stopDetectionFn();
      } catch {}
      this.stopDetectionFn = null;
    }

    this.scannerService.stopActiveStream();

    if (this.videoElementRef?.nativeElement) {
      const video = this.videoElementRef.nativeElement;
      try {
        video.pause();
        video.srcObject = null;
      } catch {}
    }
  }

  private playSuccessBeep(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1800, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch {}
  }
}
