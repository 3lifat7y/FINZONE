import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ConfirmationDialogComponent } from './confirmation-dialog.component';
import { ConfirmationService } from '../../../core/services/confirmation.service';

describe('ConfirmationDialogComponent', () => {
  let component: ConfirmationDialogComponent;
  let fixture: ComponentFixture<ConfirmationDialogComponent>;
  let confirmationService: ConfirmationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConfirmationDialogComponent],
      providers: [ConfirmationService]
    }).compileComponents();

    fixture = TestBed.createComponent(ConfirmationDialogComponent);
    component = fixture.componentInstance;
    confirmationService = TestBed.inject(ConfirmationService);
    fixture.detectChanges();
  });

  afterEach(() => {
    confirmationService.reject();
  });

  it('should not render anything when no active dialog', () => {
    expect(fixture.nativeElement.querySelector('.confirm-panel')).toBeNull();
  });

  it('should render dialog with title, message, and warning box', () => {
    confirmationService.confirm({
      title: 'تأكيد إلغاء الفاتورة',
      message: 'هل أنت متأكد من إلغاء الفاتورة المستلمة؟',
      warning: 'سيتم عكس المخزون ذرياً',
      confirmText: 'نعم، ألغِ الفاتورة',
      cancelText: 'تراجع',
      variant: 'danger'
    });
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.confirm-panel');
    expect(panel).toBeTruthy();

    const title = fixture.nativeElement.querySelector('.confirm-title');
    expect(title.textContent).toContain('تأكيد إلغاء الفاتورة');

    const msg = fixture.nativeElement.querySelector('.confirm-message');
    expect(msg.textContent).toContain('هل أنت متأكد من إلغاء الفاتورة المستلمة؟');

    const warning = fixture.nativeElement.querySelector('.confirm-warning-box');
    expect(warning.textContent).toContain('سيتم عكس المخزون ذرياً');

    const confirmBtn = fixture.nativeElement.querySelector('.confirm-btn-action');
    expect(confirmBtn.textContent).toContain('نعم، ألغِ الفاتورة');

    const cancelBtn = fixture.nativeElement.querySelector('.confirm-btn-cancel');
    expect(cancelBtn.textContent).toContain('تراجع');
  });

  it('should confirm action on confirm button click', fakeAsync(() => {
    let resolvedValue: boolean | undefined;
    confirmationService.confirm({
      title: 'حذف تصنيف',
      message: 'هل أنت متأكد؟'
    }).then(val => { resolvedValue = val; });

    fixture.detectChanges();

    const confirmBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.confirm-btn-action');
    confirmBtn.click();
    tick(100);
    fixture.detectChanges();

    expect(resolvedValue).toBeTrue();
    expect(fixture.nativeElement.querySelector('.confirm-panel')).toBeNull();
  }));

  it('should cancel action on cancel button click', fakeAsync(() => {
    let resolvedValue: boolean | undefined;
    confirmationService.confirm('هل ترغب في الخروج؟').then(val => { resolvedValue = val; });
    fixture.detectChanges();

    const cancelBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.confirm-btn-cancel');
    cancelBtn.click();
    tick(50);
    fixture.detectChanges();

    expect(resolvedValue).toBeFalse();
    expect(fixture.nativeElement.querySelector('.confirm-panel')).toBeNull();
  }));

  it('should cancel on Escape key press', fakeAsync(() => {
    let resolvedValue: boolean | undefined;
    confirmationService.confirm('اختبار الهروب').then(val => { resolvedValue = val; });
    fixture.detectChanges();

    const event = new KeyboardEvent('keydown', { key: 'Escape' });
    document.dispatchEvent(event);
    tick(50);
    fixture.detectChanges();

    expect(resolvedValue).toBeFalse();
  }));

  it('should cancel on backdrop click when closeOnBackdrop is true', fakeAsync(() => {
    let resolvedValue: boolean | undefined;
    confirmationService.confirm({
      title: 'خلفية',
      message: 'اختبار الخلفية',
      closeOnBackdrop: true
    }).then(val => { resolvedValue = val; });
    fixture.detectChanges();

    const backdrop: HTMLDivElement = fixture.nativeElement.querySelector('.confirm-backdrop');
    backdrop.click();
    tick(50);
    fixture.detectChanges();

    expect(resolvedValue).toBeFalse();
  }));
});
