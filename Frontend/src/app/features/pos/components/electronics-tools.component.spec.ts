import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ElectronicsToolsComponent, AddedElectronicsDevice } from './electronics-tools.component';
import { PosCatalogItemDto } from '../../../core/models/pos.models';

describe('ElectronicsToolsComponent', () => {
  let component: ElectronicsToolsComponent;
  let fixture: ComponentFixture<ElectronicsToolsComponent>;

  const sampleItems: PosCatalogItemDto[] = [
    {
      id: 6001,
      name: 'هاتف ذكي 256GB 5G',
      categoryId: 1,
      categoryName: 'هواتف',
      sellingPrice: 16500,
      defaultPurchasePrice: 14000,
      barcodeNumber: '6225001001001',
      availableStock: 6,
      isStockExempt: false,
      productKind: 'StockItem',
      allowOpenPrice: false,
      attributesJson: JSON.stringify({
        requiresSerial: true,
        warrantyMonths: 24,
        warrantyAgent: 'الوكيل الرسمي'
      })
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ElectronicsToolsComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ElectronicsToolsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('catalogItems', sampleItems);
    fixture.detectChanges();
  });

  it('should create the electronics tools component from real catalog items', () => {
    expect(component).toBeTruthy();
    expect(component.commonDevices().length).toBe(1);
  });

  it('should prompt for serial number when device is selected', () => {
    const dev = component.commonDevices()[0];
    component.promptDeviceSerial(dev);
    fixture.detectChanges();

    expect(component.isSerialModalOpen()).toBeTrue();
    expect(component.activeDevice()?.productId).toBe(dev.productId);
  });

  it('should emit deviceAdded with serial number, IMEI and warranty details', () => {
    let added: AddedElectronicsDevice | null = null;
    component.deviceAdded.subscribe(d => added = d);

    const dev = component.commonDevices()[0];
    component.promptDeviceSerial(dev);
    component.serialNumberInput = 'SN-APPL-984210';
    component.imeiInput = '3598129381923';
    component.warrantyMonths.set(24);
    component.confirmDeviceAddition();

    expect(added).toBeTruthy();
    expect(added!.serialNumber).toBe('SN-APPL-984210');
    expect(added!.warrantyMonths).toBe(24);
    expect(added!.attributesJson).toContain('warrantyExpiry');
  });

  it('should confirm and cancel via real DOM button clicks inside serial modal', () => {
    let added: AddedElectronicsDevice | null = null;
    component.deviceAdded.subscribe(d => added = d);

    component.promptDeviceSerial(component.commonDevices()[0]);
    component.serialNumberInput = 'SN-DOM-12345';
    fixture.detectChanges();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')) as HTMLButtonElement[];
    const cancelBtn = buttons.find(b => b.textContent?.trim() === 'إلغاء');
    const confirmBtn = buttons.find(b => b.textContent?.includes('تأكيد السيريال'));
    expect(cancelBtn).toBeTruthy();
    expect(confirmBtn).toBeTruthy();

    confirmBtn!.click();
    fixture.detectChanges();
    expect(added).toBeTruthy();
    expect(added!.serialNumber).toBe('SN-DOM-12345');
    expect(component.isSerialModalOpen()).toBeFalse();

    component.promptDeviceSerial(component.commonDevices()[0]);
    fixture.detectChanges();
    const cancelBtn2 = Array.from(fixture.nativeElement.querySelectorAll('app-modal app-button button')).find((b: any) => b.textContent?.trim() === 'إلغاء') as HTMLButtonElement;
    cancelBtn2.click();
    fixture.detectChanges();
    expect(component.isSerialModalOpen()).toBeFalse();
  });
});
