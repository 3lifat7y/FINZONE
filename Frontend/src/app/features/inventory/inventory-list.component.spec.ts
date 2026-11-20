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
    expect(component.inventory().length).toBe(3);
  });

  it('should accurately compute inventory summary statistics', () => {
    expect(component.totalDistinctProducts()).toBe(3);
    expect(component.totalAvailableUnits()).toBe(21); // 18 + 3 + 0
    expect(component.lowStockCount()).toBe(1); // item with 3
    expect(component.outOfStockCount()).toBe(1); // item with 0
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

    inventoryServiceSpy.getInventory.calls.reset();
    component.clearFilters();

    expect(component.barcodeQuery()).toBe('');
    expect(component.productNameQuery()).toBe('');
    expect(component.selectedCategoryId()).toBeNull();
    expect(component.selectedSupplierId()).toBeNull();
    expect(inventoryServiceSpy.getInventory).toHaveBeenCalled();
  });
});
