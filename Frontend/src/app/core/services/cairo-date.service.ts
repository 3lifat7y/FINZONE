import { Injectable, signal, NgZone, OnDestroy, inject, effect } from '@angular/core';
import { TenantStateService } from './tenant-state.service';

export function toEnglishDigits(str: string): string {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return str.replace(/[٠-٩]/g, (d) => arabicDigits.indexOf(d).toString());
}

interface FormatterSet {
  fullTime: Intl.DateTimeFormat;
  dateOnlyWithDay: Intl.DateTimeFormat;
  timeOnly: Intl.DateTimeFormat;
  dateOnly: Intl.DateTimeFormat;
  isoDate: Intl.DateTimeFormat;
}

/**
 * Store Operational Retail Date & Time Service
 * Formats all operations, audit logs, and dashboard summaries according to the active store's timezone
 * (falling back to Africa/Cairo when no tenant timezone is configured).
 */
@Injectable({
  providedIn: 'root'
})
export class CairoDateService implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly tenantState = inject(TenantStateService, { optional: true });

  private readonly formatterCache = new Map<string, FormatterSet>();

  readonly currentTimeFormatted = signal<string>(this.formatCurrentTime());
  readonly currentDateFormatted = signal<string>(this.formatDateOnlyWithDay());
  readonly currentTimeOnlyFormatted = signal<string>(this.formatTimeOnly());

  private intervalId?: number;

  constructor() {
    if (this.tenantState) {
      effect(() => {
        // Subscribe to timezone changes so displayed clock/date update immediately
        this.tenantState!.timezone();
        const now = new Date();
        this.currentTimeFormatted.set(this.formatCurrentTime(now));
        this.currentDateFormatted.set(this.formatDateOnlyWithDay(now));
        this.currentTimeOnlyFormatted.set(this.formatTimeOnly(now));
      });
    }
    this.startClock();
  }

  getActiveTimeZone(): string {
    return this.tenantState?.timezone() || 'Africa/Cairo';
  }

  getActiveTimeZoneLabel(): string {
    return this.tenantState?.timezoneLabel() || 'توقيت مصر والقاهرة (Africa/Cairo)';
  }

  private getFormatters(tzOverride?: string): FormatterSet {
    const tz = tzOverride || this.getActiveTimeZone();
    const cached = this.formatterCache.get(tz);
    if (cached) {
      return cached;
    }

    const createSet = (timeZone: string): FormatterSet => ({
      fullTime: new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone,
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        numberingSystem: 'latn'
      }),
      dateOnlyWithDay: new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone,
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        numberingSystem: 'latn'
      }),
      timeOnly: new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
        numberingSystem: 'latn'
      }),
      dateOnly: new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        numberingSystem: 'latn'
      }),
      isoDate: new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      })
    });

    try {
      const set = createSet(tz);
      this.formatterCache.set(tz, set);
      return set;
    } catch {
      const fallback = createSet('Africa/Cairo');
      this.formatterCache.set(tz, fallback);
      return fallback;
    }
  }

  private startClock(): void {
    let lastDateStr = this.currentDateFormatted();
    this.ngZone.runOutsideAngular(() => {
      this.intervalId = window.setInterval(() => {
        const now = new Date();
        const timeOnly = this.formatTimeOnly(now);
        const dateOnly = this.formatDateOnlyWithDay(now);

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
      return toEnglishDigits(this.getFormatters().fullTime.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleString('ar-EG'));
    }
  }

  formatDateOnlyWithDay(date: Date = new Date()): string {
    try {
      return toEnglishDigits(this.getFormatters().dateOnlyWithDay.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleDateString('ar-EG'));
    }
  }

  formatTimeOnly(date: Date = new Date()): string {
    try {
      return toEnglishDigits(this.getFormatters().timeOnly.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleTimeString('ar-EG'));
    }
  }

  formatDateOnly(date: Date = new Date()): string {
    try {
      return toEnglishDigits(this.getFormatters().dateOnly.format(date));
    } catch {
      return toEnglishDigits(date.toLocaleDateString('ar-EG'));
    }
  }

  getTodayIsoDate(date: Date = new Date()): string {
    try {
      return toEnglishDigits(this.getFormatters().isoDate.format(date));
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  ngOnDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }
}
