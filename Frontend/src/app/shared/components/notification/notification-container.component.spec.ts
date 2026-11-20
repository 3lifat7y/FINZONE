import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NotificationContainerComponent } from './notification-container.component';
import { NotificationService } from '../../../core/services/notification.service';

describe('NotificationContainerComponent', () => {
  let component: NotificationContainerComponent;
  let fixture: ComponentFixture<NotificationContainerComponent>;
  let notificationService: NotificationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationContainerComponent],
      providers: [NotificationService]
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationContainerComponent);
    component = fixture.componentInstance;
    notificationService = TestBed.inject(NotificationService);
    fixture.detectChanges();
  });

  afterEach(() => {
    notificationService.dismissAll();
  });

  it('should create the notification container', () => {
    expect(component).toBeTruthy();
    const container = fixture.nativeElement.querySelector('[role="region"]');
    expect(container).toBeTruthy();
  });

  it('should render active notifications with title and close button', () => {
    notificationService.success('تم الحفظ بنجاح', 'تفاصيل إضافية', 0);
    fixture.detectChanges();

    const notifCards = fixture.nativeElement.querySelectorAll('.notif-card');
    expect(notifCards.length).toBe(1);

    const titleEl = fixture.nativeElement.querySelector('.notif-message');
    expect(titleEl.textContent).toContain('تم الحفظ بنجاح');

    const descEl = fixture.nativeElement.querySelector('.notif-description');
    expect(descEl.textContent).toContain('تفاصيل إضافية');

    const closeBtn = fixture.nativeElement.querySelector('.notif-close-btn');
    expect(closeBtn).toBeTruthy();

    closeBtn.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.notif-card').length).toBe(0);
  });

  it('should render correct semantic classes for each notification type', () => {
    notificationService.error('خطأ أمني', undefined, 0);
    notificationService.warning('تحذير مخزني', undefined, 0);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.notif-card');
    expect(cards.length).toBe(2);
    expect(cards[0].classList.contains('notif-error')).toBeTrue();
    expect(cards[1].classList.contains('notif-warning')).toBeTrue();
  });
});
