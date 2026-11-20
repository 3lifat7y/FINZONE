import { TestBed } from '@angular/core/testing';
import { CairoDateService, toEnglishDigits } from './cairo-date.service';

describe('CairoDateService', () => {
  let service: CairoDateService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CairoDateService]
    });
    service = TestBed.inject(CairoDateService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('should be created and produce formatted Cairo date time with English digits', () => {
    expect(service).toBeTruthy();
    const formatted = service.formatCurrentTime();
    expect(formatted).toBeTruthy();
    expect(typeof formatted).toBe('string');
    // Ensure all digits are English (0-9) and no Arabic digits (٠-٩) appear
    expect(/[٠-٩]/.test(formatted)).toBeFalse();
  });

  it('should format date only in Cairo timezone with English digits', () => {
    const formattedDate = service.formatDateOnly(new Date('2026-11-05T12:00:00Z'));
    expect(formattedDate).toBeTruthy();
    expect(/[٠-٩]/.test(formattedDate)).toBeFalse();
  });

  it('should format date and time separately with English digits', () => {
    const testDate = new Date('2026-11-06T15:45:09Z');
    const dateFormatted = service.formatDateOnlyWithDay(testDate);
    const timeFormatted = service.formatTimeOnly(testDate);

    expect(dateFormatted).toContain('2026');
    expect(/[٠-٩]/.test(dateFormatted)).toBeFalse();
    expect(/[٠-٩]/.test(timeFormatted)).toBeFalse();
    expect(service.currentDateFormatted()).toBeTruthy();
    expect(service.currentTimeOnlyFormatted()).toBeTruthy();
  });

  it('should correctly convert Arabic digits to English digits', () => {
    const input = 'اليوم ٢٠٢٦/١١/٠٦ الساعة ٠٣:٢٥:٣٠';
    const output = toEnglishDigits(input);
    expect(output).toBe('اليوم 2026/11/06 الساعة 03:25:30');
    expect(/[٠-٩]/.test(output)).toBeFalse();
  });
});
