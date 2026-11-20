/**
 * Settings & System Diagnostics Data Transfer Models
 * Younes Perfumes & Cosmetics POS System
 * Reference: Implementation-Plans/Frontend/16-SETTINGS/SETTINGS-MASTER-PLAN.md
 * Invariants: DEC-13 (Single Shared System PIN), DEC-12 (Cairo local timezone).
 */

export interface ChangePinRequest {
  currentPin: string;
  newPin: string;
}

export interface UserProfileDto {
  id: number;
  username: string;
  fullName?: string;
  phoneNumber?: string;
  role: string;
  isActive: boolean;
  createdAtUtc: string;
}

export interface AutoLockSettingDto {
  autoLockTimeoutMinutes: number;
}

export interface UpdateAutoLockSettingRequest {
  autoLockTimeoutMinutes: number;
}

export interface SystemHealthDto {
  status: string;
  framework: string;
  timestamp: string;
  version: string;
}
