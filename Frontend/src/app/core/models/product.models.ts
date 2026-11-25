/**
 * Product Catalog & Barcode Engine Models
 * Reference: Implementation-Plans/Frontend/10-PRODUCTS/PRODUCTS-MASTER-PLAN.md
 */

export interface ProductDto {
  id: number;
  name: string;
  categoryId: number | null;
  categoryName: string | null;
  supplierId: number | null;
  supplierName: string | null;
  defaultPurchasePrice: number;
  sellingPrice: number;
  barcodeNumber: string | null;
  barcodeFormat?: string | null;
  barcodeSource?: string | null;
  createdAtUtc: string;
  lastModifiedAtUtc: string | null;
  attributesJson?: string | null;
  productKind?: 'StockItem' | 'MenuDish' | 'Service' | null;
  allowOpenPrice?: boolean;
}

export interface CreateProductRequest {
  name: string;
  categoryId: number | null;
  supplierId: number | null;
  defaultPurchasePrice: number;
  sellingPrice: number;
  attributesJson?: string | null;
  productKind?: 'StockItem' | 'MenuDish' | 'Service' | null;
  externalBarcode?: string | null;
  allowOpenPrice?: boolean;
}

export interface UpdateProductRequest {
  name: string;
  categoryId: number | null;
  supplierId: number | null;
  defaultPurchasePrice: number;
  sellingPrice: number;
  attributesJson?: string | null;
  productKind?: 'StockItem' | 'MenuDish' | 'Service' | null;
  allowOpenPrice?: boolean;
}

export interface BarcodeDto {
  productId: number;
  barcodeNumber: string;
  barcodeFormat: string;
  barcodeImageBase64: string;
  isNewlyAssigned: boolean;
  barcodeSource?: string | null;
}

export interface BarcodeLabelDto {
  productName: string;
  sellingPrice: number;
  barcodeImageBase64: string;
  barcodeNumber: string;
  barcodeFormat?: string | null;
  barcodeSource?: string | null;
  attributesJson?: string | null;
}

export interface GenerateBarcodeRequest {
  confirmReplacement?: boolean;
  replacementReason?: string | null;
}

export interface RegisterManualBarcodeRequest {
  barcodeNumber: string;
  replacementReason?: string | null;
}

export interface ProductStockDto {
  productId: number;
  productName: string;
  availableQuantity: number;
  lastUpdatedUtc: string;
}

/**
 * Normalizes barcode image source string to a valid Data URI without duplicate prefixes.
 * Handles both raw Base64 and pre-formatted data URIs seamlessly.
 */
export function formatBarcodeImageSrc(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/png;base64,data:image/png;base64,')) {
    return trimmed.replace('data:image/png;base64,', '');
  }
  if (trimmed.startsWith('data:')) {
    return trimmed;
  }
  return 'data:image/png;base64,' + trimmed;
}
