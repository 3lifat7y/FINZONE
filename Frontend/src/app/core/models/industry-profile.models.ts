export interface StoreIndustryProfileDto {
  tenantId: string;
  storeName: string;
  industryCode: string;
  industryNameAr: string;
  industryNameEn: string;
  subtypeCode: string;
  subtypeNameAr: string;
  subtypeNameEn: string;
  icon?: string | null;
  capabilities: string[];
  customConfigurationsJson?: string | null;
  hasValidProfile: boolean;
}
