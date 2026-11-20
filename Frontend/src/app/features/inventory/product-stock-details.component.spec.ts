import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductStockDetailsComponent } from './product-stock-details.component';
import { InventoryService } from '../../core/services/inventory.service';
import { CairoDateService } from '../../core/services/cairo-date.service';
import { ToastService } from '../../core/services/toast.service';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductStockDto } from '../../core/models/inventory.models';

describe('ProductStockDetailsComponent', () => {
  let component: ProductStockDetailsComponent;
  let fixture: ComponentFixture<ProductStockDetailsComponent>;
  let inventoryServiceSpy: jasmine.SpyObj<InventoryService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockStock: ProductStockDto = {
    productId: 4,
    productName: 'عطر رويال عود 100مل',
    availableQuantity: 18,
    lastUpdatedUtc: '2026-11-05T13:15:00Z'
  };

  beforeEach(async () => {
    inventoryServiceSpy = jasmine.createSpyObj('InventoryService', ['getStockByProductId']);
    inventoryServiceSpy.getStockByProductId.and.returnValue(of(mockStock));

    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [ProductStockDetailsComponent],
      providers: [
        provideRouter([]),
        { provide: InventoryService, useValue: inventoryServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: (key: string) => (key === 'productId' ? '4' : null)
              }
            }
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProductStockDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load and display stock details on init for received product', () => {
    expect(component).toBeTruthy();
    expect(inventoryServiceSpy.getStockByProductId).toHaveBeenCalledWith(4);
    expect(component.stock()).toEqual(mockStock);
    expect(component.isUnreceived()).toBeFalse();
  });

  it('should handle 404 gracefully with Decision 11 unreceived state', () => {
    inventoryServiceSpy.getStockByProductId.and.returnValue(
      throwError(() => ({ status: 404 }))
    );

    component.loadStock();

    expect(component.isUnreceived()).toBeTrue();
    expect(component.stock()).toBeNull();
    expect(toastServiceSpy.showError).not.toHaveBeenCalled();
  });

  it('should display error toast on generic network failure', () => {
    inventoryServiceSpy.getStockByProductId.and.returnValue(
      throwError(() => ({ status: 500, parsedError: { detail: 'Server Error' } }))
    );

    component.loadStock();

    expect(component.isUnreceived()).toBeFalse();
    expect(toastServiceSpy.showError).toHaveBeenCalledWith('Server Error');
  });
});
