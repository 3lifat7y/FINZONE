import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, catchError, throwError, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  SubscriptionDetailsDto,
  UsageSummaryDto,
  ManualPaymentConfigurationDto,
  PaymentTransactionDto,
  SubmitPaymentProofRequest,
  WhatsAppInquiryDto,
  PendingPaymentReviewDto,
  SubscriptionPlanDto
} from '../models/subscription.models';

@Injectable({
  providedIn: 'root'
})
export class SubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.backendUrl;

  readonly subscription = signal<SubscriptionDetailsDto | null>(null);
  readonly usage = signal<UsageSummaryDto | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  readonly entitledFeatures = computed(() => {
    const sub = this.subscription();
    return sub ? sub.features.map(f => f.toLowerCase()) : [];
  });

  readonly isSubscriptionOperational = computed(() => {
    const sub = this.subscription();
    if (!sub) return false;
    const now = new Date().toISOString();

    if (sub.status === 'Active') return true;
    if (sub.status === 'Trial') return !sub.trialEndsUtc || now <= sub.trialEndsUtc;
    if (sub.status === 'PastDue') return !sub.gracePeriodEndsUtc || now <= sub.gracePeriodEndsUtc;
    if (sub.status === 'Cancelled') return now <= sub.endDateUtc;

    return false;
  });

  loadCurrentSubscription(): Observable<SubscriptionDetailsDto> {
    this.isLoading.set(true);
    this.error.set(null);

    return this.http.get<SubscriptionDetailsDto>(`${this.baseUrl}/api/tenant/subscription`).pipe(
      tap(sub => {
        this.subscription.set(sub);
        this.isLoading.set(false);
      }),
      catchError(err => {
        this.isLoading.set(false);
        this.error.set(err?.error?.detail || err?.message || 'Failed to load subscription details');
        return throwError(() => err);
      })
    );
  }

  loadUsageSummary(): Observable<UsageSummaryDto> {
    return this.http.get<UsageSummaryDto>(`${this.baseUrl}/api/tenant/usage/summary`).pipe(
      tap(usage => this.usage.set(usage)),
      catchError(err => {
        this.error.set(err?.error?.detail || err?.message || 'Failed to load usage summary');
        return throwError(() => err);
      })
    );
  }

  getPaymentMethods(): Observable<ManualPaymentConfigurationDto[]> {
    return this.http.get<ManualPaymentConfigurationDto[]>(`${this.baseUrl}/api/tenant/payments/methods`);
  }

  initiatePayment(invoiceId: string, methodCode: string): Observable<PaymentTransactionDto> {
    return this.http.post<PaymentTransactionDto>(
      `${this.baseUrl}/api/tenant/invoices/${invoiceId}/initiate-payment`,
      { methodCode }
    );
  }

  submitPaymentProof(transactionRef: string, request: SubmitPaymentProofRequest): Observable<PaymentTransactionDto> {
    return this.http.post<PaymentTransactionDto>(
      `${this.baseUrl}/api/tenant/payments/${transactionRef}/submit-proof`,
      request
    );
  }

  getPaymentStatus(transactionRef: string): Observable<PaymentTransactionDto> {
    return this.http.get<PaymentTransactionDto>(
      `${this.baseUrl}/api/tenant/payments/${transactionRef}`
    );
  }

  getWhatsAppInquiry(planCode: string): Observable<WhatsAppInquiryDto> {
    const params = new HttpParams().set('planCode', planCode);
    return this.http.get<WhatsAppInquiryDto>(
      `${this.baseUrl}/api/tenant/payments/whatsapp-inquiry`,
      { params }
    );
  }

  // SuperAdmin Platform Operations
  getPendingPaymentReviews(page = 1, pageSize = 20): Observable<{ items: PendingPaymentReviewDto[]; totalCount: number }> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    return this.http.get<{ items: PendingPaymentReviewDto[]; totalCount: number }>(
      `${this.baseUrl}/api/platform/payments/pending-review`,
      { params }
    );
  }

  approvePayment(transactionId: string, approvalNotes?: string): Observable<PaymentTransactionDto> {
    return this.http.post<PaymentTransactionDto>(
      `${this.baseUrl}/api/platform/payments/${transactionId}/approve`,
      { approvalNotes }
    ).pipe(
      tap(() => this.loadCurrentSubscription().subscribe())
    );
  }

  rejectPayment(transactionId: string, rejectionReason: string): Observable<PaymentTransactionDto> {
    return this.http.post<PaymentTransactionDto>(
      `${this.baseUrl}/api/platform/payments/${transactionId}/reject`,
      { rejectionReason }
    );
  }

  grantAdministrativeSubscription(tenantId: string, planCode: string, durationDays: number, grantReason?: string): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/api/platform/tenants/${tenantId}/grant-subscription`,
      { planCode, durationDays, grantReason }
    );
  }

  getAllPlatformPlans(): Observable<SubscriptionPlanDto[]> {
    return this.http.get<SubscriptionPlanDto[]>(`${this.baseUrl}/api/platform/subscription-plans`);
  }

  hasFeature(featureCode: string): boolean {
    if (!featureCode) return true;
    const normalized = featureCode.trim().toLowerCase();
    return this.entitledFeatures().includes(normalized);
  }
}
