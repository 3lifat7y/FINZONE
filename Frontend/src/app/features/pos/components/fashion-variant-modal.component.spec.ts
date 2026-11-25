import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FashionVariantModalComponent, FashionProductModel, AddedFashionVariant } from './fashion-variant-modal.component';

describe('FashionVariantModalComponent', () => {
  let component: FashionVariantModalComponent;
  let fixture: ComponentFixture<FashionVariantModalComponent>;

  const mockProduct: FashionProductModel = {
    id: 9301,
    name: 'قميص كاجوال رجالي فاخر',
    category: 'apparel',
    baseSku: 'FSH-SHIRT-01',
    basePrice: 320,
    availableSizes: [
      { size: 'M', stock: 10 },
      { size: 'L', stock: 5 },
      { size: 'XL', stock: 0 }
    ],
    availableColors: [
      { name: 'كحلي', hex: '#1E3A8A' },
      { name: 'أبيض', hex: '#FFFFFF' }
    ]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FashionVariantModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(FashionVariantModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('product', mockProduct);
    fixture.detectChanges();
  });

  it('should create the fashion variant modal component', () => {
    expect(component).toBeTruthy();
  });

  it('should generate compound SKU with size and color', () => {
    component.selectedSize.set('M');
    component.selectedColor.set(mockProduct.availableColors[0]); // كحلي
    fixture.detectChanges();

    expect(component.computedSku()).toBe('FSH-SHIRT-01-M-كحلي');
  });

  it('should emit variantSelected with 14-day return policy in attributes', () => {
    let selected: AddedFashionVariant | null = null;
    component.variantSelected.subscribe(v => selected = v);

    component.selectedSize.set('M');
    component.selectedColor.set(mockProduct.availableColors[0]);
    component.confirmSelection();

    expect(selected).toBeTruthy();
    expect(selected!.size).toBe('M');
    expect(selected!.color).toBe('كحلي');
    expect(selected!.attributesJson).toContain('returnEligibleDays":14');
  });

  it('should confirm and cancel via real DOM button clicks inside modal', () => {
    let selected: AddedFashionVariant | null = null;
    let closedCount = 0;
    component.variantSelected.subscribe(v => selected = v);
    component.closed.subscribe(() => closedCount++);

    component.selectedSize.set('M');
    component.selectedColor.set(mockProduct.availableColors[0]);
    fixture.detectChanges();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')) as HTMLButtonElement[];
    const confirmBtn = buttons.find(b => b.textContent?.includes('إضافة للسلة'));
    const cancelBtn = buttons.find(b => b.textContent?.trim() === 'إلغاء');
    expect(confirmBtn).toBeTruthy();
    expect(cancelBtn).toBeTruthy();

    confirmBtn!.click();
    expect(selected).toBeTruthy();
    expect(closedCount).toBe(1);

    cancelBtn!.click();
    expect(closedCount).toBe(2);
  });
});
