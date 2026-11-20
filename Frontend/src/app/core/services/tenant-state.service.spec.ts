import { TestBed } from '@angular/core/testing';
import { TenantStateService } from './tenant-state.service';

describe('TenantStateService', () => {
  let service: TenantStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TenantStateService]
    });
    service = TestBed.inject(TenantStateService);
  });

  it('should be created with unresolved state', () => {
    expect(service).toBeTruthy();
    expect(service.currentTenantId()).toBeNull();
    expect(service.currentTenantSlug()).toBeNull();
    expect(service.isResolved()).toBeFalse();
  });

  it('should set tenant identity and update computed isResolved signal', () => {
    const tenantId = '11111111-2222-3333-4444-555555555555';
    service.setTenant(tenantId, 'store-alexandria');

    expect(service.currentTenantId()).toBe(tenantId);
    expect(service.currentTenantSlug()).toBe('store-alexandria');
    expect(service.isResolved()).toBeTrue();
  });

  it('should clear tenant state on clearTenant()', () => {
    service.setTenant('11111111-2222-3333-4444-555555555555', 'store-cairo');
    expect(service.isResolved()).toBeTrue();

    service.clearTenant();
    expect(service.currentTenantId()).toBeNull();
    expect(service.currentTenantSlug()).toBeNull();
    expect(service.isResolved()).toBeFalse();
  });

  it('should clear tenant if empty or whitespace string is passed to setTenant()', () => {
    service.setTenant('   ');
    expect(service.currentTenantId()).toBeNull();
    expect(service.isResolved()).toBeFalse();
  });
});
