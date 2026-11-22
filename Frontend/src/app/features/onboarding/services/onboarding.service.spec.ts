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
      expect(service.normalizeDigits('٤٠٦٠')).toBe('4060');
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
    it('should reject PIN with length less than 4 or greater than 6', () => {
      const tooShort = service.validatePinStrength('123');
      expect(tooShort.isValid).toBeFalse();
      expect(tooShort.errorCode).toBe('INVALID_LENGTH');

      const tooLong = service.validatePinStrength('1234567');
      expect(tooLong.isValid).toBeFalse();
      expect(tooLong.errorCode).toBe('INVALID_LENGTH');
    });

    it('should reject repeating digits PIN like 1111, 00000, 999999', () => {
      expect(service.validatePinStrength('1111').isValid).toBeFalse();
      expect(service.validatePinStrength('1111').errorCode).toBe('WEAK_PIN_REPEATING_DIGITS');

      expect(service.validatePinStrength('00000').isValid).toBeFalse();
      expect(service.validatePinStrength('00000').errorCode).toBe('WEAK_PIN_REPEATING_DIGITS');

      expect(service.validatePinStrength('999999').isValid).toBeFalse();
      expect(service.validatePinStrength('999999').errorCode).toBe('WEAK_PIN_REPEATING_DIGITS');
    });

    it('should reject sequential ascending or descending PIN like 1234, 4321, 12345, 654321', () => {
      expect(service.validatePinStrength('1234').isValid).toBeFalse();
      expect(service.validatePinStrength('1234').errorCode).toBe('WEAK_PIN_SEQUENTIAL');

      expect(service.validatePinStrength('4321').isValid).toBeFalse();
      expect(service.validatePinStrength('4321').errorCode).toBe('WEAK_PIN_SEQUENTIAL');

      expect(service.validatePinStrength('12345').isValid).toBeFalse();
      expect(service.validatePinStrength('12345').errorCode).toBe('WEAK_PIN_SEQUENTIAL');

      expect(service.validatePinStrength('654321').isValid).toBeFalse();
      expect(service.validatePinStrength('654321').errorCode).toBe('WEAK_PIN_SEQUENTIAL');
    });

    it('should reject repeating patterns like 1212, 121212, 123123', () => {
      expect(service.validatePinStrength('1212').isValid).toBeFalse();
      expect(service.validatePinStrength('1212').errorCode).toBe('WEAK_PIN_REPEATING_PATTERN');

      expect(service.validatePinStrength('121212').isValid).toBeFalse();
      expect(service.validatePinStrength('121212').errorCode).toBe('WEAK_PIN_REPEATING_PATTERN');

      expect(service.validatePinStrength('123123').isValid).toBeFalse();
      expect(service.validatePinStrength('123123').errorCode).toBe('WEAK_PIN_REPEATING_PATTERN');
    });

    it('should accept arbitrary valid 4, 5, and 6-digit PINs and preserve leading zeros', () => {
      expect(service.validatePinStrength('4060').isValid).toBeTrue();
      expect(service.validatePinStrength('0482').isValid).toBeTrue();
      expect(service.validatePinStrength('08491').isValid).toBeTrue();
      expect(service.validatePinStrength('592814').isValid).toBeTrue();
      expect(service.validatePinStrength('084912').isValid).toBeTrue();
    });

    it('should normalize Eastern Arabic digits before validating', () => {
      // ٤٠٦٠ = 4060 (valid)
      expect(service.validatePinStrength('٤٠٦٠').isValid).toBeTrue();
      // ١٢٣٤ = 1234 (sequential weak PIN rejected)
      expect(service.validatePinStrength('١٢٣٤').isValid).toBeFalse();
      expect(service.validatePinStrength('١٢٣٤').errorCode).toBe('WEAK_PIN_SEQUENTIAL');
      // ٠٠٠٠ = 0000 (repeating weak PIN rejected)
      expect(service.validatePinStrength('٠٠٠٠').isValid).toBeFalse();
      expect(service.validatePinStrength('٠٠٠٠').errorCode).toBe('WEAK_PIN_REPEATING_DIGITS');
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
