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
  membershipId?: string;
  requiresPinEnrollment?: boolean;
  availableStores?: TenantStoreDto[];
}

export interface TenantStoreDto {
  tenantId: string;
  storeName: string;
  role: string;
  isActive: boolean;
  isCurrent: boolean;
  membershipId?: string;
}

export interface SwitchStoreRequest {
  targetTenantId: string;
  operationId: string;
  recoveryChallenge: string;
  deviceId?: string;
}

export interface SwitchStoreResponse {
  token?: string;
  accessToken?: string;
  refreshToken?: string;
  tenantId?: string;
  targetTenantId?: string;
  sessionId?: string;
  targetSessionId?: string;
  expiresAtUtc: string;
  operationId?: string;
}

export interface UnlockTerminalRequest {
  sessionId: string;
  pin: string;
}

export interface LockTerminalRequest {
  sessionId: string;
}

export interface EnrollPersonalPinRequest {
  membershipId: string;
  pin: string;
}

export interface EnrollPinRequest {
  membershipId: string;
  pin: string;
}

export interface ChangePersonalPinRequest {
  currentPin: string;
  newPin: string;
  confirmNewPin: string;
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
