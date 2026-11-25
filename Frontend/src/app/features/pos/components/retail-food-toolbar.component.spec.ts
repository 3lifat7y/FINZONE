import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RetailFoodToolbarComponent, QuickKeyItem } from './retail-food-toolbar.component';
import { PosCatalogItemDto } from '../../../core/models/pos.models';

describe('RetailFoodToolbarComponent', () => {
  let component: RetailFoodToolbarComponent;
  let fixture: ComponentFixture<RetailFoodToolbarComponent>;

  const sampleItems: PosCatalogItemDto[] = [
    {
      id: 8001,
      name: 'عيش فينو (10 أرغفة)',
      categoryId: 1,
      categoryName: 'مخبوزات',
      sellingPrice: 15,
      defaultPurchasePrice: 10,
      barcodeNumber: '8001',
      availableStock: 40,
      isStockExempt: false,
      productKind: 'StockItem',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({ isQuickKey: true })
    },
    {
      id: 8101,
      name: 'جبنة رومي مصرية قديمة',
      categoryId: 2,
      categoryName: 'ألبان وأجبان',
      sellingPrice: 340,
      defaultPurchasePrice: 280,
      barcodeNumber: null,
      availableStock: 12,
      isStockExempt: false,
      productKind: 'StockItem',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({ isScaleItem: true, pluCode: '20101', defaultTareGrams: 20 })
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RetailFoodToolbarComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(RetailFoodToolbarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('catalogItems', sampleItems);
    fixture.detectChanges();
  });

  it('should create the retail food toolbar component from real catalog items', () => {
    expect(component).toBeTruthy();
    expect(component.quickKeys().length).toBe(1);
    expect(component.scaleProducts().length).toBe(1);
  });

  it('should emit quickItemAdded when a quick key is clicked', () => {
    let selected: QuickKeyItem | null = null;
    component.quickItemAdded.subscribe(item => selected = item);

    component.addQuickItem(component.quickKeys()[0]);
    expect(selected).toBeTruthy();
    expect(selected!.id).toBe(8001);
  });

  it('should compute scale total correctly based on price per kg and weight', () => {
    component.selectScaleProduct(component.scaleProducts()[0]); // pricePerKg = 340
    component.setWeight(0.500);
    fixture.detectChanges();

    expect(component.computedScaleTotal()).toBe(170);
  });

  it('should emit scaleItemAdded with weightKg and formatted attributes', () => {
    let emitted: any = null;
    component.scaleItemAdded.subscribe(data => emitted = data);

    component.selectScaleProduct(component.scaleProducts()[0]);
    component.setWeight(0.250);
    component.confirmScaleAddition();

    expect(emitted).toBeTruthy();
    expect(emitted.weightKg).toBe(0.250);
    expect(emitted.attributesJson).toContain('isScaleItem');
  });

  it('should confirm and cancel scale weighing via real DOM button clicks', () => {
    let emitted: any = null;
    component.scaleItemAdded.subscribe(data => emitted = data);

    component.openScaleModal();
    component.setWeight(0.5);
    fixture.detectChanges();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')) as HTMLButtonElement[];
    const confirmBtn = buttons.find(b => b.textContent?.includes('إضافة الوزن للسلة'));
    const cancelBtn = buttons.find(b => b.textContent?.trim() === 'إلغاء');
    expect(confirmBtn).toBeTruthy();
    expect(cancelBtn).toBeTruthy();

    confirmBtn!.click();
    fixture.detectChanges();
    expect(emitted).toBeTruthy();
    expect(emitted.weightKg).toBe(0.5);
    expect(component.isScaleModalOpen()).toBeFalse();

    component.openScaleModal();
    fixture.detectChanges();
    const cancelBtn2 = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')).find((b: any) => b.textContent?.trim() === 'إلغاء') as HTMLButtonElement;
    cancelBtn2.click();
    fixture.detectChanges();
    expect(component.isScaleModalOpen()).toBeFalse();
  });
});
