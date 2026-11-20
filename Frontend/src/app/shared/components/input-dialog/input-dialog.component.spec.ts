import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { InputDialogComponent } from './input-dialog.component';
import { DialogService } from '../../../core/services/dialog.service';

describe('InputDialogComponent', () => {
  let component: InputDialogComponent;
  let fixture: ComponentFixture<InputDialogComponent>;
  let dialogService: DialogService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InputDialogComponent],
      providers: [DialogService]
    }).compileComponents();

    fixture = TestBed.createComponent(InputDialogComponent);
    component = fixture.componentInstance;
    dialogService = TestBed.inject(DialogService);
    fixture.detectChanges();
  });

  afterEach(() => {
    dialogService.cancel();
  });

  it('should not render anything when no active prompt', () => {
    expect(fixture.nativeElement.querySelector('.prompt-panel')).toBeNull();
  });

  it('should render input dialog and submit valid text', fakeAsync(() => {
    let result: string | null = undefined as any;
    dialogService.prompt({
      title: 'إدخال اسم الزبون',
      placeholder: 'الاسم ثلاثي',
      initialValue: 'محمد أحمد'
    }).then(val => { result = val; });

    fixture.detectChanges();
    tick(100);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.prompt-panel');
    expect(panel).toBeTruthy();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('.prompt-input');
    expect(input.value).toBe('محمد أحمد');

    // Change input value
    input.value = 'علي حسن';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.prompt-btn-submit');
    submitBtn.click();
    tick(50);
    fixture.detectChanges();

    expect(result).toBe('علي حسن');
    expect(fixture.nativeElement.querySelector('.prompt-panel')).toBeNull();
  }));

  it('should display error message when required input is empty', fakeAsync(() => {
    let result: string | null = undefined as any;
    dialogService.prompt({
      title: 'إدخال السبب',
      required: true,
      validationErrorMessage: 'يجب إدخال السبب للمتابعة'
    }).then(val => { result = val; });

    fixture.detectChanges();
    tick(100);
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('.prompt-input');
    input.value = '';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.prompt-btn-submit');
    submitBtn.click();
    fixture.detectChanges();

    expect(result).toBeUndefined(); // Did not submit
    const errorEl = fixture.nativeElement.querySelector('.prompt-error');
    expect(errorEl).toBeTruthy();
    expect(errorEl.textContent).toContain('يجب إدخال السبب للمتابعة');
  }));

  it('should resolve null when prompt is cancelled', fakeAsync(() => {
    let result: string | null = undefined as any;
    dialogService.prompt({ title: 'إلغاء' }).then(val => { result = val; });

    tick(100);
    fixture.detectChanges();

    const cancelBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.prompt-btn-cancel');
    cancelBtn.click();
    tick(50);
    fixture.detectChanges();

    expect(result).toBeNull();
  }));

  it('should resolve null on Escape key', fakeAsync(() => {
    let result: string | null = undefined as any;
    dialogService.prompt({ title: 'هروب' }).then(val => { result = val; });

    tick(100);
    fixture.detectChanges();

    const event = new KeyboardEvent('keydown', { key: 'Escape' });
    document.dispatchEvent(event);
    tick(50);
    fixture.detectChanges();

    expect(result).toBeNull();
  }));
});
