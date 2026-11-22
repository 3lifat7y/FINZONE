import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ServiceCatalogDto,
  IndustryDto,
  OnboardingPlanDto,
  OtpRequestResult,
  OtpVerificationResult,
  RegisterTenantRequest,
  TenantProvisioningResult
} from '../models/onboarding.models';

@Injectable({
  providedIn: 'root'
})
export class OnboardingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/onboarding`;

  getServices(): Observable<ServiceCatalogDto[]> {
    return this.http.get<ServiceCatalogDto[]>(`${this.baseUrl}/services`);
  }

  getIndustries(): Observable<IndustryDto[]> {
    return this.http.get<IndustryDto[]>(`${this.baseUrl}/industries`);
  }

  getPlans(): Observable<OnboardingPlanDto[]> {
    return this.http.get<OnboardingPlanDto[]>(`${this.baseUrl}/plans`);
  }

  requestOtp(phoneNumber: string): Observable<OtpRequestResult> {
    const normalized = this.normalizeDigits(phoneNumber);
    return this.http.post<OtpRequestResult>(`${this.baseUrl}/request-otp`, { phoneNumber: normalized });
  }

  verifyOtp(phoneNumber: string, code: string): Observable<OtpVerificationResult> {
    const normalizedPhone = this.normalizeDigits(phoneNumber);
    const normalizedCode = this.normalizeDigits(code);
    return this.http.post<OtpVerificationResult>(`${this.baseUrl}/verify-otp`, {
      phoneNumber: normalizedPhone,
      code: normalizedCode
    });
  }

  register(payload: RegisterTenantRequest): Observable<TenantProvisioningResult> {
    const normalized: RegisterTenantRequest = {
      ...payload,
      phoneNumber: this.normalizeDigits(payload.phoneNumber),
      personalPin: this.normalizeDigits(payload.personalPin),
      confirmPersonalPin: this.normalizeDigits(payload.confirmPersonalPin)
    };
    return this.http.post<TenantProvisioningResult>(`${this.baseUrl}/register`, normalized);
  }

  /**
   * Normalizes Eastern Arabic (٠-٩) and Persian (۰-۹) numerals into standard ASCII digits (0-9).
   */
  normalizeDigits(input: string): string {
    if (!input) return '';
    return input
      .replace(/[٠۰]/g, '0')
      .replace(/[١۱]/g, '1')
      .replace(/[٢۲]/g, '2')
      .replace(/[٣۳]/g, '3')
      .replace(/[٤۴]/g, '4')
      .replace(/[٥۵]/g, '5')
      .replace(/[٦۶]/g, '6')
      .replace(/[٧۷]/g, '7')
      .replace(/[٨۸]/g, '8')
      .replace(/[٩۹]/g, '9')
      .trim();
  }

  /**
   * Validates that the candidate Personal PIN is 4 to 6 decimal digits and meets security policies:
   * - Length between 4 and 6 decimal digits.
   * - No repeated identical digits (e.g. 1111, 00000, 999999).
   * - No ascending or descending sequential digits (e.g. 1234, 4321, 12345, 654321).
   * - No repeating pattern sequences (e.g. 1212, 121212, 123123).
   */
  validatePinStrength(pin: string): { isValid: boolean; errorCode?: string; errorMessage?: string } {
    if (!pin) {
      return { isValid: false, errorCode: 'INVALID_LENGTH', errorMessage: 'رمز PIN يجب أن يتكون من 4 إلى 6 أرقام.' };
    }

    const normalized = this.normalizeDigits(pin);
    if (!/^\d{4,6}$/.test(normalized)) {
      return { isValid: false, errorCode: 'INVALID_LENGTH', errorMessage: 'رمز PIN يجب أن يتكون من 4 إلى 6 أرقام.' };
    }

    // 1. Repeated digits check (e.g. 1111, 00000, 999999)
    if (/^(\d)\1+$/.test(normalized)) {
      return { isValid: false, errorCode: 'WEAK_PIN_REPEATING_DIGITS', errorMessage: 'رمز PIN لا يمكن أن يتكون من أرقام متطابقة بالكامل.' };
    }

    // 2. Sequential digits check (e.g. 1234, 4321, 12345, 654321)
    const ascSeq = '0123456789';
    const descSeq = '9876543210';
    if (ascSeq.includes(normalized) || descSeq.includes(normalized)) {
      return { isValid: false, errorCode: 'WEAK_PIN_SEQUENTIAL', errorMessage: 'رمز PIN لا يمكن أن يكون تسلسلاً تصاعدياً أو تنازلياً متتالياً.' };
    }

    // 3. Repeating patterns (e.g. 1212, 121212, 123123)
    if (normalized.length === 4 && normalized.slice(0, 2) === normalized.slice(2, 4)) {
      return { isValid: false, errorCode: 'WEAK_PIN_REPEATING_PATTERN', errorMessage: 'رمز PIN لا يمكن أن يتكون من نمط مكرر.' };
    }
    if (normalized.length === 6) {
      if ((normalized.slice(0, 2) === normalized.slice(2, 4) && normalized.slice(0, 2) === normalized.slice(4, 6)) ||
          normalized.slice(0, 3) === normalized.slice(3, 6)) {
        return { isValid: false, errorCode: 'WEAK_PIN_REPEATING_PATTERN', errorMessage: 'رمز PIN لا يمكن أن يتكون من نمط مكرر.' };
      }
    }

    return { isValid: true };
  }
}
