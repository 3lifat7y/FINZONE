import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, EMPTY, of } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface RestaurantTableDto {
  id: number;
  tableNumber: string;
  name: string;
  zone: string;
  capacity: number;
  status: 'Available' | 'Occupied' | 'Reserved' | string;
  activeDraftId?: number | null;
}

export interface UpsertRestaurantTableRequest {
  id?: number | null;
  tableNumber: string;
  name: string;
  zone: string;
  capacity: number;
  status?: string | null;
  activeDraftId?: number | null;
}

export interface KitchenOrderTicketDto {
  id: number;
  orderNumber: string;
  salesInvoiceId?: number | null;
  restaurantTableId?: number | null;
  tableName?: string | null;
  station: string;
  status: 'Pending' | 'Preparing' | 'Ready' | 'Served' | string;
  notes?: string | null;
  itemsSnapshotJson: string;
  createdAtUtc: string;
  completedAtUtc?: string | null;
}

export interface RestaurantModifierOptionDto {
  id: number;
  name: string;
  extraPrice: number;
  isAvailable: boolean;
  displayOrder: number;
}

export interface RestaurantModifierGroupDto {
  id: number;
  name: string;
  selectionType: 'Single' | 'Multiple' | string;
  isRequired: boolean;
  displayOrder: number;
  isActive: boolean;
  options: RestaurantModifierOptionDto[];
}

export interface ModifierOptionInput {
  name: string;
  extraPrice: number;
  isAvailable: boolean;
  displayOrder: number;
}

export interface UpsertRestaurantModifierGroupRequest {
  id?: number | null;
  name: string;
  selectionType: 'Single' | 'Multiple';
  isRequired: boolean;
  displayOrder: number;
  isActive: boolean;
  options: ModifierOptionInput[];
}

export interface PromotionRuleDto {
  id: number;
  name: string;
  productId?: number | null;
  productName?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  ruleType: 'MultiBuy' | 'QuantityDiscount' | string;
  requiredQuantity: number;
  promoPrice: number;
  discountPercentage: number;
  startsAtUtc?: string | null;
  endsAtUtc?: string | null;
  isActive: boolean;
}

export interface CreatePromotionRuleRequest {
  name: string;
  productId?: number | null;
  categoryId?: number | null;
  ruleType: 'MultiBuy' | 'QuantityDiscount';
  requiredQuantity: number;
  promoPrice: number;
  discountPercentage: number;
  startsAtUtc?: string | null;
  endsAtUtc?: string | null;
}

export interface ProductVariantDto {
  id: number;
  productId: number;
  size: string;
  color: string;
  colorHex?: string | null;
  variantSku: string;
  priceOverride?: number | null;
  isActive: boolean;
  availableQuantity: number;
}

export interface ProductVariantInput {
  size: string;
  color: string;
  variantSku: string;
  colorHex?: string | null;
  priceOverride?: number | null;
  isActive?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class IndustrySpecializationService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly restaurantUrl = `${environment.apiBaseUrl}/restaurant`;
  private readonly promotionsUrl = `${environment.apiBaseUrl}/promotions`;
  private readonly productsUrl = `${environment.apiBaseUrl}/products`;

  getTables(): Observable<RestaurantTableDto[]> {
    return this.http ? this.http.get<RestaurantTableDto[]>(`${this.restaurantUrl}/tables`) : of([]);
  }

  upsertTable(req: UpsertRestaurantTableRequest): Observable<RestaurantTableDto> {
    return this.http ? this.http.post<RestaurantTableDto>(`${this.restaurantUrl}/tables`, req) : EMPTY;
  }

  deleteTable(id: number): Observable<void> {
    return this.http ? this.http.delete<void>(`${this.restaurantUrl}/tables/${id}`) : EMPTY;
  }

  getKitchenOrders(status?: string): Observable<KitchenOrderTicketDto[]> {
    if (!this.http) return of([]);
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    return this.http.get<KitchenOrderTicketDto[]>(`${this.restaurantUrl}/kds`, { params });
  }

  createKitchenOrder(req: {
    itemsSnapshotJson: string;
    station?: string;
    salesInvoiceId?: number | null;
    restaurantTableId?: number | null;
    tableName?: string | null;
    notes?: string | null;
  }): Observable<KitchenOrderTicketDto> {
    return this.http ? this.http.post<KitchenOrderTicketDto>(`${this.restaurantUrl}/kds`, req) : EMPTY;
  }

  updateKitchenOrderStatus(id: number, status: string): Observable<KitchenOrderTicketDto> {
    return this.http ? this.http.patch<KitchenOrderTicketDto>(`${this.restaurantUrl}/kds/${id}/status`, { status }) : EMPTY;
  }

  getModifierGroups(activeOnly: boolean = false): Observable<RestaurantModifierGroupDto[]> {
    if (!this.http) return of([]);
    let params = new HttpParams();
    if (activeOnly) params = params.set('activeOnly', 'true');
    return this.http.get<RestaurantModifierGroupDto[]>(`${this.restaurantUrl}/modifiers`, { params });
  }

  upsertModifierGroup(req: UpsertRestaurantModifierGroupRequest): Observable<RestaurantModifierGroupDto> {
    return this.http ? this.http.post<RestaurantModifierGroupDto>(`${this.restaurantUrl}/modifiers`, req) : EMPTY;
  }

  deleteModifierGroup(id: number): Observable<void> {
    return this.http ? this.http.delete<void>(`${this.restaurantUrl}/modifiers/${id}`) : EMPTY;
  }

  seedDefaultModifierGroups(): Observable<RestaurantModifierGroupDto[]> {
    return this.http ? this.http.post<RestaurantModifierGroupDto[]>(`${this.restaurantUrl}/modifiers/seed-defaults`, {}) : of([]);
  }

  getPromotions(activeOnly: boolean = false): Observable<PromotionRuleDto[]> {
    if (!this.http) return of([]);
    const params = new HttpParams().set('activeOnly', activeOnly);
    return this.http.get<PromotionRuleDto[]>(this.promotionsUrl, { params });
  }

  createPromotion(req: CreatePromotionRuleRequest): Observable<PromotionRuleDto> {
    return this.http ? this.http.post<PromotionRuleDto>(this.promotionsUrl, req) : EMPTY;
  }

  togglePromotion(id: number, isActive: boolean): Observable<PromotionRuleDto> {
    return this.http ? this.http.patch<PromotionRuleDto>(`${this.promotionsUrl}/${id}/toggle`, { isActive }) : EMPTY;
  }

  deletePromotion(id: number): Observable<void> {
    return this.http ? this.http.delete<void>(`${this.promotionsUrl}/${id}`) : EMPTY;
  }

  getProductVariants(productId: number): Observable<ProductVariantDto[]> {
    return this.http ? this.http.get<ProductVariantDto[]>(`${this.productsUrl}/${productId}/variants`) : of([]);
  }

  saveProductVariants(productId: number, variants: ProductVariantInput[]): Observable<ProductVariantDto[]> {
    return this.http ? this.http.post<ProductVariantDto[]>(`${this.productsUrl}/${productId}/variants`, variants) : of([]);
  }
}
