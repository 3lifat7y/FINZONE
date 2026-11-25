import { Injectable, signal, computed, effect } from '@angular/core';

export type AppTheme = 'dark' | 'light';

/**
 * Global Theme Management Service
 * Controls application-wide Light Mode and Dark Mode for FINZONE POS.
 * Features:
 * - Reactive Signal-based theme state.
 * - Storage persistence via 'finzone_pos_theme' in localStorage.
 * - Anti-flash initialization with system preference fallback.
 * - Real-time DOM attribute ('data-theme') & class ('dark' | 'light') updates on document root.
 * - Dynamic PWA meta theme-color synchronization (#1C1426 in dark, #FAF9F6 in light).
 */
@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly storageKey = 'finzone_pos_theme';
  private readonly legacyStorageKey = 'younes_pos_theme';

  // Reactive theme state
  readonly currentTheme = signal<AppTheme>(this.getInitialTheme());

  // Computed state booleans
  readonly isDarkMode = computed(() => this.currentTheme() === 'dark');
  readonly isLightMode = computed(() => this.currentTheme() === 'light');

  constructor() {
    // Synchronize DOM whenever theme changes
    effect(() => {
      const theme = this.currentTheme();
      this.applyThemeToDom(theme);
    });
  }

  /**
   * Toggle between Dark Mode and Light Mode
   */
  toggleTheme(): void {
    const nextTheme: AppTheme = this.isDarkMode() ? 'light' : 'dark';
    this.setTheme(nextTheme);
  }

  /**
   * Explicitly set the active theme
   */
  setTheme(theme: AppTheme): void {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('disable-transitions');
    }

    // Immediately synchronize DOM attributes & classes synchronously (zero-delay, zero-flicker)
    this.applyThemeToDom(theme);
    this.currentTheme.set(theme);
    this.persistTheme(theme);

    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.documentElement.classList.remove('disable-transitions');
        });
      });
    }
  }

  /**
   * Determine initial theme from localStorage, or system preference, or default to 'dark'
   */
  private getInitialTheme(): AppTheme {
    if (typeof window === 'undefined') {
      return 'dark';
    }

    try {
      const stored = localStorage.getItem(this.storageKey) || localStorage.getItem(this.legacyStorageKey);
      if (stored === 'light' || stored === 'dark') {
        return stored;
      }

      // Check operating system preference if no saved preference exists
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        return 'light';
      }
    } catch {
      // In restricted environments, fallback to dark
    }

    // Default luxury brand identity
    return 'dark';
  }

  /**
   * Apply data-theme attribute and CSS classes to <html> root
   */
  private applyThemeToDom(theme: AppTheme): void {
    if (typeof document === 'undefined') {
      return;
    }

    const root = document.documentElement;
    root.setAttribute('data-theme', theme);

    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }

    // Synchronize meta theme-color for browser chrome and PWA titlebars (#0F1113 in dark mode, #F3F5F3 in light mode)
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme === 'dark' ? '#0F1113' : '#F3F5F3');
    }
  }

  /**
   * Persist theme preference in localStorage
   */
  private persistTheme(theme: AppTheme): void {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      localStorage.setItem(this.storageKey, theme);
    } catch {
      // Ignore storage errors in restricted private browsing
    }
  }
}
