/**
 * Authentication and authorization data contracts
 * Supports Multi-User Phone & Password credentials and section-based authorization.
 */

export interface LoginRequest {
  phoneNumber?: string;
  password?: string;
  pin?: string;
}

export interface LoginResponseDto {
  token: string;
  userId: number;
  fullName: string;
  phoneNumber: string;
  role: string;
  assignedSections: string[];
  expiresAtUtc: string;
  username?: string;
  refreshToken?: string;
  tenantId?: string;
  sessionId?: string;
  requiresPinEnrollment?: boolean;
  availableStores?: TenantStoreDto[];
}

export interface TenantStoreDto {
  tenantId: string;
  storeName: string;
  role: string;
  isActive: boolean;
  isCurrent: boolean;
}

export interface SwitchStoreRequest {
  targetTenantId: string;
  operationId?: string;
  challenge?: string;
}

export interface SwitchStoreResponse {
  token: string;
  refreshToken?: string;
  tenantId: string;
  sessionId: string;
  expiresAtUtc: string;
}

export interface UnlockTerminalRequest {
  pin: string;
}

export interface LockTerminalRequest {
  reason?: string;
}

export interface EnrollPinRequest {
  pin: string;
  confirmPin: string;
}

export interface UserProfileDto {
  id: number;
  fullName: string;
  phoneNumber: string;
  role: string;
  isActive: boolean;
  assignedSections: string[];
  createdAtUtc: string;
  username?: string;
}

export interface UpdatePersonalProfileRequest {
  fullName: string;
  phoneNumber: string;
  newPassword?: string;
}

export interface DecodedToken {
  sub?: string;
  name?: string;
  role?: string;
  section?: string | string[];
  phone_number?: string;
  tenant_id?: string;
  membership_id?: string;
  session_id?: string;
  session_version?: number;
  token_version?: number;
  exp?: number;
  nbf?: number;
  iat?: number;
  iss?: string;
  aud?: string;
}
