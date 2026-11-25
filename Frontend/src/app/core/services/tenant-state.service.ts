import { Injectable, signal, computed } from '@angular/core';

const CURRENCY_LABELS: Record<string, string> = {
  EGP: 'ج.م',
  SAR: 'ر.س',
  USD: '$',
  AED: 'د.إ',
  KWD: 'د.ك',
  QAR: 'ر.ق',
  BHD: 'د.ب',
  OMR: 'ر.ع',
  JOD: 'د.أ',
  EUR: '€',
  GBP: '£'
};

const TIMEZONE_LABELS: Record<string, string> = {
  'Africa/Cairo': 'توقيت مصر والقاهرة (Africa/Cairo)',
  'Egypt Standard Time': 'توقيت مصر والقاهرة (Africa/Cairo)',
  'Asia/Riyadh': 'توقيت مكة المكرمة (Asia/Riyadh)',
  'Arab Standard Time': 'توقيت مكة المكرمة (Asia/Riyadh)',
  'Asia/Dubai': 'توقيت الإمارات (Asia/Dubai)',
  'Asia/Kuwait': 'توقيت الكويت (Asia/Kuwait)',
  'UTC': 'التوقيت العالمي المنسق (UTC)'
};

const PREFS_STORAGE_KEY = 'finzone_store_preferences';

/**
 * Tenant State Service for Multi-Tenancy Core Foundation.
 * Holds client-side in-memory tenant state and store preferences (currency, timezone) as reactive signals.
 */
@Injectable({
  providedIn: 'root'
})
export class TenantStateService {
  readonly currentTenantId = signal<string | null>(null);
  readonly currentTenantSlug = signal<string | null>(null);

  readonly currency = signal<string>(this.loadStoredPreferences().currency);
  readonly timezone = signal<string>(this.loadStoredPreferences().timezone);

  readonly isResolved = computed(() => !!this.currentTenantId());

  readonly currencyLabel = computed(() => {
    const code = (this.currency() || 'EGP').toUpperCase();
    return CURRENCY_LABELS[code] || code;
  });

  readonly timezoneLabel = computed(() => {
    const tz = this.timezone() || 'Africa/Cairo';
    return TIMEZONE_LABELS[tz] || tz;
  });

  setTenant(tenantId: string, slug?: string): void {
    if (!tenantId || tenantId.trim() === '') {
      this.clearTenant();
      return;
    }
    this.currentTenantId.set(tenantId.trim());
    if (slug) {
      this.currentTenantSlug.set(slug.trim());
    }
  }

  setPreferences(currency?: string | null, timezone?: string | null): void {
    const nextCurrency = currency && currency.trim() ? currency.trim().toUpperCase() : this.currency();
    const nextTimezone = timezone && timezone.trim() ? timezone.trim() : this.timezone();

    this.currency.set(nextCurrency);
    this.timezone.set(nextTimezone);
    this.saveStoredPreferences(nextCurrency, nextTimezone);
  }

  formatAmount(amount: number | null | undefined, decimals = 2): string {
    const val = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0;
    return `${val.toFixed(decimals)} ${this.currencyLabel()}`;
  }

  clearTenant(): void {
    this.currentTenantId.set(null);
    this.currentTenantSlug.set(null);
    this.currency.set('EGP');
    this.timezone.set('Africa/Cairo');
    try {
      localStorage.removeItem(PREFS_STORAGE_KEY);
      sessionStorage.removeItem(PREFS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  private loadStoredPreferences(): { currency: string; timezone: string } {
    try {
      const raw = sessionStorage.getItem(PREFS_STORAGE_KEY) || localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          currency: typeof parsed?.currency === 'string' && parsed.currency.trim() ? parsed.currency.trim().toUpperCase() : 'EGP',
          timezone: typeof parsed?.timezone === 'string' && parsed.timezone.trim() ? parsed.timezone.trim() : 'Africa/Cairo'
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { currency: 'EGP', timezone: 'Africa/Cairo' };
  }

  private saveStoredPreferences(currency: string, timezone: string): void {
    try {
      const serialized = JSON.stringify({ currency, timezone });
      sessionStorage.setItem(PREFS_STORAGE_KEY, serialized);
      localStorage.setItem(PREFS_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage errors
    }
  }
}
