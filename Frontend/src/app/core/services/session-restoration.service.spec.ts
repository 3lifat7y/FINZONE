import { TestBed } from '@angular/core/testing';
import { SessionRestorationService, TemporaryCartPayload } from './session-restoration.service';

describe('SessionRestorationService', () => {
  let service: SessionRestorationService;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [SessionRestorationService]
    });
    service = TestBed.inject(SessionRestorationService);
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.activeDraftId()).toBeNull();
  });

  it('should save and retrieve session snapshot', () => {
    service.saveSnapshot('/pos', { search: 'oud' }, 42);

    const snapshot = service.getSnapshot();
    expect(snapshot).toBeTruthy();
    expect(snapshot?.previousRoute).toBe('/pos');
    expect(snapshot?.queryParams).toEqual({ search: 'oud' });
    expect(snapshot?.activeSalesDraftId).toBe(42);
    expect(service.activeDraftId()).toBe(42);
  });

  it('should ignore saving snapshot if route is empty or /login', () => {
    service.saveSnapshot('/login');
    expect(service.getSnapshot()).toBeNull();

    service.saveSnapshot('');
    expect(service.getSnapshot()).toBeNull();
  });

  it('should clear snapshot', () => {
    service.saveSnapshot('/products');
    expect(service.getSnapshot()).toBeTruthy();

    service.clearSnapshot();
    expect(service.getSnapshot()).toBeNull();
  });

  it('should save, retrieve, and clear temporary cart payload', () => {
    const mockCart: TemporaryCartPayload = {
      cart: [{ productId: 10, quantity: 2, unitPrice: 250 }],
      customer: { note: 'Fragrance gift box' }
    };

    service.saveTemporaryCart(mockCart);
    const retrieved = service.getTemporaryCart();
    expect(retrieved?.cart).toEqual(mockCart.cart);
    expect(retrieved?.customer).toEqual(mockCart.customer);
    expect(retrieved?.savedAtUtc).toBeDefined();

    service.clearTemporaryCart();
    expect(service.getTemporaryCart()).toBeNull();
  });
});
