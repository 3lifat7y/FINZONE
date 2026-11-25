import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GeneralRetailServicesComponent } from './general-retail-services.component';
import { PosCatalogItemDto } from '../../../core/models/pos.models';

describe('GeneralRetailServicesComponent', () => {
  let component: GeneralRetailServicesComponent;
  let fixture: ComponentFixture<GeneralRetailServicesComponent>;

  const sampleItems: PosCatalogItemDto[] = [
    {
      id: 5001,
      name: 'تصوير مستندات A4 أبيض وأسود',
      categoryId: 1,
      categoryName: 'خدمات مكتبية',
      sellingPrice: 1.5,
      defaultPurchasePrice: 0.2,
      barcodeNumber: null,
      availableStock: 0,
      isStockExempt: true,
      productKind: 'Service',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({ productKind: 'Service', isService: true, unitOfMeasure: 'ورقة' })
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GeneralRetailServicesComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(GeneralRetailServicesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('catalogItems', sampleItems);
    fixture.detectChanges();
  });

  it('should create the general retail services component from real catalog items', () => {
    expect(component).toBeTruthy();
    expect(component.servicesList().length).toBe(1);
  });

  it('should open prompt modal when service item is selected', () => {
    const srv = component.servicesList()[0];
    component.openServicePrompt(srv);
    fixture.detectChanges();

    expect(component.isServiceModalOpen()).toBeTrue();
    expect(component.activeService()?.id).toBe(srv.id);
  });

  it('should emit serviceAdded with quantity and rate attributes', () => {
    let added: any = null;
    component.serviceAdded.subscribe(s => added = s);

    const srv = component.servicesList()[0];
    component.openServicePrompt(srv);
    component.serviceQuantity = 20;
    component.serviceNotes = 'تغليف سلك';
    component.confirmServiceAddition();

    expect(added).toBeTruthy();
    expect(added.quantity).toBe(20);
    expect(added.sellingPrice).toBe(1.5);
    expect(added.attributesJson).toContain('unitRate":1.5');
  });

  it('should confirm and cancel via real DOM button clicks inside service modal', () => {
    let added: any = null;
    component.serviceAdded.subscribe(s => added = s);

    component.openServicePrompt(component.servicesList()[0]);
    component.serviceQuantity = 5;
    fixture.detectChanges();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')) as HTMLButtonElement[];
    const confirmBtn = buttons.find(b => b.textContent?.includes('إضافة الخدمة للفاتورة'));
    const cancelBtn = buttons.find(b => b.textContent?.trim() === 'إلغاء');
    expect(confirmBtn).toBeTruthy();
    expect(cancelBtn).toBeTruthy();

    confirmBtn!.click();
    fixture.detectChanges();
    expect(added).toBeTruthy();
    expect(added.quantity).toBe(5);
    expect(component.isServiceModalOpen()).toBeFalse();

    component.openServicePrompt(component.servicesList()[0]);
    fixture.detectChanges();
    const cancelBtn2 = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')).find((b: any) => b.textContent?.trim() === 'إلغاء') as HTMLButtonElement;
    cancelBtn2.click();
    fixture.detectChanges();
    expect(component.isServiceModalOpen()).toBeFalse();
  });
});
