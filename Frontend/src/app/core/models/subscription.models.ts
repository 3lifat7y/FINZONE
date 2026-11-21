export interface SubscriptionPlanDto {
  id: string;
  name: string;
  code: string;
  description?: string;
  monthlyPrice: number;
  annualPrice: number;
  maxProducts: number;
  maxUsers: number;
  maxMonthlyAiScans: number;
  maxBranches: number;
  isActive: boolean;
  trialDays: number;
  features?: string[];
}

export interface SubscriptionDetailsDto {
  id: string;
  tenantId: string;
  status: string; // 'Draft' | 'Trial' | 'Active' | 'PastDue' | 'Suspended' | 'Cancelled' | 'Expired'
  billingCycle: string; // 'Monthly' | 'Annual'
  startDateUtc: string;
  endDateUtc: string;
  trialEndsUtc?: string | null;
  gracePeriodEndsUtc?: string | null;
  autoRenew: boolean;
  plan: SubscriptionPlanDto;
  features: string[];
}

export interface MetricUsageItemDto {
  metricCode: string;
  displayName: string;
  metricType: string; // 'Gauge' | 'Metered'
  currentUsage: number;
  maxLimit: number;
  percentageUsed: number;
  isExhausted: boolean;
  periodEndDateUtc?: string | null;
}

export interface UsageSummaryDto {
  tenantId: string;
  planCode: string;
  planName: string;
  metrics: MetricUsageItemDto[];
}

export interface ManualPaymentConfigurationDto {
  id: string;
  methodCode: string; // 'VodafoneCash' | 'InstaPay' | 'WhatsApp'
  displayName: string;
  accountIdentifier: string;
  accountName: string;
  instructions: string;
  isActive: boolean;
}

export interface PaymentTransactionDto {
  id: string;
  tenantId: string;
  invoiceId: string;
  transactionReference: string;
  providerCode: string;
  providerType: string;
  amount: number;
  currency: string;
  status: string; // 'PendingSubmission' | 'PendingReview' | 'Approved' | 'Rejected' | 'Cancelled'
  senderIdentifier?: string | null;
  externalReference?: string | null;
  proofAttachmentUrl?: string | null;
  submissionNotes?: string | null;
  submittedAtUtc?: string | null;
  reviewedByUserId?: number | null;
  reviewedAtUtc?: string | null;
  reviewNotes?: string | null;
  createdAtUtc: string;
}

export interface SubmitPaymentProofRequest {
  senderIdentifier: string;
  externalReference: string;
  proofAttachmentUrl: string;
  submissionNotes?: string | null;
}

export interface WhatsAppInquiryDto {
  planCode: string;
  planName: string;
  storeName: string;
  targetPhoneNumber: string;
  deepLinkUrl: string;
  formattedMessage: string;
}

export interface PendingPaymentReviewDto {
  transactionId: string;
  tenantId: string;
  tenantName: string;
  invoiceId: string;
  invoiceNumber: string;
  transactionReference: string;
  providerCode: string;
  amount: number;
  currency: string;
  senderIdentifier?: string | null;
  externalReference?: string | null;
  proofAttachmentUrl?: string | null;
  submittedAtUtc?: string | null;
  submissionNotes?: string | null;
}
