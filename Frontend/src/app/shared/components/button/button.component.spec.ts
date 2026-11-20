import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ButtonComponent } from './button.component';

describe('ButtonComponent', () => {
  let component: ButtonComponent;
  let fixture: ComponentFixture<ButtonComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ButtonComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ButtonComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the button component', () => {
    expect(component).toBeTruthy();
  });

  it('should apply primary styling classes by default', () => {
    const buttonElement = fixture.nativeElement.querySelector('button');
    expect(buttonElement.classList.contains('bg-[#F2BE45]')).toBeTrue();
  });

  it('should emit btnClick event when clicked', () => {
    let clicked = false;
    component.btnClick.subscribe(() => {
      clicked = true;
    });

    const buttonElement = fixture.nativeElement.querySelector('button');
    buttonElement.click();
    expect(clicked).toBeTrue();
  });
});
