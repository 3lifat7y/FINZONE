/**
 * Customer Registry & Independent Balance Management Models
 * FINZONE POS System
 * Reference: Implementation-Plans/Frontend/12-CUSTOMERS/CUSTOMERS-MASTER-PLAN.md
 * Invariants: DEC-08 (Decoupled customer balance), DEC-12 (Cairo local timezone).
 */

export interface CustomerDto {
  id: number;
  name: string;
  phoneNumber: string;
  outstandingBalance: number;
  createdAtUtc: string;
  lastModifiedAtUtc?: string | null;
  allergies?: string | null;
  chronicConditions?: string | null;
  insuranceProvider?: string | null;
  discountRate?: number | null;
}

export interface CustomerLookupDto {
  id: number;
  name: string;
  phoneNumber: string;
  outstandingBalance: number;
  allergies?: string | null;
  chronicConditions?: string | null;
  insuranceProvider?: string | null;
  discountRate?: number | null;
}

export interface CustomerBalanceAdjustmentDto {
  id: number;
  customerId: number;
  balanceBefore: number;
  adjustmentAmount: number;
  balanceAfter: number;
  reason: string;
  adjustedAtUtc: string;
  adjustedByUserId: number;
}

export interface CreateCustomerRequest {
  name: string;
  phoneNumber: string;
  initialBalance?: number;
  allergies?: string | null;
  chronicConditions?: string | null;
  insuranceProvider?: string | null;
  discountRate?: number | null;
}

export interface UpdateCustomerRequest {
  name: string;
  phoneNumber: string;
  allergies?: string | null;
  chronicConditions?: string | null;
  insuranceProvider?: string | null;
  discountRate?: number | null;
}

export interface AdjustCustomerBalanceRequest {
  adjustmentAmount: number;
  reason: string;
}
