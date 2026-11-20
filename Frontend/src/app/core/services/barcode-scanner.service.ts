import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { Subject, Observable } from 'rxjs';

/**
 * Hardware Barcode Scanner Listener Service
 * Younes Perfumes & Cosmetics POS System
 * Reference: Implementation-Plans/Frontend/03-FRONTEND-ARCHITECTURE-AND-STRUCTURE.md (Section 5.1)
 *
 * Hardware laser and CCD barcode scanners emulate rapid HID keyboard wedges.
 * Keystrokes arrive in ultra-fast bursts (<35ms interval) terminated by Enter/Tab.
 * Operates outside Angular's zone to prevent change detection thrashing on every raw keystroke.
 */
@Injectable({
  providedIn: 'root'
})
export class BarcodeScannerService implements OnDestroy {
  private readonly ngZone = inject(NgZone);

  // Configuration thresholds
  private readonly maxKeystrokeIntervalMs = 40; // Max ms between keystrokes to consider hardware scan
  private readonly minBarcodeLength = 3; // Minimum characters for a valid barcode
  private readonly maxBarcodeLength = 50; // Maximum realistic Code 128 barcode length

  private buffer: string[] = [];
  private lastKeystrokeTime = 0;
  private isListening = false;
  private keydownListener?: (event: KeyboardEvent) => void;

  private readonly scannedBarcodeSubject = new Subject<string>();
  readonly scannedBarcode$: Observable<string> = this.scannedBarcodeSubject.asObservable();
  readonly lastScannedBarcode = signal<string | null>(null);

  constructor() {
    this.startListening();
  }

  ngOnDestroy(): void {
    this.stopListening();
    this.scannedBarcodeSubject.complete();
  }

  /**
   * Start listening to global window keydown events outside Angular zone.
   */
  startListening(): void {
    if (this.isListening || typeof window === 'undefined') {
      return;
    }

    this.keydownListener = (event: KeyboardEvent) => this.handleKeydown(event);

    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('keydown', this.keydownListener!, { capture: true });
    });

    this.isListening = true;
  }

  /**
   * Stop listening to window events.
   */
  stopListening(): void {
    if (!this.isListening || typeof window === 'undefined') {
      return;
    }

    if (this.keydownListener) {
      window.removeEventListener('keydown', this.keydownListener, { capture: true });
      this.keydownListener = undefined;
    }

    this.isListening = false;
    this.clearBuffer();
  }

  /**
   * Handle each keydown event outside Angular zone.
   * If keystrokes arrive with <35ms interval and terminate with Enter, dispatch scanned barcode.
   */
  handleKeydown(event: KeyboardEvent): void {
    const currentTime = Date.now();
    const timeDiff = currentTime - this.lastKeystrokeTime;
    this.lastKeystrokeTime = currentTime;

    // Reset buffer if delay exceeds threshold (human typing or pause)
    if (timeDiff > this.maxKeystrokeIntervalMs && this.buffer.length > 0) {
      this.clearBuffer();
    }

    const key = event.key;

    // Hardware scanners terminate reading with Enter or Tab
    if (key === 'Enter' || key === 'Tab') {
      if (this.buffer.length >= this.minBarcodeLength && this.buffer.length <= this.maxBarcodeLength) {
        const barcode = this.buffer.join('').trim();
        this.clearBuffer();

        // Prevent default form submissions if scanner emitted Enter
        event.preventDefault();
        event.stopPropagation();

        // Dispatch within Angular Zone so reactive Signals and UI update properly
        this.ngZone.run(() => {
          this.lastScannedBarcode.set(barcode);
          this.scannedBarcodeSubject.next(barcode);
        });
      } else {
        this.clearBuffer();
      }
      return;
    }

    // Ignore modifier keys, functional keys, and non-printable characters
    if (key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      this.buffer.push(key);
    }
  }

  /**
   * Clear the internal keystroke buffer.
   */
  clearBuffer(): void {
    this.buffer = [];
  }

  /**
   * Programmatic scan trigger (useful for testing and virtual barcode scanner emulator)
   */
  simulateScan(barcode: string): void {
    const trimmed = barcode.trim();
    if (trimmed.length >= this.minBarcodeLength) {
      this.ngZone.run(() => {
        this.lastScannedBarcode.set(trimmed);
        this.scannedBarcodeSubject.next(trimmed);
      });
    }
  }
}
