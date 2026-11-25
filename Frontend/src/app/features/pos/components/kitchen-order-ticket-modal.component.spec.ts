import { ComponentFixture, TestBed } from '@angular/core/testing';
import { KitchenOrderTicketModalComponent, KotTicketData } from './kitchen-order-ticket-modal.component';

describe('KitchenOrderTicketModalComponent', () => {
  let component: KitchenOrderTicketModalComponent;
  let fixture: ComponentFixture<KitchenOrderTicketModalComponent>;

  const mockTicket: KotTicketData = {
    storeName: 'مطعم اللؤلؤة',
    orderNumber: 'KOT-202',
    orderType: 'DineIn',
    tableNumber: '7',
    dateTime: '07:30 م',
    cashierName: 'كاشير الصالة',
    orderNotes: 'بدون شطة للشيف',
    items: [
      {
        productId: 9101,
        productName: 'برجر دبل سوبريم',
        sellingPrice: 145,
        quantity: 2,
        lineTotal: 290,
        attributesJson: JSON.stringify({ size: 'وسط', kitchenNotes: 'بدون بصل' })
      }
    ]
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [KitchenOrderTicketModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(KitchenOrderTicketModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('ticketData', mockTicket);
    fixture.detectChanges();
  });

  it('should create the KOT component', () => {
    expect(component).toBeTruthy();
  });

  it('should format order type correctly in Arabic', () => {
    expect(component.formatOrderType('DineIn')).toBe('صالة (داخلي)');
    expect(component.formatOrderType('Takeaway')).toBe('سفري (تيك أواي)');
    expect(component.formatOrderType('Delivery')).toBe('توصيل (دليفري)');
  });

  it('should format modifiers and kitchen notes from attributes JSON while hiding internal flags', () => {
    const formatted = component.formatModifiers(mockTicket.items[0].attributesJson);
    expect(formatted).toContain('الحجم: وسط');
    expect(formatted).toContain('ملاحظات: بدون بصل');

    const internalOnly = component.formatModifiers(JSON.stringify({ productKind: 'MenuDish', hasModifiers: false }));
    expect(internalOnly).toBe('');
  });

  it('should display the restaurant store name inside KOT preview and isolated thermal container', () => {
    const html = fixture.nativeElement.textContent;
    expect(html).toContain('مطعم اللؤلؤة');
    expect(fixture.nativeElement.querySelector('#kot-ticket-isolated-container')).toBeTruthy();
  });
});
