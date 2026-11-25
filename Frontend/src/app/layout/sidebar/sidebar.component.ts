import { Component, input, output, inject, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router, NavigationEnd } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PwaService } from '../../core/services/pwa.service';
import { AuthService } from '../../core/services/auth.service';
import { IndustryContextService } from '../../core/services/industry-context.service';

export interface NavItem {
  label: string;
  dynamicLabel?: () => string;
  sublabel?: string;
  route: string;
  iconSvg: string;
  safeIconSvg?: SafeHtml;
  badge?: string;
  badgeVariant?: 'warning' | 'danger' | 'info';
  section?: string;
  adminOnly?: boolean;
  allowedIndustries?: string[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/**
 * Global Navigation Sidebar Component
 * Conforms to Global-Frontend-UI-UX-Design-System.md & Global-Frontend-Layout-and-Navigation.md:
 * - Detached vertical pill (#17191C in Light Mode, #111315 in Dark Mode, 24px radius).
 * - Collapsed by default on desktop (60px–64px width with tooltip bubbles).
 * - Active item indicator with elevated rounded tile (#2C3036) and Electric Lime dot (#E9FF78).
 * - 44px min touch target buttons, bilingual RTL layout.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink],
  template: `
    <aside
      [ngClass]="[
        'h-full flex flex-col justify-between bg-[#111315] text-[#F3F5F3] select-none z-30 transition-all duration-200 overflow-hidden rounded-[24px]',
        isMobileDrawer()
          ? 'w-full h-full border border-[#2D3339] shadow-2xl'
          : (collapsed()
              ? 'w-16 shadow-[0_10px_30px_-5px_rgba(17,19,21,0.18),0_4px_10px_-2px_rgba(17,19,21,0.10)] border border-[#2D3339]'
              : 'w-56 xl:w-64 shadow-[0_10px_30px_-5px_rgba(17,19,21,0.18),0_4px_10px_-2px_rgba(17,19,21,0.10)] border border-[#2D3339]')
      ]"
    >
      <!-- Top Brand Identity Header & Toggle Button (Strictly h-16 matching Top Navbar, Always Black Background) -->
      <div
        class="h-16 px-3 sm:px-4 border-b border-[#24272C] bg-[#000000] flex items-center justify-between flex-shrink-0 select-none transition-colors rounded-t-[24px]"
      >
        @if (isMobileDrawer() || !collapsed()) {
          <!-- Expanded or Mobile Header: Dynamic Registered Store Name -->
          <div class="flex items-center gap-2 min-w-0 flex-1 pl-2 overflow-hidden">
            <span class="w-2 h-2 rounded-full bg-[#E9FF78] flex-shrink-0 shadow-[0_0_8px_rgba(233,255,120,0.65)]" aria-hidden="true"></span>
            <span
              data-testid="sidebar-store-name"
              [title]="sidebarStoreName()"
              [ngClass]="sidebarStoreNameClass()"
              class="font-black text-[#FFFFFF] tracking-tight truncate leading-snug"
            >
              {{ sidebarStoreName() }}
            </span>
          </div>

          <!-- Collapse / Close Button (Top of Sidebar, 40px touch target) -->
          <button
            type="button"
            (click)="toggleCollapse.emit()"
            class="min-w-[40px] min-h-[40px] p-2 rounded-full bg-[#24272C] border border-[#2D3339] text-[#8B9690] hover:text-[#E9FF78] hover:bg-[#2C3036] focus:outline-none focus:ring-1 focus:ring-[#E9FF78] flex items-center justify-center flex-shrink-0 cursor-pointer shadow-xs transition-colors"
            [title]="isMobileDrawer() ? 'إغلاق القائمة' : 'طي القائمة الجانبية'"
            [attr.aria-label]="isMobileDrawer() ? 'إغلاق القائمة' : 'طي القائمة الجانبية'"
          >
            @if (isMobileDrawer()) {
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            } @else {
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
              </svg>
            }
          </button>
        } @else {
          <!-- Collapsed Header: Centered Restored Expand Toggle Button (No MONO logo in collapsed state) -->
          <div class="w-full h-full flex items-center justify-center">
            <button
              type="button"
              (click)="toggleCollapse.emit()"
              class="w-10 h-10 min-w-[40px] min-h-[40px] p-2 rounded-full bg-[#24272C] border border-[#2D3339] text-[#8B9690] hover:text-[#E9FF78] hover:bg-[#2C3036] focus:outline-none focus:ring-1 focus:ring-[#E9FF78] flex items-center justify-center cursor-pointer shadow-xs transition-colors"
              title="توسيع القائمة الجانبية"
              aria-label="توسيع القائمة الجانبية"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          </div>
        }
      </div>

      <!-- Scrollable Navigation Links Grouped into Filtered Arabic Sections -->
      <nav class="flex-1 overflow-y-auto px-2 py-2 pb-6 space-y-2 focus:outline-none touch-scroll hide-scrollbar">
        @for (section of visibleSections(); track section.title; let sIdx = $index) {
          <div class="space-y-1">
            <!-- Section Header (Only visible when expanded or mobile drawer) -->
            @if (isMobileDrawer() || !collapsed()) {
              <div class="px-3 pt-2.5 pb-1 text-[11px] font-bold text-[#8B9690] uppercase tracking-wider flex items-center gap-1.5 select-none">
                <span class="w-1.5 h-1.5 rounded-full bg-[#E9FF78]/80"></span>
                <span>{{ section.title }}</span>
              </div>
            } @else {
              @if (sIdx > 0) {
                <div class="my-1.5 mx-2 border-t border-[#24272C]"></div>
              }
            }

            @for (item of section.items; track item.route) {
              <a
                [routerLink]="item.route"
                [class.active-nav-item]="isRouteActive(item.route)"
                [attr.aria-current]="isRouteActive(item.route) ? 'page' : null"
                (click)="onNavItemClick(item)"
                [title]="getItemLabel(item)"
                [attr.title]="getItemLabel(item)"
                [attr.aria-label]="getItemLabel(item)"
                [ngClass]="[
                  'group flex items-center rounded-xl font-medium text-[#8B9690] hover:bg-[#24272C] hover:text-[#FFFFFF] min-h-[44px] transition-colors',
                  !isMobileDrawer() && collapsed() ? 'justify-center p-2.5 text-xs' : 'gap-3 px-3 py-2.5 text-xs sm:text-sm'
                ]"
              >
                <!-- Nav Icon with Clean Active Highlight -->
                <span
                  class="w-5 h-5 flex items-center justify-center flex-shrink-0 text-[#8B9690] group-hover:text-[#FFFFFF]"
                  [innerHTML]="item.safeIconSvg || getSafeSvg(item.iconSvg)"
                ></span>

                @if (isMobileDrawer() || !collapsed()) {
                  <div class="flex-1 flex items-center justify-between overflow-hidden">
                    <span class="truncate font-semibold">{{ getItemLabel(item) }}</span>
                    @if (isRouteActive(item.route)) {
                      <span class="w-1.5 h-1.5 rounded-full bg-[#E9FF78] flex-shrink-0 mr-1.5"></span>
                    }
                    @if (item.badge) {
                      <span
                        [ngClass]="getBadgeClass(item.badgeVariant)"
                        class="text-[10px] px-2 py-0.5 rounded-full font-bold shadow-xs truncate"
                      >
                        {{ item.badge }}
                      </span>
                    }
                  </div>
                }
              </a>
            }
          </div>
        }

        <!-- PWA Install Button (Sidebar) -->
        @if (pwa.canInstall() || (pwa.isIos() && !pwa.isStandalone())) {
          <div class="pt-2">
            <button
              type="button"
              (click)="pwa.promptInstall()"
              [title]="!isMobileDrawer() && collapsed() ? 'تثبيت التطبيق على جهازك' : ''"
              [ngClass]="[
                'w-full group flex items-center rounded-xl font-medium bg-[#E9FF78]/15 hover:bg-[#E9FF78]/25 border border-[#E9FF78]/30 text-[#E9FF78] min-h-[44px] transition-colors',
                !isMobileDrawer() && collapsed() ? 'justify-center p-2.5 text-xs' : 'gap-3 px-3.5 py-2.5 text-xs sm:text-sm'
              ]"
            >
              <svg class="w-5 h-5 flex-shrink-0 text-[#E9FF78]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              @if (isMobileDrawer() || !collapsed()) {
                <div class="flex-1 flex items-center justify-between overflow-hidden text-right">
                  <span class="truncate font-semibold">تثبيت التطبيق</span>
                  <span class="text-[9px] px-1.5 py-0.5 rounded-full bg-[#E9FF78] text-[#17191C] font-bold">PWA</span>
                </div>
              }
            </button>
          </div>
        }
      </nav>
    </aside>
  `,
  styles: [`
    :host {
      display: block;
      height: 100%;
      background: transparent !important;
      background-color: transparent !important;
      border-radius: 24px;
    }
    .active-nav-item {
      background-color: #2C3036 !important;
      color: #FFFFFF !important;
      font-weight: 700 !important;
      box-shadow: none !important;
    }
    .active-nav-item span {
      color: #FFFFFF !important;
    }
    .active-nav-item svg {
      stroke: #E9FF78 !important;
    }
  `]
})
export class SidebarComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  readonly pwa = inject(PwaService);
  readonly authService = inject(AuthService);
  readonly industryContext = inject(IndustryContextService, { optional: true });

  readonly sidebarStoreName = computed(() => {
    const active =
      typeof this.authService?.activeStore === 'function'
        ? this.authService.activeStore()?.storeName?.trim()
        : undefined;
    if (active && active !== 'متجر تجريبي' && active !== 'demo-store') {
      return active;
    }
    return 'نقطة البيع';
  });

  readonly sidebarStoreNameClass = computed(() => {
    const len = this.sidebarStoreName().length;
    if (len <= 14) {
      return 'text-base sm:text-[17px]';
    }
    if (len <= 22) {
      return 'text-sm sm:text-[15px]';
    }
    return 'text-xs sm:text-[13px]';
  });

  getItemLabel(item: NavItem): string {
    return item.dynamicLabel ? item.dynamicLabel() : item.label;
  }

  readonly collapsed = input<boolean>(false);
  readonly isMobileDrawer = input<boolean>(false);
  readonly toggleCollapse = output<void>();
  readonly navItemClick = output<NavItem>();

  readonly currentUrl = signal<string>(this.router.url || '');

  readonly activeRoute = computed(() => {
    const rawUrl = this.currentUrl();
    const url = rawUrl.split('?')[0].split('#')[0];
    const items = this.allNavSections.flatMap(s => s.items);

    // 1. Direct exact match
    const exact = items.find(i => i.route === url);
    if (exact) {
      return exact.route;
    }

    // 2. Longest prefix match
    let bestMatch: NavItem | null = null;
    let maxMatchLen = -1;

    for (const item of items) {
      if (item.route !== '/' && (url.startsWith(item.route + '/') || url.startsWith(item.route + '?'))) {
        if (item.route.length > maxMatchLen) {
          maxMatchLen = item.route.length;
          bestMatch = item;
        }
      }
    }

    if (bestMatch) {
      return bestMatch.route;
    }

    return url === '/' || url === '' ? '/dashboard' : '';
  });

  isRouteActive(route: string): boolean {
    return this.activeRoute() === route;
  }

  readonly allNavSections: NavSection[] = [
    {
      title: 'الرئيسية',
      items: [
        {
          label: 'الرئيسية',
          route: '/dashboard',
          section: 'Dashboard',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"/></svg>'
        }
      ]
    },
    {
      title: 'المبيعات',
      items: [
        {
          label: 'نقطة البيع (الكاشير)',
          route: '/pos',
          section: 'Sales',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>'
        },
        {
          label: 'سجل المبيعات',
          route: '/sales',
          section: 'Sales',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>'
        },
        {
          label: 'أجل المبيعات',
          route: '/sales/credit',
          section: 'Sales',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"/></svg>'
        },
        {
          label: 'المرتجعات',
          dynamicLabel: () => this.industryContext?.returnsNavLabel() || 'المرتجعات',
          route: '/returns',
          section: 'Sales',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"/></svg>'
        },
        {
          label: 'الصالات والطاولات',
          route: '/restaurant/tables',
          section: 'Sales',
          allowedIndustries: ['RESTAURANT_CAFE'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h7"/></svg>'
        },
        {
          label: 'شاشة المطبخ (KDS)',
          route: '/restaurant/kds',
          section: 'Sales',
          allowedIndustries: ['RESTAURANT_CAFE'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>'
        },
        {
          label: 'العروض والباقات',
          route: '/retail-food/promotions',
          section: 'Sales',
          allowedIndustries: ['RETAIL_FOOD', 'FOOD_GROCERY'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>'
        },
        {
          label: 'الضمان والصيانة',
          route: '/electronics/warranty',
          section: 'Sales',
          allowedIndustries: ['ELECTRONICS'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>'
        }
      ]
    },
    {
      title: 'المنتجات والمخزون',
      items: [
        {
          label: 'دليل المنتجات',
          dynamicLabel: () => this.industryContext?.catalogTitle() || 'دليل المنتجات',
          route: '/products',
          section: 'Products',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>'
        },
        {
          label: 'التصنيفات',
          dynamicLabel: () => this.industryContext?.categoriesNavLabel() || 'التصنيفات',
          route: '/categories',
          section: 'Categories',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>'
        },
        {
          label: 'مراقبة المخزون',
          route: '/inventory',
          section: 'Inventory',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2m0 10V7m6 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"/></svg>'
        },
        {
          label: 'مجموعات الإضافات',
          route: '/restaurant/modifiers',
          section: 'Products',
          allowedIndustries: ['RESTAURANT_CAFE'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>'
        },
        {
          label: 'تنبيهات الصلاحية',
          route: '/retail-food/expiry-alerts',
          section: 'Inventory',
          allowedIndustries: ['RETAIL_FOOD', 'FOOD_GROCERY'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>'
        },
        {
          label: 'أكواد الميزان (PLU)',
          route: '/retail-food/scale-plu',
          section: 'Products',
          allowedIndustries: ['RETAIL_FOOD', 'FOOD_GROCERY'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3"/></svg>'
        },
        {
          label: 'المقاسات والألوان',
          route: '/fashion/attributes',
          section: 'Products',
          allowedIndustries: ['RETAIL_FASHION'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z"/></svg>'
        },
        {
          label: 'التشغيلات والصلاحية',
          route: '/pharmacy/batches',
          section: 'Inventory',
          allowedIndustries: ['HEALTHCARE_PHARMACY'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>'
        },
        {
          label: 'دليل البدائل الدوائية',
          route: '/pharmacy/substitutes',
          section: 'Products',
          allowedIndustries: ['HEALTHCARE_PHARMACY'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/></svg>'
        },
        {
          label: 'سجل السيريال والـ IMEI',
          route: '/electronics/serials',
          section: 'Inventory',
          allowedIndustries: ['ELECTRONICS'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z"/></svg>'
        },
        {
          label: 'الخدمات السريعة',
          route: '/general-retail/services',
          section: 'Products',
          allowedIndustries: ['GENERAL_RETAIL'],
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>'
        }
      ]
    },
    {
      title: 'المشتريات والموردين',
      items: [
        {
          label: 'المشتريات والتوريد',
          route: '/purchases',
          section: 'Purchases',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-2m-4-1v8m0 0l3-3m-3 3L9 8m-5 5h2.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293h3.172a1 1 0 00.707-.293l2.414-2.414A1 1 0 0116.586 13H19"/></svg>'
        },
        {
          label: 'الموردين',
          route: '/suppliers',
          section: 'Purchases',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>'
        }
      ]
    },
    {
      title: 'العملاء',
      items: [
        {
          label: 'سجل العملاء',
          route: '/customers',
          section: 'Customers',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/></svg>'
        }
      ]
    },
    {
      title: 'الإدارة',
      items: [
        {
          label: 'إعدادات النظام',
          route: '/settings',
          section: 'Settings',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>'
        },
        {
          label: 'إدارة المستخدمين',
          route: '/settings/users',
          adminOnly: true,
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>'
        }
      ]
    }
  ];

  readonly visibleSections = computed(() => {
    const isAdmin = this.authService.isAdmin();
    return this.allNavSections
      .map(sec => ({
        ...sec,
        items: sec.items.filter(item => {
          if (item.allowedIndustries && item.allowedIndustries.length > 0) {
            if (!this.industryContext || !this.industryContext.supportsIndustry(...item.allowedIndustries)) {
              return false;
            }
          }
          if (item.adminOnly) {
            return isAdmin;
          }
          if (item.section) {
            if (item.route === '/suppliers') {
              return this.authService.hasSection('Suppliers') || this.authService.hasSection('Purchases');
            }
            return this.authService.hasSection(item.section);
          }
          return true;
        })
      }))
      .filter(sec => sec.items.length > 0);
  });

  private readonly exactMatchOptions = Object.freeze({ exact: true });
  private readonly defaultMatchOptions = Object.freeze({ exact: false });

  constructor() {
    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe((event: any) => {
        this.currentUrl.set(event.urlAfterRedirects || event.url);
      });

    for (const section of this.allNavSections) {
      for (const item of section.items) {
        item.safeIconSvg = this.sanitizer.bypassSecurityTrustHtml(item.iconSvg);
      }
    }
  }

  get navSections(): NavSection[] {
    return this.allNavSections;
  }

  get navItems(): NavItem[] {
    return this.visibleSections().flatMap(s => s.items);
  }

  onNavItemClick(item: NavItem): void {
    this.navItemClick.emit(item);
    // On tablet portrait (680px <= width < 1024px), if sidebar was manually expanded, collapse back to compact mode on navigation to maximize content workspace
    if (typeof window !== 'undefined' && window.innerWidth >= 680 && window.innerWidth < 1024 && !this.collapsed() && !this.isMobileDrawer()) {
      this.toggleCollapse.emit();
    }
  }

  getSafeSvg(svg: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  getRouterLinkActiveOptions(route: string): { exact: boolean } {
    const isPrefixOfAnother = this.allNavSections.some(sec =>
      sec.items.some(item => item.route !== route && item.route.startsWith(route + '/'))
    );
    if (isPrefixOfAnother || route === '/dashboard' || route === '/pos') {
      return this.exactMatchOptions;
    }
    return this.defaultMatchOptions;
  }

  getBadgeClass(variant?: 'warning' | 'danger' | 'info'): string {
    switch (variant) {
      case 'warning':
        return 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]';
      case 'danger':
        return 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]';
      case 'info':
      default:
        return 'bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE]';
    }
  }
}
