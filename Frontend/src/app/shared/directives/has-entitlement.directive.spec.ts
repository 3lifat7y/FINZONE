import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HasEntitlementDirective } from './has-entitlement.directive';
import { SubscriptionService } from '../../core/services/subscription.service';
import { signal } from '@angular/core';
import { SubscriptionDetailsDto } from '../../core/models/subscription.models';

@Component({
  template: `
    <div *hasEntitlement="'ai.invoice_ocr'; else lockedTpl" id="ai-feature">AI Feature Active</div>
    <ng-template #lockedTpl>
      <div id="locked-feature">Feature Locked</div>
    </ng-template>
  `,
  standalone: true,
  imports: [HasEntitlementDirective]
})
class TestHostComponent {}

describe('HasEntitlementDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let mockSubService: {
    subscription: ReturnType<typeof signal<SubscriptionDetailsDto | null>>;
    hasFeature: jasmine.Spy;
  };

  beforeEach(async () => {
    mockSubService = {
      subscription: signal<SubscriptionDetailsDto | null>(null),
      hasFeature: jasmine.createSpy('hasFeature')
    };

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        { provide: SubscriptionService, useValue: mockSubService }
      ]
    }).compileComponents();
  });

  it('should render main template when feature is entitled', () => {
    mockSubService.hasFeature.and.returnValue(true);
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const activeEl = fixture.debugElement.query(By.css('#ai-feature'));
    const lockedEl = fixture.debugElement.query(By.css('#locked-feature'));

    expect(activeEl).not.toBeNull();
    expect(activeEl.nativeElement.textContent).toContain('AI Feature Active');
    expect(lockedEl).toBeNull();
  });

  it('should render fallback template when feature is NOT entitled', () => {
    mockSubService.hasFeature.and.returnValue(false);
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const activeEl = fixture.debugElement.query(By.css('#ai-feature'));
    const lockedEl = fixture.debugElement.query(By.css('#locked-feature'));

    expect(activeEl).toBeNull();
    expect(lockedEl).not.toBeNull();
    expect(lockedEl.nativeElement.textContent).toContain('Feature Locked');
  });
});
