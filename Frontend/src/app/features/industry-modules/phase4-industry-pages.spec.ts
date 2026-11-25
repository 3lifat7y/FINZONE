import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RestaurantTablesPageComponent } from './restaurant-tables-page.component';
import { RestaurantModifiersPageComponent } from './restaurant-modifiers-page.component';
import { ExpiryBatchesPageComponent } from './expiry-batches-page.component';
import { ElectronicsSerialsWarrantyPageComponent } from './electronics-serials-warranty-page.component';
import { environment } from '../../../environments/environment';

describe('Phase 4 Specialized Industry Pages', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RestaurantTablesPageComponent,
        RestaurantModifiersPageComponent,
        ExpiryBatchesPageComponent,
        ElectronicsSerialsWarrantyPageComponent
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('RestaurantTablesPageComponent should load restaurant tables from API', () => {
    const fixture: ComponentFixture<RestaurantTablesPageComponent> =
      TestBed.createComponent(RestaurantTablesPageComponent);
    fixture.detectChanges();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/restaurant/tables`);
    expect(req.request.method).toBe('GET');
    req.flush([
      { id: 1, tableNumber: 'T-1', name: 'طاولة 1', zone: 'الصالة', capacity: 4, status: 'Available' }
    ]);

    fixture.detectChanges();
    expect(fixture.componentInstance.tables().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('طاولة 1');
  });

  it('RestaurantModifiersPageComponent should load modifier groups from API', () => {
    const fixture: ComponentFixture<RestaurantModifiersPageComponent> =
      TestBed.createComponent(RestaurantModifiersPageComponent);
    fixture.detectChanges();

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/restaurant/modifiers`);
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        id: 1,
        name: 'إضافات الجبنة',
        selectionType: 'Multiple',
        isRequired: false,
        displayOrder: 1,
        isActive: true,
        options: [{ id: 10, name: 'شيدر', extraPrice: 15, isAvailable: true, displayOrder: 0 }]
      }
    ]);

    fixture.detectChanges();
    expect(fixture.componentInstance.groups().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('إضافات الجبنة');
    expect(fixture.nativeElement.textContent).toContain('شيدر');
  });

  it('ExpiryBatchesPageComponent should fetch FEFO batches', () => {
    const fixture = TestBed.createComponent(ExpiryBatchesPageComponent);
    fixture.detectChanges();

    const req = httpMock.expectOne(
      `${environment.apiBaseUrl}/inventory/batches?withinDays=90&includeExpired=true`
    );
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        id: 10,
        productId: 5,
        productName: 'حليب طازج',
        batchNumber: 'LOT-90',
        expiryDate: '2026-12-10T00:00:00Z',
        initialQuantity: 10,
        remainingQuantity: 4,
        purchaseInvoiceId: 1,
        receivedAtUtc: '2026-11-01T00:00:00Z',
        daysUntilExpiry: 16,
        isExpired: false
      }
    ]);

    fixture.detectChanges();
    expect(fixture.componentInstance.batches().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('LOT-90');
  });

  it('ElectronicsSerialsWarrantyPageComponent should query warranty by serial', () => {
    const fixture = TestBed.createComponent(ElectronicsSerialsWarrantyPageComponent);
    fixture.detectChanges();

    const listReq = httpMock.expectOne(`${environment.apiBaseUrl}/inventory/serials`);
    listReq.flush([]);

    fixture.componentInstance.warrantyQuery = 'SN-TEST-99';
    fixture.componentInstance.checkWarranty();

    const warrantyReq = httpMock.expectOne(`${environment.apiBaseUrl}/inventory/warranty/SN-TEST-99`);
    expect(warrantyReq.request.method).toBe('GET');
    warrantyReq.flush({
      serialUnitId: 1,
      productId: 3,
      productName: 'Laptop Pro',
      serialNumber: 'SN-TEST-99',
      status: 'Sold',
      salesInvoiceNumber: 'INV-100',
      customerName: 'عميل تجريبي',
      isWarrantyActive: true,
      daysRemaining: 300
    });

    fixture.detectChanges();
    expect(fixture.componentInstance.warrantyResult()?.isWarrantyActive).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Laptop Pro');
  });
});
