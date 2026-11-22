export type SalesVisibilityScope = 'AllSales' | 'OwnSalesOnly';

export interface UserSummaryDto {
  id: number;
  fullName: string;
  phoneNumber: string;
  role: string;
  isActive: boolean;
  assignedSections: string[];
  createdAtUtc: string;
  username?: string;
  salesVisibilityScope?: SalesVisibilityScope;
}

export interface UserListResponseDto {
  totalCount: number;
  items: UserSummaryDto[];
  pageNumber: number;
  pageSize: number;
}

export interface SectionMetadataDto {
  key: string;
  title: string;
  description: string;
}

export interface CreateUserRequest {
  fullName: string;
  phoneNumber: string;
  password: string;
  assignedSections?: string[];
  role?: string;
  salesVisibilityScope?: SalesVisibilityScope;
}

export interface UpdateUserRequest {
  fullName: string;
  phoneNumber: string;
  newPassword?: string;
  assignedSections?: string[];
  isActive?: boolean;
  salesVisibilityScope?: SalesVisibilityScope;
}
