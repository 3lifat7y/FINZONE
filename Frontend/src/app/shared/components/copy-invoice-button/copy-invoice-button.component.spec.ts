import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { CopyInvoiceButtonComponent } from './copy-invoice-button.component';
import { ToastService } from '../../../core/services/toast.service';

describe('CopyInvoiceButtonComponent', () => {
  let component: CopyInvoiceButtonComponent;
  let fixture: ComponentFixture<CopyInvoiceButtonComponent>;

  let mockToastService: {
    showSuccess: jasmine.Spy;
    showError: jasmine.Spy;
  };

  beforeEach(async () => {
    mockToastService = {
      showSuccess: jasmine.createSpy('showSuccess'),
      showError: jasmine.createSpy('showError')
    };

    await TestBed.configureTestingModule({
      imports: [CopyInvoiceButtonComponent],
      providers: [
        { provide: ToastService, useValue: mockToastService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CopyInvoiceButtonComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('invoiceNumber', 'INV-20261106-0001');
    fixture.detectChanges();
  });

  it('should create and render copy button with accessible label', () => {
    expect(component).toBeTruthy();
    const btn = fixture.nativeElement.querySelector('button');
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('aria-label')).toBe('نسخ رقم الفاتورة');
    expect(btn.getAttribute('title')).toBe('نسخ رقم الفاتورة');
  });

  it('should copy exact invoice number using navigator.clipboard.writeText and show toast', fakeAsync(() => {
    let writeTextSpy: jasmine.Spy;
    if (navigator.clipboard) {
      writeTextSpy = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
    } else {
      writeTextSpy = jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextSpy },
        configurable: true,
        writable: true
      });
    }

    const event = new MouseEvent('click');
    spyOn(event, 'preventDefault');
    spyOn(event, 'stopPropagation');

    component.copyInvoiceNumber(event);
    tick();

    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.stopPropagation).toHaveBeenCalled();
    expect(writeTextSpy).toHaveBeenCalledWith('INV-20261106-0001');
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم نسخ رقم الفاتورة');
    expect(component.copied()).toBeTrue();

    // After 2000ms, copied should revert to false
    tick(2000);
    expect(component.copied()).toBeFalse();
  }));

  it('should fallback to document.execCommand when clipboard API fails or is unavailable', fakeAsync(() => {
    if (navigator.clipboard) {
      spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.reject(new Error('Permission denied')));
    }
    spyOn(document, 'execCommand').and.returnValue(true);

    const event = new MouseEvent('click');
    component.copyInvoiceNumber(event);
    tick();

    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(mockToastService.showSuccess).toHaveBeenCalledWith('تم نسخ رقم الفاتورة');
    expect(component.copied()).toBeTrue();
  }));

  it('should not copy if invoiceNumber is empty or whitespace only', () => {
    let writeTextSpy: jasmine.Spy;
    if (navigator.clipboard) {
      writeTextSpy = spyOn(navigator.clipboard, 'writeText');
    } else {
      writeTextSpy = jasmine.createSpy('writeText');
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextSpy },
        configurable: true,
        writable: true
      });
    }

    fixture.componentRef.setInput('invoiceNumber', '   ');
    fixture.detectChanges();

    const event = new MouseEvent('click');
    component.copyInvoiceNumber(event);

    expect(writeTextSpy).not.toHaveBeenCalled();
    expect(mockToastService.showSuccess).not.toHaveBeenCalled();
  });
});
