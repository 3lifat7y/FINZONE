import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BadgeComponent } from './badge.component';

describe('BadgeComponent', () => {
  let component: BadgeComponent;
  let fixture: ComponentFixture<BadgeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BadgeComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(BadgeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the badge component', () => {
    expect(component).toBeTruthy();
  });

  it('should apply success classes when variant is success', () => {
    fixture.componentRef.setInput('variant', 'success');
    fixture.detectChanges();
    const spanElement = fixture.nativeElement.querySelector('span');
    expect(spanElement.classList.contains('bg-[#14532D]')).toBeTrue();
  });
});
