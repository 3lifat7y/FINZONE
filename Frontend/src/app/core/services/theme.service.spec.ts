import { TestBed } from '@angular/core/testing';
import { ThemeService, AppTheme } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;
  const storageKey = 'finzone_pos_theme';

  beforeEach(() => {
    localStorage.removeItem(storageKey);
    TestBed.configureTestingModule({
      providers: [ThemeService]
    });
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    localStorage.removeItem(storageKey);
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark', 'light');
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should initialize with dark theme by default when no storage exists', () => {
    expect(service.currentTheme()).toBe('dark');
    expect(service.isDarkMode()).toBeTrue();
    expect(service.isLightMode()).toBeFalse();
  });

  it('should toggle from dark to light mode', () => {
    service.setTheme('dark');
    expect(service.isDarkMode()).toBeTrue();

    service.toggleTheme();
    expect(service.currentTheme()).toBe('light');
    expect(service.isLightMode()).toBeTrue();
    expect(service.isDarkMode()).toBeFalse();
  });

  it('should toggle from light to dark mode', () => {
    service.setTheme('light');
    expect(service.isLightMode()).toBeTrue();

    service.toggleTheme();
    expect(service.currentTheme()).toBe('dark');
    expect(service.isDarkMode()).toBeTrue();
  });

  it('should persist theme to localStorage', () => {
    service.setTheme('light');
    expect(localStorage.getItem(storageKey)).toBe('light');

    service.setTheme('dark');
    expect(localStorage.getItem(storageKey)).toBe('dark');
  });

  it('should apply data-theme attribute and CSS class to document root', () => {
    service.setTheme('light');
    TestBed.flushEffects();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBeTrue();
    expect(document.documentElement.classList.contains('dark')).toBeFalse();

    service.setTheme('dark');
    TestBed.flushEffects();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBeTrue();
    expect(document.documentElement.classList.contains('light')).toBeFalse();
  });
});
