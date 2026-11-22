import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrandLogoComponent } from './brand-logo.component';
import { ThemeService } from '../../../core/services/theme.service';
import { signal } from '@angular/core';

describe('BrandLogoComponent', () => {
  let component: BrandLogoComponent;
  let fixture: ComponentFixture<BrandLogoComponent>;
  let mockThemeService: Partial<ThemeService>;
  let isDarkModeSignal: ReturnType<typeof signal<boolean>>;

  beforeEach(async () => {
    isDarkModeSignal = signal(true);
    mockThemeService = {
      isDarkMode: isDarkModeSignal,
      isLightMode: signal(false),
      currentTheme: signal('dark'),
      toggleTheme: () => {
        isDarkModeSignal.update(d => !d);
      }
    };

    await TestBed.configureTestingModule({
      imports: [BrandLogoComponent],
      providers: [
        { provide: ThemeService, useValue: mockThemeService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BrandLogoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the brand logo component', () => {
    expect(component).toBeTruthy();
  });

  it('should use the fluorescent logo in Dark Mode', () => {
    expect(component.isDark()).toBe(true);
    expect(component.logoSrc()).toContain('mono-logo-fluorescent.png');
    const img: HTMLImageElement = fixture.nativeElement.querySelector('img');
    expect(img.src).toContain('mono-logo-fluorescent.png');
    expect(img.getAttribute('data-theme-logo')).toBe('fluorescent');
  });

  it('should switch immediately to the black logo in Light Mode', () => {
    isDarkModeSignal.set(false);
    fixture.detectChanges();

    expect(component.isDark()).toBe(false);
    expect(component.logoSrc()).toContain('mono-logo-black.png');
    const img: HTMLImageElement = fixture.nativeElement.querySelector('img');
    expect(img.src).toContain('mono-logo-black.png');
    expect(img.getAttribute('data-theme-logo')).toBe('black');
  });

  it('should respect forceTheme override', () => {
    fixture.componentRef.setInput('forceTheme', 'light');
    fixture.detectChanges();

    expect(component.isDark()).toBe(false);
    expect(component.logoSrc()).toContain('mono-logo-black.png');

    fixture.componentRef.setInput('forceTheme', 'dark');
    fixture.detectChanges();

    expect(component.isDark()).toBe(true);
    expect(component.logoSrc()).toContain('mono-logo-fluorescent.png');
  });

  it('should apply appropriate sizing classes', () => {
    fixture.componentRef.setInput('size', 'compact');
    fixture.detectChanges();
    let img: HTMLImageElement = fixture.nativeElement.querySelector('img');
    expect(img.className).toContain('max-w-[48px]');

    fixture.componentRef.setInput('size', 'xl');
    fixture.detectChanges();
    img = fixture.nativeElement.querySelector('img');
    expect(img.className).toContain('h-11');
  });

  it('should react immediately and update logo image src when toggleTheme() is triggered', () => {
    expect(component.isDark()).toBe(true);
    let img: HTMLImageElement = fixture.nativeElement.querySelector('img');
    expect(img.src).toContain('mono-logo-fluorescent.png');

    mockThemeService.toggleTheme!();
    fixture.detectChanges();

    expect(component.isDark()).toBe(false);
    img = fixture.nativeElement.querySelector('img');
    expect(img.src).toContain('mono-logo-black.png');

    mockThemeService.toggleTheme!();
    fixture.detectChanges();

    expect(component.isDark()).toBe(true);
    img = fixture.nativeElement.querySelector('img');
    expect(img.src).toContain('mono-logo-fluorescent.png');
  });
});
