import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { SidebarComponent } from './sidebar.component';
import { AuthService } from '../../core/services/auth.service';
import { IndustryContextService, normalizeIndustryCode } from '../../core/services/industry-context.service';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let currentIndustryCode: ReturnType<typeof signal<string>>;
  let activeStoreSig: ReturnType<typeof signal<{ tenantId: string; storeName: string; role: string; isActive: boolean; isCurrent: boolean } | null>>;

  beforeEach(async () => {
    activeStoreSig = signal({
      tenantId: '11111111-1111-1111-1111-111111111111',
      storeName: 'مطعم النخبة للمأكولات',
      role: 'TenantOwner',
      isActive: true,
      isCurrent: true
    });
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAdmin', 'hasSection', 'isAuthenticated'], {
      activeStore: activeStoreSig
    });
    authServiceSpy.isAdmin.and.returnValue(true);
    authServiceSpy.hasSection.and.returnValue(true);
    authServiceSpy.isAuthenticated.and.returnValue(true);
    currentIndustryCode = signal<string>('');

    const mockIndustryContext = {
      supportsIndustry: (...codes: string[]) => {
        const cur = normalizeIndustryCode(currentIndustryCode());
        return !!cur && codes.some((c) => normalizeIndustryCode(c) === cur);
      },
      catalogTitle: () => (currentIndustryCode() === 'RESTAURANT_CAFE' ? 'قائمة الطعام والمنيو' : 'دليل المنتجات'),
      categoriesNavLabel: () => (currentIndustryCode() === 'RESTAURANT_CAFE' ? 'أقسام المنيو' : 'التصنيفات'),
      returnsNavLabel: () => (currentIndustryCode() === 'RETAIL_FASHION' ? 'المرتجعات والاستبدال' : 'المرتجعات')
    };

    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceSpy },
        { provide: IndustryContextService, useValue: mockIndustryContext }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the sidebar component', () => {
    expect(component).toBeTruthy();
  });

  it('should display the dynamic registered store name at the top of the sidebar and resize cleanly for longer names', () => {
    fixture.componentRef.setInput('collapsed', false);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const storeNameEl = compiled.querySelector('[data-testid="sidebar-store-name"]') as HTMLElement;
    expect(storeNameEl).toBeTruthy();
    expect(storeNameEl.textContent?.trim()).toBe('مطعم النخبة للمأكولات');
    expect(compiled.querySelector('app-brand-logo')).toBeFalsy();

    activeStoreSig.set({
      tenantId: '22222222-2222-2222-2222-222222222222',
      storeName: 'سوبر ماركت البركة الكبرى للتجارة الحديثة',
      role: 'TenantOwner',
      isActive: true,
      isCurrent: true
    });
    fixture.detectChanges();
    expect(storeNameEl.textContent?.trim()).toBe('سوبر ماركت البركة الكبرى للتجارة الحديثة');
    expect(component.sidebarStoreNameClass()).toContain('text-xs');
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

    // Collapsed header restores expand button, hides store name text, and button emits toggleCollapse
    const expandButton = compiled.querySelector('button[aria-label="توسيع القائمة الجانبية"]');
    expect(expandButton).toBeTruthy();
    const storeNameEl = compiled.querySelector('[data-testid="sidebar-store-name"]');
    expect(storeNameEl).toBeFalsy();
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

  describe('Industry-Specific Dynamic Navigation (Phase 01)', () => {
    it('should show only restaurant routes and dynamic labels for RESTAURANT_CAFE', () => {
      currentIndustryCode.set('RESTAURANT_CAFE');
      fixture.detectChanges();

      const routes = component.navItems.map(i => i.route);
      expect(routes).toContain('/restaurant/tables');
      expect(routes).toContain('/restaurant/kds');
      expect(routes).toContain('/restaurant/modifiers');
      expect(routes).not.toContain('/inventory/batches');
      expect(routes).not.toContain('/inventory/serials');
      expect(routes).not.toContain('/fashion/attributes');

      const text = fixture.nativeElement.textContent;
      expect(text).toContain('قائمة الطعام والمنيو');
      expect(text).toContain('أقسام المنيو');
      expect(text).toContain('الصالات والطاولات');
    });

    it('should show pharmacy routes and hide restaurant/electronics routes for HEALTHCARE_PHARMACY', () => {
      currentIndustryCode.set('HEALTHCARE_PHARMACY');
      fixture.detectChanges();

      const routes = component.navItems.map(i => i.route);
      expect(routes).toContain('/pharmacy/batches');
      expect(routes).toContain('/pharmacy/substitutes');
      expect(routes).not.toContain('/restaurant/tables');
      expect(routes).not.toContain('/electronics/serials');
    });

    it('should show fashion routes and exchange label for RETAIL_FASHION', () => {
      currentIndustryCode.set('RETAIL_FASHION');
      fixture.detectChanges();

      const routes = component.navItems.map(i => i.route);
      expect(routes).toContain('/fashion/attributes');
      expect(routes).not.toContain('/retail-food/promotions');
      expect(fixture.nativeElement.textContent).toContain('المرتجعات والاستبدال');
    });

    it('should show electronics serial and warranty routes for ELECTRONICS', () => {
      currentIndustryCode.set('ELECTRONICS');
      fixture.detectChanges();

      const routes = component.navItems.map(i => i.route);
      expect(routes).toContain('/electronics/serials');
      expect(routes).toContain('/electronics/warranty');
      expect(routes).not.toContain('/restaurant/kds');
    });
  });
});
