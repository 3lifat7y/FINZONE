/**
 * Physical Inventory Monitoring Models
 * FINZONE POS System
 * Reference: Implementation-Plans/Frontend/11-INVENTORY/INVENTORY-MASTER-PLAN.md
 * Invariants: DEC-11 (Exclusion of unreceived catalog products),
 * Absolute Overselling Prevention (AvailableQuantity >= 0).
 */

export interface InventoryBatchDto {
  id: number;
  productId: number;
  productName: string;
  batchNumber: string;
  expiryDate?: string | null;
  initialQuantity: number;
  remainingQuantity: number;
  purchaseInvoiceId: number;
  receivedAtUtc: string;
  daysUntilExpiry?: number | null;
  isExpired: boolean;
}

export interface InventorySerialUnitDto {
  id: number;
  productId: number;
  productName: string;
  serialNumber: string;
  imei?: string | null;
  status: 'InStock' | 'Sold' | 'Returned' | 'Defective' | string;
  purchaseInvoiceId?: number | null;
  salesInvoiceId?: number | null;
  customerId?: number | null;
  customerName?: string | null;
  warrantyStartUtc?: string | null;
  warrantyExpiryUtc?: string | null;
  notes?: string | null;
}

export interface WarrantyLookupResultDto {
  serialUnitId: number;
  productId: number;
  productName: string;
  serialNumber: string;
  imei?: string | null;
  status: string;
  salesInvoiceId?: number | null;
  salesInvoiceNumber?: string | null;
  customerId?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  warrantyStartUtc?: string | null;
  warrantyExpiryUtc?: string | null;
  isWarrantyActive: boolean;
  daysRemaining: number;
  notes?: string | null;
}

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
  productVariantId?: number | null;
  variantSku?: string | null;
  variantSize?: string | null;
  variantColor?: string | null;
  variantColorHex?: string | null;
  nearestExpiryDate?: string | null;
  activeBatchesCount?: number;
  inStockSerialsCount?: number;
  isService?: boolean;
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
  batches?: InventoryBatchDto[];
  serialUnits?: InventorySerialUnitDto[];
  variantStocks?: InventoryItemDto[];
}
