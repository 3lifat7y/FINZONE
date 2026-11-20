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
  exp?: number;
  nbf?: number;
  iat?: number;
  iss?: string;
  aud?: string;
}
