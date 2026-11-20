import { TestBed } from '@angular/core/testing';
import { NgZone } from '@angular/core';
import { BarcodeScannerService } from './barcode-scanner.service';

describe('BarcodeScannerService (Hardware Code 128 Scanner Wedge)', () => {
  let service: BarcodeScannerService;
  let ngZone: NgZone;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [BarcodeScannerService]
    });
    service = TestBed.inject(BarcodeScannerService);
    ngZone = TestBed.inject(NgZone);
  });

  afterEach(() => {
    service.stopListening();
  });

  it('should be created and have empty lastScannedBarcode', () => {
    expect(service).toBeTruthy();
    expect(service.lastScannedBarcode()).toBeNull();
  });

  it('should capture rapid keystrokes (<30ms) and emit barcode on Enter (hardware scanner emulation)', (done) => {
    const testBarcode = '6221234567890';
    let emitted = '';

    service.scannedBarcode$.subscribe((scanned) => {
      emitted = scanned;
      expect(scanned).toBe(testBarcode);
      expect(service.lastScannedBarcode()).toBe(testBarcode);
      done();
    });

    // Simulate burst keystrokes with 5ms interval (hardware laser scanner speed)
    let baseTime = Date.now();
    for (const char of testBarcode) {
      service.handleKeydown({
        key: char,
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        preventDefault: () => {},
        stopPropagation: () => {}
      } as unknown as KeyboardEvent);
    }

    // Terminate with Enter
    service.handleKeydown({
      key: 'Enter',
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as KeyboardEvent);
  });

  it('should discard slow keystrokes (>50ms) as human typing and clear buffer', () => {
    let emittedCount = 0;
    service.scannedBarcode$.subscribe(() => {
      emittedCount++;
    });

    // Type first character
    service.handleKeydown({
      key: '6',
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as KeyboardEvent);

    // Wait 100ms (simulate human pause between keys)
    const start = Date.now();
    while (Date.now() - start < 60) {
      // Busy wait to exceed interval
    }

    // Type second character
    service.handleKeydown({
      key: '2',
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as KeyboardEvent);

    // Enter
    service.handleKeydown({
      key: 'Enter',
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as KeyboardEvent);

    // Should NOT have emitted because buffer was cleared when interval exceeded
    expect(emittedCount).toBe(0);
    expect(service.lastScannedBarcode()).toBeNull();
  });

  it('should ignore short buffers (<3 characters) on Enter', () => {
    let emittedCount = 0;
    service.scannedBarcode$.subscribe(() => {
      emittedCount++;
    });

    service.handleKeydown({
      key: '1',
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as KeyboardEvent);

    service.handleKeydown({
      key: '2',
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as KeyboardEvent);

    service.handleKeydown({
      key: 'Enter',
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      stopPropagation: () => {}
    } as unknown as KeyboardEvent);

    expect(emittedCount).toBe(0);
  });

  it('should programmatically simulate barcode scan via simulateScan()', (done) => {
    service.scannedBarcode$.subscribe((barcode) => {
      expect(barcode).toBe('PERFUME-101');
      expect(service.lastScannedBarcode()).toBe('PERFUME-101');
      done();
    });

    service.simulateScan('PERFUME-101');
  });
});
