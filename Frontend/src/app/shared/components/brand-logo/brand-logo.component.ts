import { Component, inject, input, computed, ChangeDetectionStrategy, ChangeDetectorRef, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeService, AppTheme } from '../../../core/services/theme.service';

export type BrandLogoSize = 'compact' | 'sm' | 'md' | 'lg' | 'xl' | 'custom';

/**
 * Centralized, Theme-Aware MONO Brand Logo Component
 * 
 * Automatically switches between:
 * - MONO Fluorescent Logo (Dark Mode)
 * - MONO Black Logo (Light Mode)
 * 
 * Guarantees strict preservation of original 1024x270 aspect ratio (approx 3.79:1),
 * supports multiple pre-calibrated sizes, and reacts instantly to global theme changes.
 */
@Component({
  selector: 'app-brand-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <img
      [src]="logoSrc()"
      [alt]="alt()"
      [class]="computedClasses()"
      loading="eager"
      decoding="async"
      [attr.data-theme-logo]="isDark() ? 'fluorescent' : 'black'"
      [attr.data-size]="size()"
    />
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 0;
    }
    img {
      max-width: 100%;
      height: auto;
      object-fit: contain;
      user-select: none;
      -webkit-user-drag: none;
    }
  `]
})
export class BrandLogoComponent {
  private readonly theme = inject(ThemeService);
  private readonly cdr = inject(ChangeDetectorRef);

  constructor() {
    effect(() => {
      // Actively track reactive theme changes and mark for immediate change detection
      this.theme.currentTheme();
      this.forceTheme();
      this.logoSrc();
      this.cdr.markForCheck();
    });
  }

  /** Predefined size variants */
  readonly size = input<BrandLogoSize>('md');

  /** Custom CSS classes to append */
  readonly customClass = input<string>('');

  /** Accessible alternative text */
  readonly alt = input<string>('شعار MONO لنقاط البيع');

  /** Optional manual theme override ('dark' | 'light' | null) */
  readonly forceTheme = input<AppTheme | null>(null);

  /** Format to display: 'png' (transparent alpha) or 'jpg' (original raster) */
  readonly format = input<'png' | 'jpg'>('png');

  /** Whether Dark Mode logo (Fluorescent) should be active */
  readonly isDark = computed(() => {
    const forced = this.forceTheme();
    if (forced) {
      return forced === 'dark';
    }
    return this.theme.isDarkMode();
  });

  /** Path to the resolved theme logo asset */
  readonly logoSrc = computed(() => {
    const dark = this.isDark();
    const ext = this.format();
    if (dark) {
      return `assets/images/branding/mono-logo-fluorescent.${ext}`;
    }
    return `assets/images/branding/mono-logo-black.${ext}`;
  });

  /** Resolved utility classes based on size variant */
  readonly computedClasses = computed(() => {
    const s = this.size();
    const extra = this.customClass();

    let baseClass = 'w-auto object-contain transition-opacity duration-150';

    switch (s) {
      case 'compact':
        // Specially tuned for collapsed sidebar (64px width container)
        baseClass += ' max-w-[48px] max-h-[16px]';
        break;
      case 'sm':
        baseClass += ' h-6 max-h-6';
        break;
      case 'md':
        baseClass += ' h-8 max-h-8';
        break;
      case 'lg':
        baseClass += ' h-9 sm:h-10 max-h-10';
        break;
      case 'xl':
        baseClass += ' h-11 sm:h-12 md:h-14 max-h-14';
        break;
      case 'custom':
        // Rely completely on customClass
        break;
    }

    return `${baseClass} ${extra}`.trim();
  });
}
