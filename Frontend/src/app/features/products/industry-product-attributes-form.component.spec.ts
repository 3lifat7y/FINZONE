import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  IndustryAttributesChangeEvent,
  IndustryProductAttributesFormComponent
} from './industry-product-attributes-form.component';

describe('IndustryProductAttributesFormComponent', () => {
  let component: IndustryProductAttributesFormComponent;
  let fixture: ComponentFixture<IndustryProductAttributesFormComponent>;
  let latestEvent: IndustryAttributesChangeEvent | null = null;

  beforeEach(async () => {
    latestEvent = null;
    await TestBed.configureTestingModule({
      imports: [IndustryProductAttributesFormComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(IndustryProductAttributesFormComponent);
    component = fixture.componentInstance;
    component.attributesChange.subscribe((ev) => {
      latestEvent = ev;
    });
  });

  it('2.1 RESTAURANT_CAFE: renders menu dish fields exclusively and emits MenuDish + sizes + modifiers', () => {
    fixture.componentRef.setInput('industryCode', 'RESTAURANT_CAFE');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="industry-form-RESTAURANT_CAFE"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="industry-form-RETAIL_FOOD"]')).toBeNull();
    expect(el.querySelector('[data-testid="industry-form-HEALTHCARE_PHARMACY"]')).toBeNull();

    expect(component.productKind()).toBe('MenuDish');
    component.addRestaurantSize();
    component.updateRestaurantSize(0, 'extraPrice', 30);
    component.toggleModifierGroup('إضافات الجبنة');
    fixture.detectChanges();

    expect(latestEvent).toBeTruthy();
    expect(latestEvent!.productKind).toBe('MenuDish');
    expect(latestEvent!.attributesJson).toContain('"preparationStation":"HotKitchen"');
    expect(latestEvent!.attributesJson).toContain('"extraPrice":30');
    expect(latestEvent!.attributesJson).toContain('إضافات الجبنة');
  });

  it('2.2 FOOD_GROCERY (normalized to RETAIL_FOOD): renders scale PLU, expiry, quick key, and external barcode', () => {
    fixture.componentRef.setInput('industryCode', 'FOOD_GROCERY');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="industry-form-RETAIL_FOOD"]')).toBeTruthy();

    component.setFoodField('isScaleItem', true);
    component.setFoodField('pluCode', '20501');
    component.setFoodField('defaultTareGrams', 15);
    component.onExternalBarcodeChange('6223001005555');
    fixture.detectChanges();

    expect(latestEvent!.attributesJson).toContain('"isScaleItem":true');
    expect(latestEvent!.attributesJson).toContain('"pluCode":"20501"');
    expect(latestEvent!.externalBarcode).toBe('6223001005555');
  });

  it('2.3 RETAIL_FASHION: generates Size x Color SKU variants cleanly', () => {
    fixture.componentRef.setInput('industryCode', 'RETAIL_FASHION');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="industry-form-RETAIL_FASHION"]')).toBeTruthy();

    component.setFashionField('styleCode', 'POLO26');
    component.toggleFashionSize('S');
    component.toggleFashionSize('M');
    component.toggleFashionColor({ name: 'أسود', hex: '#111827' });
    component.toggleFashionColor({ name: 'أبيض', hex: '#F9FAFB' });
    fixture.detectChanges();

    expect(component.generatedVariants().length).toBe(4);
    expect(latestEvent!.attributesJson).toContain('"styleCode":"POLO26"');
    expect(latestEvent!.attributesJson).toContain('"POLO26-S-1118"');
  });

  it('2.4 HEALTHCARE_PHARMACY: supports fractional box/strip counts and international EAN barcode', () => {
    fixture.componentRef.setInput('industryCode', 'HEALTHCARE_PHARMACY');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="industry-form-HEALTHCARE_PHARMACY"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="pharmacy-external-barcode-input"]')).toBeTruthy();

    component.setPharmacyField('activeIngredient', 'Paracetamol');
    component.setPharmacyField('stripsPerBox', 3);
    component.setPharmacyField('tabsPerStrip', 10);
    component.setPharmacyField('requiresPrescription', true);
    component.onExternalBarcodeChange('6221007001111');
    fixture.detectChanges();

    expect(latestEvent!.attributesJson).toContain('"activeIngredient":"Paracetamol"');
    expect(latestEvent!.attributesJson).toContain('"stripsPerBox":3');
    expect(latestEvent!.attributesJson).toContain('"requiresPrescription":true');
    expect(latestEvent!.externalBarcode).toBe('6221007001111');
  });

  it('2.5 ELECTRONICS: captures IMEI/serial mandate and warranty terms', () => {
    fixture.componentRef.setInput('industryCode', 'ELECTRONICS');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="industry-form-ELECTRONICS"]')).toBeTruthy();

    component.setElectronicsField('brand', 'Samsung');
    component.setElectronicsField('model', 'S25 Ultra');
    component.setElectronicsField('warrantyMonths', 24);
    component.setElectronicsField('requiresSerial', true);
    fixture.detectChanges();

    expect(latestEvent!.attributesJson).toContain('"brand":"Samsung"');
    expect(latestEvent!.attributesJson).toContain('"warrantyMonths":24');
    expect(latestEvent!.attributesJson).toContain('"requiresSerial":true');
  });

  it('2.6 GENERAL_RETAIL: supports Service non-stock productKind and allowOpenPrice', () => {
    fixture.componentRef.setInput('industryCode', 'GENERAL_RETAIL');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="industry-form-GENERAL_RETAIL"]')).toBeTruthy();

    component.setProductKind('Service');
    component.setAllowOpenPrice(true);
    fixture.detectChanges();

    expect(latestEvent!.productKind).toBe('Service');
    expect(latestEvent!.allowOpenPrice).toBeTrue();
    expect(latestEvent!.attributesJson).toContain('"isService":true');
    expect(latestEvent!.attributesJson).toContain('"allowOpenPrice":true');
  });
});
