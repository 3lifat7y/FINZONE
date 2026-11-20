/**
 * Categories Master Data Models
 * Reference: Implementation-Plans/Frontend/14-CATEGORIES/CATEGORIES-MASTER-PLAN.md
 */
export interface CategoryDto {
  id: number;
  name: string;
  description: string | null;
  createdAtUtc: string;
  lastModifiedAtUtc: string | null;
}

export interface CreateCategoryRequest {
  name: string;
  description?: string | null;
}

export interface UpdateCategoryRequest {
  name: string;
  description?: string | null;
}
