export interface ServiceCatalogDto {
  code: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  icon: string;
  isAvailable: boolean;
  statusBadge: string;
}

export interface BusinessSubtypeDto {
  code: string;
  industryCode: string;
  name: string;
  nameAr: string;
  description?: string;
  descriptionAr?: string;
  displayOrder: number;
  defaultCapabilities: string[];
  defaultConfigurationsJson: string;
}

export interface IndustryDto {
  code: string;
  name: string;
  nameAr: string;
  description?: string;
  descriptionAr?: string;
  icon: string;
  displayOrder: number;
  subtypes: BusinessSubtypeDto[];
}

export interface OnboardingPlanDto {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  monthlyPrice: number;
  annualPrice: number;
  maxProducts: number;
  maxUsers: number;
  maxBranches: number;
  maxMonthlyAiScans: number;
  trialDays: number;
  features: string[];
  isRecommended: boolean;
}

export interface OtpRequestResult {
  success: boolean;
  message: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
  errorCode?: string;
}

export interface OtpVerificationResult {
  success: boolean;
  verificationToken?: string;
  accountExists: boolean;
  existingUserName?: string;
  message?: string;
  errorCode?: string;
}

export interface RegisterTenantRequest {
  serviceCode: string;
  industryCode: string;
  businessSubtypeCode: string;
  selectedCapabilities: string[];
  planCode: string;
  fullName: string;
  phoneNumber: string;
  verificationToken?: string;
  password: string;
  storeName: string;
  currency: string;
  timezone: string;
  logoUrl?: string;
  receiptHeader?: string;
  receiptFooter?: string;
  personalPin: string;
  confirmPersonalPin: string;
}

export interface UserStoreDto {
  tenantId: string;
  storeName: string;
  role: string;
  status: string;
  isActive: boolean;
}

export interface TenantProvisioningResult {
  token: string;
  refreshToken: string;
  expiresAtUtc: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  userId: number;
  fullName: string;
  phoneNumber: string;
  role: string;
  assignedSections: string[];
  sessionId: string;
  availableStores: UserStoreDto[];
  currency?: string;
  timezone?: string;
}
