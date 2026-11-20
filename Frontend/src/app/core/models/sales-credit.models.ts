/**
 * Sales Credit & Subsequent Invoice Payment Models
 * Younes Perfumes & Cosmetics POS System
 * Reference: Implementation-Plans/Frontend/09-SALES-CREDIT/SALES-CREDIT-MASTER-PLAN.md
 * Invariants: DEC-04 (No duplicate sale), DEC-07 (9-field thermal receipt),
 * DEC-08 (Decoupled customer balance), DEC-12 (Cairo local timezone).
 */

export interface AddPaymentRequest {
  amount: number;
  paymentMethod: 'Cash' | 'ElectronicWallet';
}

export interface PaymentResultDto {
  paymentId: number;
  invoiceId: number;
  amount: number;
  paymentMethod: string;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: string;
}
