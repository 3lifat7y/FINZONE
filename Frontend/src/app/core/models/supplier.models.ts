/**
 * Suppliers Master Data Models
 * Reference: Implementation-Plans/Frontend/17-API-INTEGRATION/FRONTEND-BACKEND-API-MAPPING.md
 */
export interface SupplierDto {
  id: number;
  name: string;
  contactPerson: string | null;
  phoneNumber: string | null;
  address: string | null;
  createdAtUtc: string;
  lastModifiedAtUtc: string | null;
}

export interface CreateSupplierRequest {
  name: string;
  contactPerson?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
}

export interface UpdateSupplierRequest {
  name: string;
  contactPerson?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
}
