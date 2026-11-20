import { TestBed } from '@angular/core/testing';
import { DialogService } from './dialog.service';

describe('DialogService', () => {
  let service: DialogService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DialogService]
    });
    service = TestBed.inject(DialogService);
  });

  afterEach(() => {
    service.cancel();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.activePrompt()).toBeNull();
  });

  it('should open prompt dialog and resolve entered string on submit', async () => {
    const promise = service.prompt({
      title: 'إدخال رقم الهاتف',
      placeholder: '01xxxxxxxxx',
      initialValue: '01012345678',
      required: true
    });

    const active = service.activePrompt();
    expect(active).not.toBeNull();
    expect(active?.title).toBe('إدخال رقم الهاتف');
    expect(active?.placeholder).toBe('01xxxxxxxxx');
    expect(active?.initialValue).toBe('01012345678');

    service.submit('01099998888');
    const result = await promise;
    expect(result).toBe('01099998888');
    expect(service.activePrompt()).toBeNull();
  });

  it('should resolve null when prompt is cancelled', async () => {
    const promise = service.prompt('أدخل اسم العميل');
    expect(service.activePrompt()).not.toBeNull();

    service.cancel();
    const result = await promise;
    expect(result).toBeNull();
    expect(service.activePrompt()).toBeNull();
  });
});
