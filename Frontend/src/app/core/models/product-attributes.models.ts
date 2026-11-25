import { normalizeIndustryCode } from '../services/industry-context.service';

export type ProductKind = 'StockItem' | 'MenuDish' | 'Service';

export interface RestaurantSizeOption {
  name: string;
  extraPrice: number;
}

export interface FashionColorOption {
  name: string;
  hex: string;
}

export interface FashionVariantSku {
  size: string;
  color: string;
  colorHex?: string;
  sku: string;
}

export interface ProductAttributesPayload {
  productKind?: ProductKind;
  allowOpenPrice?: boolean;
  isService?: boolean;
  unitOfMeasure?: string;

  // Restaurant & Cafe
  preparationStation?: 'HotKitchen' | 'ColdBar' | 'Bakery' | 'Grill' | string;
  sizes?: RestaurantSizeOption[];
  modifierGroups?: string[];
  icon?: string;
  isBestSeller?: boolean;

  // Supermarket & Groceries
  isScaleItem?: boolean;
  pluCode?: string;
  defaultTareGrams?: number;
  requiresExpiryTracking?: boolean;
  isQuickKey?: boolean;

  // Fashion & Apparel
  brand?: string;
  styleCode?: string;
  season?: string;
  material?: string;
  availableSizes?: string[];
  availableColors?: FashionColorOption[];
  variants?: FashionVariantSku[];

  // Pharmacy & Healthcare
  activeIngredient?: string;
  concentration?: string;
  dosageForm?: string;
  manufacturer?: string;
  stripsPerBox?: number;
  tabsPerStrip?: number;
  requiresPrescription?: boolean;

  // Electronics & Devices
  model?: string;
  ram?: string;
  storage?: string;
  color?: string;
  requiresSerial?: boolean;
  warrantyMonths?: number;
  warrantyAgent?: string;
  warrantyTerms?: string;
}

export interface ProductAttributeBadge {
  label: string;
  value: string;
  tone?: 'gold' | 'green' | 'blue' | 'pink' | 'amber';
}

export function parseProductAttributes(json?: string | null): ProductAttributesPayload {
  if (!json || typeof json !== 'string' || !json.trim()) {
    return {};
  }

  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as ProductAttributesPayload)
      : {};
  } catch {
    return {};
  }
}

export function serializeProductAttributes(payload: ProductAttributesPayload): string | null {
  const cleaned: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    cleaned[key] = value;
  }

  if (Object.keys(cleaned).length === 0) {
    return null;
  }

  return JSON.stringify(cleaned);
}

export function isStockExemptProduct(
  attributesJson?: string | null,
  explicitProductKind?: string | null
): boolean {
  if (explicitProductKind === 'MenuDish' || explicitProductKind === 'Service') {
    return true;
  }
  const attrs = parseProductAttributes(attributesJson);
  return attrs.productKind === 'MenuDish' || attrs.productKind === 'Service' || attrs.isService === true;
}

export function extractFashionTagInfo(attributesJson?: string | null): {
  styleCode: string;
  brand: string;
  sizes: string[];
  colors: FashionColorOption[];
  variants: FashionVariantSku[];
} {
  const attrs = parseProductAttributes(attributesJson);
  return {
    styleCode: attrs.styleCode || '',
    brand: attrs.brand || '',
    sizes: Array.isArray(attrs.availableSizes) ? attrs.availableSizes : [],
    colors: Array.isArray(attrs.availableColors) ? attrs.availableColors : [],
    variants: Array.isArray(attrs.variants) ? attrs.variants : []
  };
}

const STATION_LABELS: Record<string, string> = {
  HotKitchen: 'مطبخ ساخن',
  ColdBar: 'بار العصائر والكافيه',
  Bakery: 'مخبوزات وحلويات',
  Grill: 'مشويات'
};

export function formatProductAttributeBadges(
  json?: string | null,
  industryCode?: string | null
): ProductAttributeBadge[] {
  const attrs = parseProductAttributes(json);
  const badges: ProductAttributeBadge[] = [];
  const normIndustry = normalizeIndustryCode(industryCode);

  if (attrs.productKind === 'MenuDish') {
    badges.push({ label: 'نوع الصنف', value: 'وجبة / مشروب منيو (بدون رصيد مخزني)', tone: 'amber' });
  } else if (attrs.productKind === 'Service' || attrs.isService) {
    badges.push({ label: 'نوع البند', value: 'خدمة فورية بدون مخزون', tone: 'blue' });
  }

  if (attrs.allowOpenPrice) {
    badges.push({ label: 'التسعير', value: 'سعر مفتوح عند الكاشير', tone: 'gold' });
  }

  if (attrs.unitOfMeasure) {
    badges.push({ label: 'وحدة القياس', value: attrs.unitOfMeasure, tone: 'blue' });
  }

  // Restaurant
  if (attrs.preparationStation) {
    badges.push({
      label: 'محطة التحضير',
      value: STATION_LABELS[attrs.preparationStation] || attrs.preparationStation,
      tone: 'amber'
    });
  }
  if (attrs.isBestSeller) {
    badges.push({ label: 'الترشيح', value: 'الأكثر طلباً ⭐', tone: 'gold' });
  }
  if (attrs.sizes && attrs.sizes.length > 0) {
    badges.push({
      label: 'الأحجام المتاحة',
      value: attrs.sizes.map((s) => `${s.name} (+${s.extraPrice})`).join(' • '),
      tone: 'gold'
    });
  }
  if (attrs.modifierGroups && attrs.modifierGroups.length > 0) {
    badges.push({ label: 'الإضافات', value: attrs.modifierGroups.join('، '), tone: 'amber' });
  }

  // Supermarket
  if (attrs.isScaleItem) {
    const pluText = attrs.pluCode ? `PLU: ${attrs.pluCode}` : 'صنف ميزان';
    const tareText = attrs.defaultTareGrams ? ` (عبوة ${attrs.defaultTareGrams} جم)` : '';
    badges.push({ label: 'الميزان', value: `${pluText}${tareText}`, tone: 'green' });
  }
  if (attrs.isQuickKey) {
    badges.push({ label: 'اختصار الكاشير', value: 'مثبت في المتفرقات السريعة', tone: 'green' });
  }

  // Fashion
  if (attrs.brand && (normIndustry === 'RETAIL_FASHION' || attrs.styleCode || attrs.availableSizes?.length)) {
    badges.push({ label: 'الماركة', value: attrs.brand, tone: 'pink' });
  }
  if (attrs.styleCode) {
    badges.push({ label: 'كود الموديل', value: attrs.styleCode, tone: 'pink' });
  }
  if (attrs.season) {
    badges.push({ label: 'الموسم', value: attrs.season, tone: 'pink' });
  }
  if (attrs.material) {
    badges.push({ label: 'الخامة', value: attrs.material, tone: 'pink' });
  }
  if (attrs.availableSizes && attrs.availableSizes.length > 0) {
    badges.push({ label: 'المقاسات', value: attrs.availableSizes.join(' - '), tone: 'pink' });
  }
  if (attrs.availableColors && attrs.availableColors.length > 0) {
    badges.push({
      label: 'الألوان',
      value: attrs.availableColors.map((c) => c.name).join('، '),
      tone: 'pink'
    });
  }
  if (attrs.variants && attrs.variants.length > 0) {
    badges.push({ label: 'مصفوفة المتغيرات', value: `${attrs.variants.length} SKU فرعي`, tone: 'gold' });
  }

  // Pharmacy
  if (attrs.activeIngredient) {
    badges.push({ label: 'المادة الفعالة', value: attrs.activeIngredient, tone: 'green' });
  }
  if (attrs.concentration) {
    badges.push({ label: 'التركيز', value: attrs.concentration, tone: 'green' });
  }
  if (attrs.dosageForm) {
    badges.push({ label: 'الشكل الصيدلاني', value: attrs.dosageForm, tone: 'green' });
  }
  if (attrs.manufacturer) {
    badges.push({ label: 'الشركة المصنعة', value: attrs.manufacturer, tone: 'green' });
  }
  if (attrs.stripsPerBox || attrs.tabsPerStrip) {
    badges.push({
      label: 'إعداد التجزئة',
      value: `${attrs.stripsPerBox || 1} شريط × ${attrs.tabsPerStrip || 1} قرص`,
      tone: 'green'
    });
  }
  if (attrs.requiresExpiryTracking) {
    badges.push({ label: 'الصلاحية', value: 'تتبع تاريخ صلاحية إلزامي عند التوريد', tone: 'amber' });
  }
  if (attrs.requiresPrescription) {
    badges.push({ label: 'الصرف', value: 'يُصرف بروشتة طبية فقط', tone: 'amber' });
  }

  // Electronics
  if (attrs.brand && (normIndustry === 'ELECTRONICS' || attrs.model || attrs.requiresSerial !== undefined)) {
    badges.push({ label: 'الماركة', value: attrs.brand, tone: 'blue' });
  }
  if (attrs.model) {
    badges.push({ label: 'الموديل', value: attrs.model, tone: 'blue' });
  }
  const techSpecs = [attrs.ram, attrs.storage, attrs.color].filter(Boolean).join(' / ');
  if (techSpecs) {
    badges.push({ label: 'المواصفات الفنية', value: techSpecs, tone: 'blue' });
  }
  if (attrs.requiresSerial) {
    badges.push({ label: 'تتبع IMEI / السيريال', value: 'إلزامي لكل وحدة عند البيع والتوريد', tone: 'amber' });
  }
  if (attrs.warrantyMonths && attrs.warrantyMonths > 0) {
    const agent = attrs.warrantyAgent ? ` (${attrs.warrantyAgent})` : '';
    badges.push({ label: 'الضمان', value: `${attrs.warrantyMonths} شهراً${agent}`, tone: 'green' });
  }

  return badges;
}
