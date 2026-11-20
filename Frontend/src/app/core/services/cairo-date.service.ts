import { Injectable, signal, NgZone, OnDestroy } from '@angular/core';

export function toEnglishDigits(str: string): string {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return str.replace(/[٠-٩]/g, (d) => arabicDigits.indexOf(d).toString());
}

/**
 * Cairo Operational Retail Date & Time Service
 * Anchors all operations, audit logs, and dashboard summaries strictly to Cairo timezone (Africa/Cairo)
 * per Retail Operations Standard DEC-12.
 * Uses cached Intl.DateTimeFormat instances and signal-level updates without triggering
 * full-tree Angular Zone change detection every second.
 * Reference: Implementation-Plans/Frontend/05-SHARED-LAYOUT-AND-NAVIGATION/NAVIGATION-PLAN.md
 */
@Injectable({
  providedIn: 'root'
})
export class CairoDateService implements OnDestroy {
  private static readonly fullTimeFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: 'Africa/Cairo',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    numberingSystem: 'latn'
  });

  private static readonly dateOnlyWithDayFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: 'Africa/Cairo',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    numberingSystem: 'latn'
  });

  private static readonly timeOnlyFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    numberingSystem: 'latn'
  });

  private static readonly dateOnlyFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    numberingSystem: 'latn'
  });

  readonly currentTimeFormatted = signal<string>(this.formatCurrentTime());
  readonly currentDateFormatted = signal<string>(this.formatDateOnlyWithDay());
  readonly currentTimeOnlyFormatted = signal<string>(this.formatTimeOnly());

  private intervalId?: number;

  constructor(private readonly ngZone: NgZone) {
    this.startClock();
  }

  private startClock(): void {
    let lastDateStr = this.currentDateFormatted();
    // Run interval outside Angular zone to prevent change detection overhead every second
    this.ngZone.runOutsideAngular(() => {
      this.intervalId = window.setInterval(() => {
        const timeOnly = this.formatTimeOnly();
        const dateOnly = this.formatDateOnlyWithDay();

        // Signals are natively reactive and do not require ngZone.run() which would trigger full-tree CD
        this.currentTimeOnlyFormatted.set(timeOnly);
        if (dateOnly !== lastDateStr) {
          lastDateStr = dateOnly;
          this.currentDateFormatted.set(dateOnly);
        }
      }, 1000);
    });
  }

  formatCurrentTime(date: Date = new Date()): string {
    try {
      return toEnglishDigits(CairoDateService.fullTimeFormatter.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleString('ar-EG'));
    }
  }

  formatDateOnlyWithDay(date: Date = new Date()): string {
    try {
      return toEnglishDigits(CairoDateService.dateOnlyWithDayFormatter.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleDateString('ar-EG'));
    }
  }

  formatTimeOnly(date: Date = new Date()): string {
    try {
      return toEnglishDigits(CairoDateService.timeOnlyFormatter.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleTimeString('ar-EG'));
    }
  }

  formatDateOnly(date: Date = new Date()): string {
    try {
      return toEnglishDigits(CairoDateService.dateOnlyFormatter.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleDateString('ar-EG'));
    }
  }

  ngOnDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }
}
