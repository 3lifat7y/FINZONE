import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SidebarComponent } from './sidebar.component';
import { AuthService } from '../../core/services/auth.service';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  beforeEach(async () => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAdmin', 'hasSection', 'isAuthenticated']);
    authServiceSpy.isAdmin.and.returnValue(true);
    authServiceSpy.hasSection.and.returnValue(true);
    authServiceSpy.isAuthenticated.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the sidebar component', () => {
    expect(component).toBeTruthy();
  });

  it('should display the official MONO brand logo at the top of the sidebar', () => {
    fixture.componentRef.setInput('collapsed', false);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const brandLogo = compiled.querySelector('app-brand-logo');
    expect(brandLogo).toBeTruthy();
  });

  it('should have a top header height strictly class h-16 matching the Navbar', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const header = compiled.querySelector('div.h-16');
    expect(header).toBeTruthy();
  });

  it('should omit unnecessary English branding subtitles like PERFUMES & COSMETICS', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const content = compiled.textContent || '';
    expect(content).not.toContain('PERFUMES & COSMETICS');
    expect(content).not.toContain('YOUNES PERFUMES POS');
  });

  it('should display Returns item without any pending "معلق" badge', () => {
    const returnsItem = component.navItems.find(i => i.route === '/returns');
    expect(returnsItem).toBeDefined();
    expect(returnsItem?.label).toBe('المرتجعات');
    expect(returnsItem?.badge).toBeUndefined();

    const compiled = fixture.nativeElement as HTMLElement;
    const returnsLink = compiled.querySelector('a[href="/returns"]');
    expect(returnsLink).toBeTruthy();
    expect(returnsLink?.textContent).not.toContain('معلق');
  });

    it('should organize navigation into 6 clear Arabic sections', () => {
    expect(component.navSections.length).toBe(6);
    expect(component.navSections.map((s: { title: string }) => s.title)).toEqual([
      'الرئيسية',
      'المبيعات',
      'المنتجات والمخزون',
      'المشتريات والموردين',
      'العملاء',
      'الإدارة'
    ]);
  });

  it('should render section headings in expanded state', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const sectionHeadings = Array.from(compiled.querySelectorAll('nav div.text-\\[11px\\]'))
      .map(el => el.textContent?.trim());
    expect(sectionHeadings).toContain('الرئيسية');
    expect(sectionHeadings).toContain('المبيعات');
    expect(sectionHeadings).toContain('المنتجات والمخزون');
    expect(sectionHeadings).toContain('المشتريات والموردين');
    expect(sectionHeadings).toContain('العملاء');
    expect(sectionHeadings).toContain('الإدارة');
  });

  it('should render a toggle button at the top of the sidebar', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const toggleButton = compiled.querySelector('button[aria-label="طي القائمة الجانبية"], button[aria-label="توسيع القائمة الجانبية"]');
    expect(toggleButton).toBeTruthy();
  });

  it('should emit toggleCollapse when the top toggle button is clicked', () => {
    spyOn(component.toggleCollapse, 'emit');
    const compiled = fixture.nativeElement as HTMLElement;
    const toggleButton = compiled.querySelector('button[aria-label="طي القائمة الجانبية"]') as HTMLButtonElement;
    expect(toggleButton).toBeTruthy();

    toggleButton.click();
    expect(component.toggleCollapse.emit).toHaveBeenCalled();
  });

  it('should hide labels and display icons only with tooltips when collapsed is true', () => {
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    // Labels should not be rendered
    const textLabels = compiled.querySelectorAll('nav a span.truncate');
    expect(textLabels.length).toBe(0);

    // Section headings should not be rendered
    const sectionHeadings = compiled.querySelectorAll('nav div.text-\\[11px\\]');
    expect(sectionHeadings.length).toBe(0);

    // Nav icons remain present, accessible, and each link has a title tooltip
    const navLinks = compiled.querySelectorAll('nav a');
    expect(navLinks.length).toBe(component.navItems.length);
    navLinks.forEach(link => {
      const title = (link as HTMLElement).title || link.getAttribute('title');
      expect(title).toBeTruthy();
      expect(link.querySelector('svg')).toBeTruthy();
    });

    // Collapsed header restores expand button, removes small logo, and button emits toggleCollapse
    const expandButton = compiled.querySelector('button[aria-label="توسيع القائمة الجانبية"]');
    expect(expandButton).toBeTruthy();
    const brandLogo = compiled.querySelector('app-brand-logo');
    expect(brandLogo).toBeFalsy();
  });

  it('should completely omit the perfume showcase and image at the bottom when expanded', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const showcase = compiled.querySelector('app-perfume-showcase');
    expect(showcase).toBeNull();
    const perfumeImg = compiled.querySelector('img[src*="perfume"]');
    expect(perfumeImg).toBeNull();
  });

  it('should completely omit the perfume showcase when collapsed', () => {
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const showcase = compiled.querySelector('app-perfume-showcase');
    expect(showcase).toBeNull();
  });

  it('should completely omit the old admin section ("مسؤول المركز", "مشغل النظام", "Role: Admin")', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const content = compiled.textContent || '';
    expect(content).not.toContain('مسؤول المركز');
    expect(content).not.toContain('Role: Admin');
    expect(content).not.toContain('مشغل النظام');
  });

  describe('Active Route Isolation', () => {
    it('should enforce exact matching for /sales to prevent simultaneous activation with /sales/credit', () => {
      const salesOptions = component.getRouterLinkActiveOptions('/sales');
      expect(salesOptions.exact).toBeTrue();
    });

    it('should allow subset matching for /sales/credit so child actions remain active', () => {
      const creditOptions = component.getRouterLinkActiveOptions('/sales/credit');
      expect(creditOptions.exact).toBeFalse();
    });

    it('should enforce exact matching for /dashboard and /pos', () => {
      expect(component.getRouterLinkActiveOptions('/dashboard').exact).toBeTrue();
      expect(component.getRouterLinkActiveOptions('/pos').exact).toBeTrue();
    });

    it('should enforce exact matching for /settings to prevent simultaneous activation with /settings/users', () => {
      const settingsOptions = component.getRouterLinkActiveOptions('/settings');
      expect(settingsOptions.exact).toBeTrue();
    });

    it('should allow subset matching for /settings/users so child actions (create/edit/permissions) remain active', () => {
      const usersOptions = component.getRouterLinkActiveOptions('/settings/users');
      expect(usersOptions.exact).toBeFalse();
    });

    it('should allow subset matching for catalog and intake routes', () => {
      expect(component.getRouterLinkActiveOptions('/products').exact).toBeFalse();
      expect(component.getRouterLinkActiveOptions('/purchases').exact).toBeFalse();
      expect(component.getRouterLinkActiveOptions('/customers').exact).toBeFalse();
    });
  });

  describe('Rounded Geometry in Both States', () => {
    it('should maintain rounded outer corners (rounded-[24px]) in expanded state', () => {
      fixture.componentRef.setInput('collapsed', false);
      fixture.detectChanges();

      const aside = fixture.nativeElement.querySelector('aside');
      expect(aside).toBeTruthy();
      expect(aside.classList.contains('rounded-[24px]')).toBeTrue();
      expect(aside.classList.contains('w-56') || aside.classList.contains('xl:w-64')).toBeTrue();
    });

    it('should maintain rounded outer corners (rounded-[24px]) in collapsed state', () => {
      fixture.componentRef.setInput('collapsed', true);
      fixture.detectChanges();

      const aside = fixture.nativeElement.querySelector('aside');
      expect(aside).toBeTruthy();
      expect(aside.classList.contains('rounded-[24px]')).toBeTrue();
      expect(aside.classList.contains('w-16')).toBeTrue();
    });

    it('should preserve rounded geometry across collapse/expand transitions', () => {
      // Toggle to collapsed
      fixture.componentRef.setInput('collapsed', true);
      fixture.detectChanges();
      const aside = fixture.nativeElement.querySelector('aside');
      expect(aside.classList.contains('rounded-[24px]')).toBeTrue();

      // Toggle back to expanded
      fixture.componentRef.setInput('collapsed', false);
      fixture.detectChanges();
      expect(aside.classList.contains('rounded-[24px]')).toBeTrue();
    });
  });
});
