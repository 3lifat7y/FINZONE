import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from './confirmation.service';

describe('ConfirmationService', () => {
  let service: ConfirmationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ConfirmationService]
    });
    service = TestBed.inject(ConfirmationService);
  });

  afterEach(() => {
    service.reject();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.activeDialog()).toBeNull();
  });

  it('should open confirmation dialog and resolve true when accepted', async () => {
    const promise = service.confirm({
      title: 'تأكيد الحذف',
      message: 'هل أنت متأكد من حذف هذا السجل؟',
      confirmText: 'نعم، احذف',
      cancelText: 'تراجع',
      variant: 'danger',
      warning: 'عملية غير قابلة للتراجع'
    });

    const active = service.activeDialog();
    expect(active).not.toBeNull();
    expect(active?.title).toBe('تأكيد الحذف');
    expect(active?.message).toBe('هل أنت متأكد من حذف هذا السجل؟');
    expect(active?.confirmText).toBe('نعم، احذف');
    expect(active?.cancelText).toBe('تراجع');
    expect(active?.variant).toBe('danger');
    expect(active?.warning).toBe('عملية غير قابلة للتراجع');

    service.accept();
    const result = await promise;
    expect(result).toBeTrue();
    expect(service.activeDialog()).toBeNull();
  });

  it('should open confirmation dialog and resolve false when rejected', async () => {
    const promise = service.confirm('هل ترغب في المتابعة؟');

    expect(service.activeDialog()).not.toBeNull();
    service.reject();

    const result = await promise;
    expect(result).toBeFalse();
    expect(service.activeDialog()).toBeNull();
  });

  it('should safely cancel previous dialog if a new confirmation is opened', async () => {
    const promise1 = service.confirm('السؤال الأول');
    const promise2 = service.confirm('السؤال الثاني');

    const result1 = await promise1;
    expect(result1).toBeFalse();

    expect(service.activeDialog()?.message).toBe('السؤال الثاني');
    service.accept();
    const result2 = await promise2;
    expect(result2).toBeTrue();
  });
});
