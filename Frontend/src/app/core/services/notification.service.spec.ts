import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NotificationService, NOTIFICATION_DEFAULT_DURATIONS } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [NotificationService]
    });
    service = TestBed.inject(NotificationService);
  });

  afterEach(() => {
    service.dismissAll();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.notifications().length).toBe(0);
  });

  it('should push a success notification with default 3000ms duration', fakeAsync(() => {
    const id = service.success('تم الحفظ بنجاح');
    expect(id).toBeTruthy();
    expect(service.notifications().length).toBe(1);

    const notif = service.notifications()[0];
    expect(notif.type).toBe('success');
    expect(notif.message).toBe('تم الحفظ بنجاح');
    expect(notif.durationMs).toBe(NOTIFICATION_DEFAULT_DURATIONS.success);

    // Fast forward 3000ms
    tick(3000);
    expect(service.notifications().length).toBe(0);
  }));

  it('should push an error notification with default 6000ms duration and description', fakeAsync(() => {
    service.error('تعذر إتمام العملية', 'حدث خطأ غير متوقع في الاتصال');
    expect(service.notifications().length).toBe(1);

    const notif = service.notifications()[0];
    expect(notif.type).toBe('error');
    expect(notif.message).toBe('تعذر إتمام العملية');
    expect(notif.description).toBe('حدث خطأ غير متوقع في الاتصال');
    expect(notif.durationMs).toBe(NOTIFICATION_DEFAULT_DURATIONS.error);

    tick(5999);
    expect(service.notifications().length).toBe(1);
    tick(1);
    expect(service.notifications().length).toBe(0);
  }));

  it('should push a warning notification with default 5000ms duration', fakeAsync(() => {
    service.warning('الكمية منخفضة في المخزن');
    expect(service.notifications().length).toBe(1);

    const notif = service.notifications()[0];
    expect(notif.type).toBe('warning');
    expect(notif.durationMs).toBe(NOTIFICATION_DEFAULT_DURATIONS.warning);

    tick(5000);
    expect(service.notifications().length).toBe(0);
  }));

  it('should push an info notification with default 3000ms duration', fakeAsync(() => {
    service.info('جاري مزامنة البيانات');
    expect(service.notifications().length).toBe(1);

    const notif = service.notifications()[0];
    expect(notif.type).toBe('info');
    expect(notif.durationMs).toBe(NOTIFICATION_DEFAULT_DURATIONS.info);

    tick(3000);
    expect(service.notifications().length).toBe(0);
  }));

  it('should support custom duration', fakeAsync(() => {
    service.success('رسالة مؤقتة سريعة', 1000);
    expect(service.notifications().length).toBe(1);

    tick(999);
    expect(service.notifications().length).toBe(1);
    tick(1);
    expect(service.notifications().length).toBe(0);
  }));

  it('should support persistent notifications (durationMs = 0)', fakeAsync(() => {
    const id = service.show('warning', 'تنبيه دائم', undefined, 0);
    expect(service.notifications().length).toBe(1);

    // Fast-forward 1 hour
    tick(3600000);
    expect(service.notifications().length).toBe(1);

    // Dismiss manually
    service.dismiss(id);
    expect(service.notifications().length).toBe(0);
  }));

  it('should prevent duplicate notification flooding and refresh timer', fakeAsync(() => {
    const id1 = service.warning('تنبيه متكرر');
    expect(service.notifications().length).toBe(1);

    // Advance 4000ms (1000ms remaining)
    tick(4000);
    expect(service.notifications().length).toBe(1);

    // Trigger same notification again
    const id2 = service.warning('تنبيه متكرر');
    expect(id1).toBe(id2);
    // Still 1 notification
    expect(service.notifications().length).toBe(1);

    // Advance another 4000ms: timer was refreshed to 5000ms, so still alive
    tick(4000);
    expect(service.notifications().length).toBe(1);

    // Advance 1000ms more: now 5000ms passed since refresh
    tick(1000);
    expect(service.notifications().length).toBe(0);
  }));

  it('should handle multiple notifications stacking and individual dismissal', () => {
    const id1 = service.success('الرسالة الأولى', 0);
    const id2 = service.error('الرسالة الثانية', 0);
    const id3 = service.info('الرسالة الثالثة', 0);

    expect(service.notifications().length).toBe(3);

    service.dismiss(id2);
    expect(service.notifications().length).toBe(2);
    expect(service.notifications().map(n => n.id)).toEqual([id1, id3]);

    service.dismissAll();
    expect(service.notifications().length).toBe(0);
  });
});
