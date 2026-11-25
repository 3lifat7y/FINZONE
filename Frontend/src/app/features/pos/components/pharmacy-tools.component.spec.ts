import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PharmacyToolsComponent } from './pharmacy-tools.component';
import { PosCatalogItemDto } from '../../../core/models/pos.models';

describe('PharmacyToolsComponent', () => {
  let component: PharmacyToolsComponent;
  let fixture: ComponentFixture<PharmacyToolsComponent>;

  const sampleItems: PosCatalogItemDto[] = [
    {
      id: 7001,
      name: 'بنادول إكسترا أقراص',
      categoryId: 1,
      categoryName: 'مسكنات',
      sellingPrice: 48,
      defaultPurchasePrice: 34,
      barcodeNumber: '6221007001234',
      availableStock: 20,
      isStockExempt: false,
      productKind: 'StockItem',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({
        activeIngredient: 'Paracetamol + Caffeine',
        concentration: '500mg / 65mg',
        stripsPerBox: 2,
        manufacturer: 'GSK'
      })
    },
    {
      id: 7102,
      name: 'أدول إكسترا أقراص',
      categoryId: 1,
      categoryName: 'مسكنات',
      sellingPrice: 36,
      defaultPurchasePrice: 25,
      barcodeNumber: '6221007009999',
      availableStock: 14,
      isStockExempt: false,
      productKind: 'StockItem',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({
        activeIngredient: 'Paracetamol + Caffeine',
        concentration: '500mg / 65mg',
        stripsPerBox: 2,
        manufacturer: 'Julphar'
      })
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PharmacyToolsComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(PharmacyToolsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('catalogItems', sampleItems);
    fixture.detectChanges();
  });

  it('should create the pharmacy tools component from real DB items', () => {
    expect(component).toBeTruthy();
    expect(component.commonMedicines().length).toBe(2);
    expect(component.substitutesCatalog().length).toBe(2);
  });

  it('should calculate fractional strip quantity and price for blister fractions', () => {
    let dispensed: any = null;
    component.medicineDispensed.subscribe(m => dispensed = m);

    const panadol = component.commonMedicines()[0];
    component.dispenseMedicine(panadol, 'strip');

    expect(dispensed).toBeTruthy();
    expect(dispensed.quantity).toBe(0.5);
    expect(dispensed.attributesJson).toContain('dispenseUnit":"شريط"');
  });

  it('should open expiry alert modal when triggered', () => {
    component.triggerExpiryBlock('أوجمنتين منتهي', '2025-10-01');
    fixture.detectChanges();

    expect(component.isExpiryModalOpen()).toBeTrue();
    expect(component.blockedMedicineName()).toBe('أوجمنتين منتهي');
  });

  it('should filter substitutes catalog dynamically by search query', () => {
    component.substituteSearchQuery.set('Paracetamol');
    fixture.detectChanges();

    const results = component.filteredSubstitutes();
    expect(results.length).toBe(2);
    expect(results.every(r => r.activeIngredient.toLowerCase().includes('paracetamol'))).toBeTrue();
  });
});
