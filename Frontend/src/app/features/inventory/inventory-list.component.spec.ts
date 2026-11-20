import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InventoryListComponent } from './inventory-list.component';
import { InventoryService } from '../../core/services/inventory.service';
import { CategoriesService } from '../../core/services/categories.service';
import { SuppliersService } from '../../core/services/suppliers.service';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { InventoryItemDto } from '../../core/models/inventory.models';

describe('InventoryListComponent', () => {
  let component: InventoryListComponent;
  let fixture: ComponentFixture<InventoryListComponent>;
  let inventoryServiceSpy: jasmine.SpyObj<InventoryService>;
  let categoriesServiceSpy: jasmine.SpyObj<CategoriesService>;
  let suppliersServiceSpy: jasmine.SpyObj<SuppliersService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockInventoryItems: InventoryItemDto[] = [
    {
      id: 1,
      productId: 4,
      productName: 'عطر رويال عود 100مل',
      barcodeNumber: '100001',
      categoryId: 2,
      categoryName: 'عطور شرقية',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      sellingPrice: 850,
      availableQuantity: 18,
      lastUpdatedUtc: '2026-11-05T13:15:00Z'
    },
    {
      id: 2,
      productId: 7,
      productName: 'مسك الختام 50مل',
      barcodeNumber: '100002',
      categoryId: 3,
      categoryName: 'زيوت عطرية',
      supplierId: 6,
      supplierName: 'شركة النور',
      sellingPrice: 450,
      availableQuantity: 3,
      lastUpdatedUtc: '2026-11-05T14:00:00Z'
    },
    {
      id: 3,
      productId: 10,
      productName: 'دهن عود كمبودي',
      barcodeNumber: '100003',
      categoryId: 2,
      categoryName: 'عطور شرقية',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      sellingPrice: 1200,
      availableQuantity: 0,
      lastUpdatedUtc: '2026-11-05T15:00:00Z'
    },
    {
      id: 4,
      productId: 12,
      productName: 'عطر عنبر خاص 50مل',
      barcodeNumber: '100004',
      categoryId: 2,
      categoryName: 'عطور شرقية',
      supplierId: 5,
      supplierName: 'شركة الأمل',
      sellingPrice: 600,
      availableQuantity: -2,
      lastUpdatedUtc: '2026-11-05T16:00:00Z'
    }
  ];

  beforeEach(async () => {
    inventoryServiceSpy = jasmine.createSpyObj('InventoryService', ['getInventory'], {
      inventory: signal(mockInventoryItems),
      isLoading: signal(false),
      error: signal(null)
    });
    inventoryServiceSpy.getInventory.and.returnValue(of(mockInventoryItems));

    categoriesServiceSpy = jasmine.createSpyObj('CategoriesService', ['getLookup']);
    categoriesServiceSpy.getLookup.and.returnValue(of([{ id: 2, name: 'عطور شرقية' }]));

    suppliersServiceSpy = jasmine.createSpyObj('SuppliersService', ['getLookup']);
    suppliersServiceSpy.getLookup.and.returnValue(of([{ id: 5, name: 'شركة الأمل' }]));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [InventoryListComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryService, useValue: inventoryServiceSpy },
        { provide: CategoriesService, useValue: categoriesServiceSpy },
        { provide: SuppliersService, useValue: suppliersServiceSpy },
        { provide: ProductsService, useValue: { getProducts: () => of([]), lookupBarcode: () => of(null) } },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and load inventory and lookups on init', () => {
    expect(component).toBeTruthy();
    expect(categoriesServiceSpy.getLookup).toHaveBeenCalled();
    expect(suppliersServiceSpy.getLookup).toHaveBeenCalled();
    expect(inventoryServiceSpy.getInventory).toHaveBeenCalled();
    expect(component.inventory().length).toBe(4);
    expect(component.filteredInventory().length).toBe(4);
    expect(component.activeStockFilter()).toBe('ALL');
  });

  it('should accurately compute inventory summary statistics', () => {
    expect(component.totalDistinctProducts()).toBe(4);
    expect(component.totalAvailableUnits()).toBe(19); // 18 + 3 + 0 + (-2)
    expect(component.lowStockCount()).toBe(1); // item with 3
    expect(component.outOfStockCount()).toBe(2); // items with 0 and -2
  });

  it('should filter inventory on barcode change (scanner input)', () => {
    inventoryServiceSpy.getInventory.calls.reset();
    component.onBarcodeChange('100001');

    expect(component.barcodeQuery()).toBe('100001');
    expect(inventoryServiceSpy.getInventory).toHaveBeenCalledWith(jasmine.objectContaining({
      barcode: '100001'
    }));
  });

  it('should filter inventory on product name change', () => {
    inventoryServiceSpy.getInventory.calls.reset();
    component.onProductNameChange('عود');

    expect(component.productNameQuery()).toBe('عود');
    expect(inventoryServiceSpy.getInventory).toHaveBeenCalledWith(jasmine.objectContaining({
      productName: 'عود'
    }));
  });

  it('should clear all filters and reload full inventory', () => {
    component.barcodeQuery.set('100001');
    component.productNameQuery.set('عود');
    component.selectedCategoryId.set(2);
    component.selectedSupplierId.set(5);
    component.setStockFilter('LOW_STOCK');

    inventoryServiceSpy.getInventory.calls.reset();
    component.clearFilters();

    expect(component.barcodeQuery()).toBe('');
    expect(component.productNameQuery()).toBe('');
    expect(component.selectedCategoryId()).toBeNull();
    expect(component.selectedSupplierId()).toBeNull();
    expect(component.activeStockFilter()).toBe('ALL');
    expect(inventoryServiceSpy.getInventory).toHaveBeenCalled();
  });

  describe('Interactive Statistics Card Filters', () => {
    it('should filter table by out of stock and negative stock when OUT_OF_STOCK is selected', () => {
      inventoryServiceSpy.getInventory.calls.reset();

      component.setStockFilter('OUT_OF_STOCK');
      fixture.detectChanges();

      expect(component.activeStockFilter()).toBe('OUT_OF_STOCK');
      expect(component.filteredInventory().length).toBe(2);
      expect(component.filteredInventory().map(i => i.id)).toEqual([3, 4]);
      expect(component.filteredInventory().every(i => i.availableQuantity <= 0)).toBeTrue();

      // Confirms no redundant API call is made
      expect(inventoryServiceSpy.getInventory).not.toHaveBeenCalled();

      // Confirms global summary statistics remain untouched
      expect(component.totalDistinctProducts()).toBe(4);
      expect(component.lowStockCount()).toBe(1);
      expect(component.outOfStockCount()).toBe(2);
    });

    it('should filter table by low stock items (0 < qty <= 5) when LOW_STOCK is selected', () => {
      inventoryServiceSpy.getInventory.calls.reset();

      component.setStockFilter('LOW_STOCK');
      fixture.detectChanges();

      expect(component.activeStockFilter()).toBe('LOW_STOCK');
      expect(component.filteredInventory().length).toBe(1);
      expect(component.filteredInventory()[0].id).toBe(2);
      expect(component.filteredInventory()[0].availableQuantity).toBe(3);

      expect(inventoryServiceSpy.getInventory).not.toHaveBeenCalled();
    });

    it('should toggle filter off to ALL when clicking the currently active filter card', () => {
      component.setStockFilter('LOW_STOCK');
      expect(component.activeStockFilter()).toBe('LOW_STOCK');
      expect(component.filteredInventory().length).toBe(1);

      // Click same card again
      component.setStockFilter('LOW_STOCK');
      expect(component.activeStockFilter()).toBe('ALL');
      expect(component.filteredInventory().length).toBe(4);

      // Now with OUT_OF_STOCK
      component.setStockFilter('OUT_OF_STOCK');
      expect(component.activeStockFilter()).toBe('OUT_OF_STOCK');
      expect(component.filteredInventory().length).toBe(2);

      component.setStockFilter('OUT_OF_STOCK');
      expect(component.activeStockFilter()).toBe('ALL');
      expect(component.filteredInventory().length).toBe(4);
    });

    it('should switch between filters and allow only one active at a time', () => {
      component.setStockFilter('LOW_STOCK');
      expect(component.activeStockFilter()).toBe('LOW_STOCK');

      component.setStockFilter('OUT_OF_STOCK');
      expect(component.activeStockFilter()).toBe('OUT_OF_STOCK');
      expect(component.filteredInventory().length).toBe(2);
    });

    it('should reset filter to ALL when ALL is selected', () => {
      component.setStockFilter('LOW_STOCK');
      expect(component.activeStockFilter()).toBe('LOW_STOCK');

      component.setStockFilter('ALL');
      expect(component.activeStockFilter()).toBe('ALL');
      expect(component.filteredInventory().length).toBe(4);
    });

    it('should consider activeStockFilter in hasActiveFilters and reset it in clearFilters', () => {
      expect(component.hasActiveFilters()).toBeFalse();

      component.setStockFilter('LOW_STOCK');
      expect(component.hasActiveFilters()).toBeTrue();

      inventoryServiceSpy.getInventory.calls.reset();
      component.clearFilters();

      expect(component.activeStockFilter()).toBe('ALL');
      expect(component.hasActiveFilters()).toBeFalse();
      expect(inventoryServiceSpy.getInventory).toHaveBeenCalled();
    });

    it('should update empty state messages based on activeStockFilter', () => {
      component.setStockFilter('LOW_STOCK');
      expect(component.getEmptyStateTitle()).toBe('لا توجد أصناف منخفضة المخزون');
      expect(component.getEmptyStateDescription()).toContain('جميع الأصناف المتوفرة رصيدها أعلى من حد التنبيه');

      component.setStockFilter('OUT_OF_STOCK');
      expect(component.getEmptyStateTitle()).toBe('لا توجد أصناف نافدة أو بالعجز');
      expect(component.getEmptyStateDescription()).toContain('ممتاز! لا توجد حالياً أي منتجات ذات رصيد منعدم');

      component.setStockFilter('ALL');
      expect(component.getEmptyStateTitle()).toBe('لا توجد أصناف في المخزن الفعلي حالياً');
    });

    it('should handle UI card button clicks in template and display active filter pill', () => {
      const compiled = fixture.nativeElement as HTMLElement;
      // The 4 cards are in the first grid: card 1 (button), card 2 (div), card 3 (button), card 4 (button)
      const summaryCards = compiled.querySelectorAll<HTMLElement>('.grid > button');
      expect(summaryCards.length).toBeGreaterThanOrEqual(3);

      // Low stock is the 2nd button in that grid
      const lowStockButton = summaryCards[1];
      lowStockButton.click();
      fixture.detectChanges();

      expect(component.activeStockFilter()).toBe('LOW_STOCK');
      expect(lowStockButton.textContent).toContain('نشط');

      // Check active pill is rendered
      const pillCloseBtn = compiled.querySelector<HTMLButtonElement>('button[title="إلغاء تصفية الإحصائيات وعرض الكل"]');
      expect(pillCloseBtn).toBeTruthy();

      pillCloseBtn?.click();
      fixture.detectChanges();

      expect(component.activeStockFilter()).toBe('ALL');
    });
  });
});
