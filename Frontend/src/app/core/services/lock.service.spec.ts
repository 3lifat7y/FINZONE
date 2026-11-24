import { TestBed } from '@angular/core/testing';
import { LockService } from './lock.service';

describe('LockService', () => {
  let service: LockService;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [LockService]
    });
    service = TestBed.inject(LockService);
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('should be created with unlocked state by default', () => {
    expect(service).toBeTruthy();
    expect(service.isLocked()).toBeFalse();
    expect(service.lockReason()).toBeNull();
    expect(service.lockedAtCairo()).toBeNull();
  });

  it('should lock terminal with AutoLock reason and Cairo timestamp', () => {
    const formattedCairo = '03:45:12 م';
    service.lockTerminal('AutoLock', formattedCairo);

    expect(service.isLocked()).toBeTrue();
    expect(service.lockReason()).toBe('AutoLock');
    expect(service.lockedAtCairo()).toBe(formattedCairo);

    const stored = JSON.parse(sessionStorage.getItem('finzone_pos_lock_state') || '{}');
    expect(stored.isLocked).toBeTrue();
    expect(stored.reason).toBe('AutoLock');
    expect(stored.time).toBe(formattedCairo);
  });

  it('should lock terminal with Manual reason and default time if not provided', () => {
    service.lockTerminal('Manual');

    expect(service.isLocked()).toBeTrue();
    expect(service.lockReason()).toBe('Manual');
    expect(service.lockedAtCairo()).toBeTruthy();
  });

  it('should unlock terminal and clear stored lock state', () => {
    service.lockTerminal('Manual', '12:00:00 م');
    expect(service.isLocked()).toBeTrue();

    service.unlockTerminal();

    expect(service.isLocked()).toBeFalse();
    expect(service.lockReason()).toBeNull();
    expect(service.lockedAtCairo()).toBeNull();
    expect(sessionStorage.getItem('finzone_pos_lock_state')).toBeNull();
  });
});
