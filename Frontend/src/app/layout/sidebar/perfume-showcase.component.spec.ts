import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PerfumeShowcaseComponent } from './perfume-showcase.component';

describe('PerfumeShowcaseComponent (Deprecated / Removed)', () => {
  let component: PerfumeShowcaseComponent;
  let fixture: ComponentFixture<PerfumeShowcaseComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PerfumeShowcaseComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(PerfumeShowcaseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the empty stub component without rendering any perfume images or containers', () => {
    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('img')).toBeNull();
    expect(compiled.querySelector('.perfume-container')).toBeNull();
    expect(compiled.querySelector('.feathered-vignette-overlay')).toBeNull();
  });
});
