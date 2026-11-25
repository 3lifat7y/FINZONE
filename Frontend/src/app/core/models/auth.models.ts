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
  pinLength?: number | null;
  needsPinReEnrollment?: boolean;
  isLocked?: boolean;
  requiresPinEnrollment?: boolean;
  availableStores?: TenantStoreDto[];
  currency?: string;
  timezone?: string;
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
  currency?: string;
  timezone?: string;
}

export interface UnlockTerminalRequest {
  sessionId: string;
  pin: string;
}

export interface UnlockTerminalWithPasswordRequest {
  sessionId: string;
  password: string;
}

export interface LockTerminalRequest {
  sessionId: string;
}

export interface EnrollPersonalPinRequest {
  membershipId: string;
  pin: string;
}

export interface EnrollPersonalPinResponse {
  token: string;
  refreshToken: string;
  expiresAtUtc: string;
  sessionId: string;
  membershipId: string;
  tenantId: string;
}

export interface TerminalStatusDto {
  sessionId: string;
  tenantId: string;
  storeName: string;
  membershipId: string;
  userId: number;
  fullName: string;
  phoneNumber: string;
  role: string;
  isLocked: boolean;
  isActive: boolean;
  isLockedOut: boolean;
  lockoutRemainingSeconds: number | null;
  requiresPinEnrollment: boolean;
  pinLength?: number | null;
  needsPinReEnrollment?: boolean;
  currency?: string;
  timezone?: string;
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
