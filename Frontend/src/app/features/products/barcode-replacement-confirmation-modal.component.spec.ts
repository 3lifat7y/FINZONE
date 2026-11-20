import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BarcodeReplacementConfirmationModalComponent } from './barcode-replacement-confirmation-modal.component';
import { ProductsService } from '../../core/services/products.service';
import { ToastService } from '../../core/services/toast.service';
import { BarcodeDto } from '../../core/models/product.models';

describe('BarcodeReplacementConfirmationModalComponent', () => {
  let component: BarcodeReplacementConfirmationModalComponent;
  let fixture: ComponentFixture<BarcodeReplacementConfirmationModalComponent>;
  let productsServiceSpy: jasmine.SpyObj<ProductsService>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  const mockNewBarcode: BarcodeDto = {
    productId: 1,
    barcodeNumber: '100045',
    barcodeFormat: 'CODE_128',
    barcodeImageBase64: 'newBase64',
    isNewlyAssigned: true
  };

  beforeEach(async () => {
    productsServiceSpy = jasmine.createSpyObj('ProductsService', ['generateBarcode']);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['showSuccess', 'showError']);

    productsServiceSpy.generateBarcode.and.returnValue(of(mockNewBarcode));

    await TestBed.configureTestingModule({
      imports: [BarcodeReplacementConfirmationModalComponent],
      providers: [
        { provide: ProductsService, useValue: productsServiceSpy },
        { provide: ToastService, useValue: toastServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BarcodeReplacementConfirmationModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the replacement modal with disabled confirmation initially', () => {
    expect(component).toBeTruthy();
    expect(component.isAcknowledged()).toBeFalse();
  });

  it('should require acknowledgment checkbox before confirming replacement (DEC-10)', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    fixture.componentRef.setInput('productName', 'عطر رويال عود');
    fixture.componentRef.setInput('currentBarcode', '100001');
    fixture.detectChanges();

    // Confirmation must be blocked
    expect(component.isAcknowledged()).toBeFalse();

    component.toggleAcknowledge();
    expect(component.isAcknowledged()).toBeTrue();
  });

  it('should execute replacement with confirmReplacement=true and replacementReason', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('productId', 1);
    fixture.componentRef.setInput('currentBarcode', '100001');
    fixture.detectChanges();

    component.isAcknowledged.set(true);
    component.replacementReason = 'تلف الملصق القديم';
    spyOn(component.barcodeReplaced, 'emit');
    spyOn(component.closed, 'emit');

    component.confirmReplacement();

    expect(productsServiceSpy.generateBarcode).toHaveBeenCalledWith(1, {
      confirmReplacement: true,
      replacementReason: 'تلف الملصق القديم'
    });
    expect(toastServiceSpy.showSuccess).toHaveBeenCalled();
    expect(component.barcodeReplaced.emit).toHaveBeenCalledWith(mockNewBarcode);
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should handle replacement error gracefully', () => {
    productsServiceSpy.generateBarcode.and.returnValue(
      throwError(() => ({ status: 400, parsedError: { detail: 'Error replacing barcode' } }))
    );

    fixture.componentRef.setInput('productId', 1);
    component.isAcknowledged.set(true);

    component.confirmReplacement();

    expect(component.errorMessage()).toContain('Error replacing barcode');
    expect(component.isSubmitting()).toBeFalse();
  });
});
