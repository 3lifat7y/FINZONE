/**
 * Physical Inventory Monitoring Models
 * Younes Perfumes & Cosmetics POS System
 * Reference: Implementation-Plans/Frontend/11-INVENTORY/INVENTORY-MASTER-PLAN.md
 * Invariants: DEC-11 (Exclusion of unreceived catalog products),
 * Absolute Overselling Prevention (AvailableQuantity >= 0).
 */

export interface InventoryItemDto {
  id: number;
  productId: number;
  productName: string;
  barcodeNumber: string | null;
  categoryId: number | null;
  categoryName: string | null;
  supplierId: number | null;
  supplierName: string | null;
  sellingPrice: number;
  availableQuantity: number;
  lastUpdatedUtc: string;
}

export interface InventoryFilterParams {
  barcode?: string | null;
  productName?: string | null;
  categoryId?: number | null;
  supplierId?: number | null;
}

export interface ProductStockDto {
  productId: number;
  productName: string;
  availableQuantity: number;
  lastUpdatedUtc: string;
}
