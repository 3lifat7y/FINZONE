import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { QzTrayService } from './qz-tray.service';
import { environment } from '../../../environments/environment';
import * as qz from 'qz-tray';

describe('QzTrayService (Phase 01 & 04 Connection & Cryptographic Signing)', () => {
  let service: QzTrayService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        QzTrayService
      ]
    });
    service = TestBed.inject(QzTrayService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(async () => {
    httpTesting.verify();
    jasmine.getEnv().allowRespy(true);
  });

  it('should be created and start in disconnected state', () => {
    expect(service).toBeTruthy();
    expect(service.status()).toBe('disconnected');
    expect(service.isConnected()).toBeFalse();
    expect(service.isConnecting()).toBeFalse();
    expect(service.hasError()).toBeFalse();
    expect(service.statusMessage()).toBe('خدمة الطباعة غير متصلة');
  });

  it('should successfully transition to connected when qz.websocket.connect succeeds', async () => {
    spyOn(qz.websocket, 'isActive').and.returnValue(false);
    spyOn(qz.websocket, 'connect').and.returnValue(Promise.resolve());

    const resultPromise = service.connect();
    expect(service.status()).toBe('connecting');
    expect(service.isConnecting()).toBeTrue();
    expect(service.statusMessage()).toBe('جاري الاتصال بخدمة الطباعة...');

    const result = await resultPromise;
    expect(result).toBeTrue();
    expect(service.status()).toBe('connected');
    expect(service.isConnected()).toBeTrue();
    expect(service.isConnecting()).toBeFalse();
    expect(service.hasError()).toBeFalse();
    expect(service.statusMessage()).toBe('خدمة الطباعة متصلة (QZ Tray)');
    expect(service.connectionState().version).toBe(qz.version);
  });

  it('should return true immediately without calling connect when already active', async () => {
    spyOn(qz.websocket, 'isActive').and.returnValue(true);
    const connectSpy = spyOn(qz.websocket, 'connect');

    const result = await service.connect();
    expect(result).toBeTrue();
    expect(connectSpy).not.toHaveBeenCalled();
    expect(service.status()).toBe('connected');
    expect(service.isConnected()).toBeTrue();
  });

  it('should prevent duplicate connection attempts when multiple components connect simultaneously', async () => {
    spyOn(qz.websocket, 'isActive').and.returnValue(false);

    let resolveConnect!: () => void;
    const deferredPromise = new Promise<void>((resolve) => {
      resolveConnect = resolve;
    });
    const connectSpy = spyOn(qz.websocket, 'connect').and.returnValue(deferredPromise);

    const call1 = service.connect();
    const call2 = service.connect();
    const call3 = service.connect();

    // Verify connect was only invoked once across all concurrent calls
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(service.status()).toBe('connecting');

    resolveConnect();
    const [res1, res2, res3] = await Promise.all([call1, call2, call3]);

    expect(res1).toBeTrue();
    expect(res2).toBeTrue();
    expect(res3).toBeTrue();
    expect(service.status()).toBe('connected');
  });

  it('should transition to error state when qz.websocket.connect fails (e.g. QZ Tray not running)', async () => {
    spyOn(qz.websocket, 'isActive').and.returnValue(false);
    spyOn(qz.websocket, 'connect').and.returnValue(
      Promise.reject(new Error('Connection refused on ws://localhost:8182'))
    );

    const result = await service.connect();
    expect(result).toBeFalse();
    expect(service.status()).toBe('error');
    expect(service.isConnected()).toBeFalse();
    expect(service.isConnecting()).toBeFalse();
    expect(service.hasError()).toBeTrue();
    expect(service.statusMessage()).toBe(
      'تعذر الاتصال بخدمة الطباعة. يرجى التأكد من تشغيل برنامج QZ Tray على هذا الجهاز'
    );
    expect(service.connectionState().errorMessage).toContain('Connection refused');
  });

  it('should transition to error state when qz.websocket.connect times out', async () => {
    spyOn(qz.websocket, 'isActive').and.returnValue(false);
    spyOn(qz.websocket, 'connect').and.returnValue(
      new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 10))
    );

    const result = await service.connect();
    expect(result).toBeFalse();
    expect(service.status()).toBe('error');
    expect(service.statusMessage()).toContain('تعذر الاتصال بخدمة الطباعة');
  });

  it('should disconnect cleanly and reset connection status', async () => {
    spyOn(qz.websocket, 'isActive').and.returnValue(true);
    const disconnectSpy = spyOn(qz.websocket, 'disconnect').and.returnValue(Promise.resolve());

    await service.disconnect();
    expect(disconnectSpy).toHaveBeenCalled();
    expect(service.status()).toBe('disconnected');
    expect(service.isConnected()).toBeFalse();
    expect(service.statusMessage()).toBe('خدمة الطباعة غير متصلة');
  });

  it('should handle disconnect gracefully if already disconnected', async () => {
    spyOn(qz.websocket, 'isActive').and.returnValue(false);
    const disconnectSpy = spyOn(qz.websocket, 'disconnect');

    await service.disconnect();
    expect(disconnectSpy).not.toHaveBeenCalled();
    expect(service.status()).toBe('disconnected');
  });

  it('should reconnect by disconnecting first and then reconnecting', async () => {
    let isActiveState = true;
    spyOn(qz.websocket, 'isActive').and.callFake(() => isActiveState);

    const disconnectSpy = spyOn(qz.websocket, 'disconnect').and.callFake(() => {
      isActiveState = false;
      return Promise.resolve();
    });

    const connectSpy = spyOn(qz.websocket, 'connect').and.callFake(() => {
      isActiveState = true;
      return Promise.resolve();
    });

    const result = await service.reconnect();
    expect(result).toBeTrue();
    expect(disconnectSpy).toHaveBeenCalled();
    expect(connectSpy).toHaveBeenCalled();
    expect(service.status()).toBe('connected');
  });

  it('should expose getQz() returning the official qz object', () => {
    const rawQz = service.getQz();
    expect(rawQz).toBeDefined();
    expect(rawQz.version).toBe(qz.version);
    expect(rawQz.websocket).toBeDefined();
    expect(rawQz.printers).toBeDefined();
  });

  it('should fetch public certificate from backend and cache it in memory', async () => {
    const mockPem = '-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END CERTIFICATE-----';
    const certPromise = service.fetchCertificate();

    const req = httpTesting.expectOne(`${environment.apiBaseUrl}/printing/certificate`);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('ngsw-bypass')).toBe('true');
    req.flush(mockPem);

    const cert = await certPromise;
    expect(cert).toBe(mockPem);

    // Second call should return from in-memory cache without emitting an HTTP request
    const cachedCert = await service.fetchCertificate();
    expect(cachedCert).toBe(mockPem);
    httpTesting.expectNone(`${environment.apiBaseUrl}/printing/certificate`);
  });

  it('should invalidate certificate cache when requested', async () => {
    const mockPem = '-----BEGIN CERTIFICATE-----\nCERT1\n-----END CERTIFICATE-----';
    const firstPromise = service.fetchCertificate();
    httpTesting.expectOne(`${environment.apiBaseUrl}/printing/certificate`).flush(mockPem);
    await firstPromise;

    service.invalidateCertificateCache();

    const secondPromise = service.fetchCertificate();
    const req2 = httpTesting.expectOne(`${environment.apiBaseUrl}/printing/certificate`);
    req2.flush('-----BEGIN CERTIFICATE-----\nCERT2\n-----END CERTIFICATE-----');
    const cert2 = await secondPromise;
    expect(cert2).toContain('CERT2');
  });

  it('should request backend to sign payload and return signature', async () => {
    const toSign = 'test-print-hash';
    const mockSignature = 'SGVsbG8gV29ybGQgU2lnbmF0dXJl';

    const signPromise = service.signPayload(toSign);

    const req = httpTesting.expectOne(`${environment.apiBaseUrl}/printing/sign`);
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('ngsw-bypass')).toBe('true');
    expect(req.request.body).toEqual({ toSign });
    req.flush({ signature: mockSignature });

    const signature = await signPromise;
    expect(signature).toBe(mockSignature);
  });
});
