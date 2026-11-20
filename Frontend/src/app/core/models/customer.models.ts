/**
 * Customer Registry & Independent Balance Management Models
 * Younes Perfumes & Cosmetics POS System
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
}

export interface CustomerLookupDto {
  id: number;
  name: string;
  phoneNumber: string;
  outstandingBalance: number;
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
}

export interface UpdateCustomerRequest {
  name: string;
  phoneNumber: string;
}

export interface AdjustCustomerBalanceRequest {
  adjustmentAmount: number;
  reason: string;
}
