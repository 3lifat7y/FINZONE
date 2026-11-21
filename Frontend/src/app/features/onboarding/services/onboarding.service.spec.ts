import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { OnboardingService } from './onboarding.service';
import { environment } from '../../../../environments/environment';

describe('OnboardingService', () => {
  let service: OnboardingService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        OnboardingService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(OnboardingService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('Numeral Normalization', () => {
    it('should normalize Eastern Arabic numerals to standard 0-9 digits', () => {
      expect(service.normalizeDigits('٠١٠٠١٢٣٤٥٦٧')).toBe('01001234567');
      expect(service.normalizeDigits('٥٩٢٨١٤')).toBe('592814');
    });

    it('should normalize Persian numerals to standard 0-9 digits', () => {
      expect(service.normalizeDigits('۰۱۰۱۲۳۴۵۶۷')).toBe('0101234567');
    });

    it('should preserve ASCII digits unchanged', () => {
      expect(service.normalizeDigits('01004799796')).toBe('01004799796');
    });
  });

  describe('PIN Strength Validation', () => {
    it('should reject PIN with length not equal to 6', () => {
      const res = service.validatePinStrength('12345');
      expect(res.isValid).toBeFalse();
      expect(res.errorCode).toBe('INVALID_LENGTH');
    });

    it('should reject repeating digits PIN like 111111', () => {
      const res = service.validatePinStrength('111111');
      expect(res.isValid).toBeFalse();
      expect(res.errorCode).toBe('WEAK_PIN_REPEATING');
    });

    it('should reject sequential ascending PIN like 123456', () => {
      const res = service.validatePinStrength('123456');
      expect(res.isValid).toBeFalse();
      expect(res.errorCode).toBe('WEAK_PIN_SEQUENTIAL');
    });

    it('should reject sequential descending PIN like 654321', () => {
      const res = service.validatePinStrength('654321');
      expect(res.isValid).toBeFalse();
      expect(res.errorCode).toBe('WEAK_PIN_SEQUENTIAL');
    });

    it('should accept valid non-repeating, non-sequential 6-digit PIN', () => {
      const res = service.validatePinStrength('592814');
      expect(res.isValid).toBeTrue();
    });

    it('should accept valid normalized Eastern Arabic PIN', () => {
      const res = service.validatePinStrength('٥٩٢٨١٤');
      expect(res.isValid).toBeTrue();
    });
  });

  describe('API Endpoints', () => {
    it('should call GET /api/onboarding/services', () => {
      service.getServices().subscribe((res) => {
        expect(res.length).toBe(1);
        expect(res[0].code).toBe('POS');
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/onboarding/services`);
      expect(req.request.method).toBe('GET');
      req.flush([{ code: 'POS', name: 'POS', nameAr: 'نقاط البيع', isAvailable: true, statusBadge: 'Active' }]);
    });

    it('should call POST /api/onboarding/request-otp with normalized phone', () => {
      service.requestOtp('٠١٠٠١٢٣٤٥٦٧').subscribe((res) => {
        expect(res.success).toBeTrue();
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/onboarding/request-otp`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ phoneNumber: '01001234567' });
      req.flush({ success: true, message: 'sent', expiresInSeconds: 300, cooldownSeconds: 60 });
    });

    it('should call POST /api/onboarding/verify-otp with normalized values', () => {
      service.verifyOtp('01001234567', '١٢٣٤٥٦').subscribe((res) => {
        expect(res.success).toBeTrue();
        expect(res.verificationToken).toBe('tok_123');
      });

      const req = httpMock.expectOne(`${environment.apiBaseUrl}/onboarding/verify-otp`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ phoneNumber: '01001234567', code: '123456' });
      req.flush({ success: true, verificationToken: 'tok_123', accountExists: false });
    });
  });
});
