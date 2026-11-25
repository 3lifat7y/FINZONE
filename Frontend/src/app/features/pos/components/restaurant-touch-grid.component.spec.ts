import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RestaurantTouchGridComponent, AddedRestaurantItem } from './restaurant-touch-grid.component';
import { PosCatalogCategoryDto, PosCatalogItemDto } from '../../../core/models/pos.models';

describe('RestaurantTouchGridComponent', () => {
  let component: RestaurantTouchGridComponent;
  let fixture: ComponentFixture<RestaurantTouchGridComponent>;

  const sampleCategories: PosCatalogCategoryDto[] = [
    { id: 1, name: 'ساندوتشات وبرجر' },
    { id: 2, name: 'بيتزا' },
    { id: 3, name: 'مشروبات باردة' }
  ];

  const sampleItems: PosCatalogItemDto[] = [
    {
      id: 9101,
      name: 'برجر دبل سوبريم فاخر',
      categoryId: 1,
      categoryName: 'ساندوتشات وبرجر',
      sellingPrice: 120,
      defaultPurchasePrice: 50,
      barcodeNumber: null,
      availableStock: 0,
      isStockExempt: true,
      productKind: 'MenuDish',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({
        productKind: 'MenuDish',
        icon: '🍔',
        isBestSeller: true,
        sizes: [
          { name: 'عادي', extraPrice: 0 },
          { name: 'وسط دبل', extraPrice: 25 }
        ],
        modifierGroups: ['شريحة جبنة إضافية']
      })
    },
    {
      id: 9102,
      name: 'بيتزا مارجريتا',
      categoryId: 2,
      categoryName: 'بيتزا',
      sellingPrice: 140,
      defaultPurchasePrice: 60,
      barcodeNumber: null,
      availableStock: 0,
      isStockExempt: true,
      productKind: 'MenuDish',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({ productKind: 'MenuDish', icon: '🍕' })
    },
    {
      id: 9107,
      name: 'عصير برتقال طبيعي فريش',
      categoryId: 3,
      categoryName: 'مشروبات باردة',
      sellingPrice: 35,
      defaultPurchasePrice: 15,
      barcodeNumber: null,
      availableStock: 0,
      isStockExempt: true,
      productKind: 'MenuDish',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({ productKind: 'MenuDish', icon: '🍊' })
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RestaurantTouchGridComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(RestaurantTouchGridComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('catalogCategories', sampleCategories);
    fixture.componentRef.setInput('catalogItems', sampleItems);
    fixture.detectChanges();
  });

  it('should create the restaurant touch grid component from real DB catalog', () => {
    expect(component).toBeTruthy();
    expect(component.restaurantCatalog().length).toBe(3);
  });

  it('should filter items by category when category tab is selected', () => {
    component.selectedCategoryId.set('2');
    fixture.detectChanges();
    const items = component.filteredItems();
    expect(items.length).toBe(1);
    expect(items[0].name).toBe('بيتزا مارجريتا');
  });

  it('should emit itemAdded directly for items without modifiers', () => {
    let addedItem: AddedRestaurantItem | null = null;
    component.itemAdded.subscribe(item => addedItem = item);

    const juice = component.restaurantCatalog().find(i => i.id === 9107);
    expect(juice).toBeTruthy();
    component.handleItemClick(juice!);

    expect(addedItem).toBeTruthy();
    expect(addedItem!.id).toBe(9107);
    expect(addedItem!.sellingPrice).toBe(juice!.basePrice);
  });

  it('should open modifier modal for items with modifiers', () => {
    const burger = component.restaurantCatalog().find(i => i.id === 9101);
    expect(burger).toBeTruthy();
    component.handleItemClick(burger!);

    expect(component.isModifierModalOpen()).toBeTrue();
    expect(component.activeModifierItem()?.id).toBe(9101);
  });

  it('should compute item total including size and add-ons', () => {
    const burger = component.restaurantCatalog().find(i => i.id === 9101);
    component.openModifierModal(burger!);

    component.selectedSize.set({ name: 'وسط دبل', extraPrice: 25 });
    component.toggleAddOn({ name: 'شريحة جبنة إضافية', price: 15 });

    expect(component.computedItemTotal()).toBe(120 + 25 + 15);
  });

  it('should confirm and add item to cart via DOM button click inside modifier modal', () => {
    let addedItem: AddedRestaurantItem | null = null;
    component.itemAdded.subscribe(item => addedItem = item);

    const burger = component.restaurantCatalog().find(i => i.id === 9101)!;
    component.handleItemClick(burger);
    fixture.detectChanges();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')) as HTMLButtonElement[];
    const confirmBtn = buttons.find(b => b.textContent?.includes('تأكيد وإضافة للسلة'));
    expect(confirmBtn).toBeTruthy();

    confirmBtn!.click();
    fixture.detectChanges();

    expect(addedItem).toBeTruthy();
    expect(addedItem!.id).toBe(9101);
    expect(component.isModifierModalOpen()).toBeFalse();
  });

  it('should close modifier modal via Cancel DOM button click', () => {
    const burger = component.restaurantCatalog().find(i => i.id === 9101)!;
    component.handleItemClick(burger);
    fixture.detectChanges();
    expect(component.isModifierModalOpen()).toBeTrue();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')) as HTMLButtonElement[];
    const cancelBtn = buttons.find(b => b.textContent?.trim() === 'إلغاء');
    expect(cancelBtn).toBeTruthy();

    cancelBtn!.click();
    fixture.detectChanges();

    expect(component.isModifierModalOpen()).toBeFalse();
    expect(component.activeModifierItem()).toBeNull();
  });

  it('should support grouped modifier options with Single selection, extraPrice, and required validation', () => {
    fixture.componentRef.setInput('modifierGroups', [
      {
        id: 1,
        name: 'شريحة جبنة إضافية',
        selectionType: 'Single',
        isRequired: true,
        displayOrder: 1,
        isActive: true,
        options: [
          { id: 11, name: 'شيدر', extraPrice: 15, isAvailable: true, displayOrder: 0 },
          { id: 12, name: 'موتزاريلا', extraPrice: 20, isAvailable: true, displayOrder: 1 }
        ]
      }
    ]);
    fixture.detectChanges();

    const burger = component.restaurantCatalog().find(i => i.id === 9101)!;
    component.handleItemClick(burger);
    fixture.detectChanges();

    component.confirmItemAddition();
    expect(component.modifierValidationError()).toContain('شريحة جبنة إضافية');
    expect(component.isModifierModalOpen()).toBeTrue();

    const grp = burger.modifierGroupDefs![0];
    component.toggleGroupedOption(grp, { name: 'شيدر', price: 15 });
    expect(component.computedItemTotal()).toBe(120 + 15);

    component.toggleGroupedOption(grp, { name: 'موتزاريلا', price: 20 });
    expect(component.selectedAddOns().length).toBe(1);
    expect(component.computedItemTotal()).toBe(120 + 20);
  });

  it('should emit selectedTableIdChange and resumeDraft when selecting an occupied table', () => {
    fixture.componentRef.setInput('currentOrderType', 'DineIn');
    fixture.componentRef.setInput('tables', [
      { id: 5, tableNumber: 'T-5', name: 'طاولة 5', zone: 'الصالة', capacity: 4, status: 'Occupied', activeDraftId: 88 }
    ]);
    fixture.detectChanges();

    let emittedTableId: number | null | undefined;
    let resumedDraftId: number | undefined;
    component.selectedTableIdChange.subscribe(id => emittedTableId = id);
    component.resumeDraft.subscribe(id => resumedDraftId = id);

    component.onTableSelect(5);
    expect(emittedTableId).toBe(5);
    expect(resumedDraftId).toBe(88);
  });

  it('should emit itemCustomized when editing an existing cart line', () => {
    let customized: { index: number; item: AddedRestaurantItem } | null = null;
    component.itemCustomized.subscribe(ev => customized = ev);

    component.openCustomizeForCartLine(0, {
      productId: 9102,
      productName: 'بيتزا مارجريتا',
      sellingPrice: 140,
      quantity: 1
    });
    component.customNote = 'بدون زيتون';
    component.confirmItemAddition();

    expect(customized).toBeTruthy();
    expect(customized!.index).toBe(0);
    expect(customized!.item.notes).toContain('بدون زيتون');
  });
});
