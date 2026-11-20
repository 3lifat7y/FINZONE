import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalComponent } from './modal.component';

describe('ModalComponent', () => {
  let component: ModalComponent;
  let fixture: ComponentFixture<ModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should not render when isOpen is false', () => {
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();
    const modalElement = fixture.nativeElement.querySelector('.fixed');
    expect(modalElement).toBeNull();
  });

  it('should render when isOpen is true', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('title', 'نافذة تجريبية');
    fixture.detectChanges();
    const titleElement = fixture.nativeElement.querySelector('h2');
    expect(titleElement.textContent).toContain('نافذة تجريبية');
  });

  it('should emit closed when close button is clicked', () => {
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    const closeButton = fixture.nativeElement.querySelector('button');
    closeButton.click();
    expect(closed).toBeTrue();
  });
});
