import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IndustrySwitcherToolbarComponent } from './industry-switcher-toolbar.component';
import { StoreIndustryProfileDto } from '../../../core/models/industry-profile.models';

describe('IndustrySwitcherToolbarComponent', () => {
  let component: IndustrySwitcherToolbarComponent;
  let fixture: ComponentFixture<IndustrySwitcherToolbarComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IndustrySwitcherToolbarComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(IndustrySwitcherToolbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the industry switcher toolbar component', () => {
    expect(component).toBeTruthy();
  });

  it('should list all 6 business industries', () => {
    expect(component.industries.length).toBe(6);
    const codes = component.industries.map(i => i.code);
    expect(codes).toContain('RESTAURANT_CAFE');
    expect(codes).toContain('RETAIL_FOOD');
    expect(codes).toContain('RETAIL_FASHION');
    expect(codes).toContain('HEALTHCARE_PHARMACY');
    expect(codes).toContain('ELECTRONICS');
    expect(codes).toContain('GENERAL_RETAIL');
  });

  it('should emit industrySelected with accurate profile and capabilities', () => {
    let emitted: StoreIndustryProfileDto | null = null;
    component.industrySelected.subscribe(p => emitted = p);

    const restaurant = component.industries.find(i => i.code === 'RESTAURANT_CAFE');
    expect(restaurant).toBeTruthy();
    component.selectIndustry(restaurant!);

    expect(emitted).toBeTruthy();
    expect(emitted!.industryCode).toBe('RESTAURANT_CAFE');
    expect(emitted!.capabilities).toContain('KitchenOrders');
    expect(emitted!.hasValidProfile).toBeTrue();
  });
});
