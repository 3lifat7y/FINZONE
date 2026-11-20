import { Component, input, output, inject, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router, NavigationEnd } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PwaService } from '../../core/services/pwa.service';
import { AuthService } from '../../core/services/auth.service';

export interface NavItem {
  label: string;
  sublabel?: string;
  route: string;
  iconSvg: string;
  safeIconSvg?: SafeHtml;
  badge?: string;
  badgeVariant?: 'warning' | 'danger' | 'info';
  section?: string;
  adminOnly?: boolean;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/**
 * Global Navigation Sidebar Component
 * Implements organized navigation sections in Dark Purple (#1C1426) with Golden Yellow (#F2BE45)
 * active indicators, collapsible width with smooth transition, top toggle button matching Navbar height (h-16),
 * prominent Arabic brand typography "يونس", and coarse-grained section-based authorization filtering.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink],
  template: `
    <aside
      [ngClass]="[
        'h-screen flex flex-col justify-between bg-[#1C1426] border-l border-[#453157] text-[#F4EFF8] select-none transition-[width] duration-200 ease-in-out z-30',
        isMobileDrawer() ? 'w-full h-full border-l-0' : (collapsed() ? 'w-20' : 'w-56 xl:w-64')
      ]"
    >
      <!-- Top Brand Identity Header & Toggle Button (Strictly h-16 matching Top Navbar) -->
      <div
        class="h-16 px-3 sm:px-4 border-b border-[#453157] bg-[#171020]/90 flex items-center justify-between flex-shrink-0 select-none"
      >
        @if (isMobileDrawer() || !collapsed()) {
          <!-- Expanded or Mobile Header: Large Bold Arabic Brand 'يونس' with Icon -->
          <div class="flex items-center gap-2.5 overflow-hidden">
            <div class="w-9 h-9 rounded-xl bg-[#F2BE45] p-0.5 flex items-center justify-center flex-shrink-0">
              <div class="w-full h-full bg-[#1C1426] rounded-[10px] flex items-center justify-center text-[#F2BE45]">
                <img
                  src="assets/images/younes-logo.png"
                  alt="شعار يونس"
                  class="w-6 h-6 object-contain pointer-events-none select-none drop-shadow-sm"
                />
              </div>
            </div>
            <div class="overflow-hidden">
              <h1 class="text-2xl font-black text-[#F2BE45] leading-none tracking-wide truncate drop-shadow-sm font-sans">
                يونس
              </h1>
            </div>
          </div>

          <!-- Collapse / Close Button (Top of Sidebar, 44px min touch target) -->
          <button
            type="button"
            (click)="toggleCollapse.emit()"
            class="min-w-[44px] min-h-[44px] p-2.5 rounded-lg bg-[#30213D] border border-[#453157] text-[#B9AFC2] hover:text-[#F2BE45] hover:bg-[#453157] transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-[#F2BE45] flex items-center justify-center flex-shrink-0 cursor-pointer"
            [title]="isMobileDrawer() ? 'إغلاق القائمة' : 'طي القائمة الجانبية'"
            [attr.aria-label]="isMobileDrawer() ? 'إغلاق القائمة' : 'طي القائمة الجانبية'"
          >
            @if (isMobileDrawer()) {
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            } @else {
              <svg class="w-4 h-4 transition-transform duration-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
              </svg>
            }
          </button>
        } @else {
          <!-- Collapsed Header: Centered Expand Toggle Button inside collapsed sidebar (80px width) -->
          <div class="w-full h-full flex items-center justify-center">
            <button
              type="button"
              (click)="toggleCollapse.emit()"
              class="w-11 h-11 min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-[#30213D] border border-[#453157] text-[#B9AFC2] hover:text-[#F2BE45] hover:bg-[#453157] transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-[#F2BE45] flex items-center justify-center cursor-pointer shadow-sm"
              title="توسيع القائمة الجانبية"
              aria-label="توسيع القائمة الجانبية"
            >
              <svg class="w-5 h-5 transition-transform duration-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          </div>
        }
      </div>

      <!-- Scrollable Navigation Links Grouped into Filtered Arabic Sections -->
      <nav class="flex-1 overflow-y-auto px-2.5 py-2 pb-6 space-y-2 focus:outline-none touch-scroll hide-scrollbar">
        @for (section of visibleSections(); track section.title; let sIdx = $index) {
          <div class="space-y-1">
            <!-- Section Header (Only visible when expanded or mobile drawer) -->
            @if (isMobileDrawer() || !collapsed()) {
              <div class="px-3 pt-2.5 pb-1 text-[11px] font-bold text-[#D99B32] uppercase tracking-wider flex items-center gap-1.5 select-none">
                <span class="w-1.5 h-1.5 rounded-full bg-[#D99B32]/80"></span>
                <span>{{ section.title }}</span>
              </div>
            } @else {
              @if (sIdx > 0) {
                <div class="my-1.5 mx-2 border-t border-[#453157]/40"></div>
              }
            }

            @for (item of section.items; track item.route) {
              <a
                [routerLink]="item.route"
                [class.active-nav-item]="isRouteActive(item.route)"
                [attr.aria-current]="isRouteActive(item.route) ? 'page' : null"
                (click)="onNavItemClick(item)"
                [title]="item.label"
                [attr.title]="item.label"
                [attr.aria-label]="item.label"
                [ngClass]="[
                  'group flex items-center rounded-xl font-medium text-[#B9AFC2] hover:bg-[#30213D] hover:text-[#F4EFF8] transition-all duration-150 min-h-[44px]',
                  !isMobileDrawer() && collapsed() ? 'justify-center p-2.5 text-xs' : 'gap-3 px-3 py-2.5 text-xs sm:text-sm'
                ]"
              >
                <!-- Nav Icon with Preserved Colors & Clean Hover Highlight -->
                <span
                  class="w-5 h-5 flex items-center justify-center flex-shrink-0 text-[#B9AFC2] group-hover:text-[#F2BE45] transition-colors"
                  [innerHTML]="item.safeIconSvg || getSafeSvg(item.iconSvg)"
                ></span>

                @if (isMobileDrawer() || !collapsed()) {
                  <div class="flex-1 flex items-center justify-between overflow-hidden">
                    <span class="truncate font-semibold">{{ item.label }}</span>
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
                'w-full group flex items-center rounded-xl font-medium bg-[#F2BE45]/15 hover:bg-[#F2BE45]/25 border border-[#F2BE45]/30 text-[#F2BE45] transition-all duration-150 min-h-[44px]',
                !isMobileDrawer() && collapsed() ? 'justify-center p-2.5 text-xs' : 'gap-3 px-3.5 py-2.5 text-xs sm:text-sm'
              ]"
            >
              <svg class="w-5 h-5 flex-shrink-0 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              @if (isMobileDrawer() || !collapsed()) {
                <div class="flex-1 flex items-center justify-between overflow-hidden text-right">
                  <span class="truncate font-semibold">تثبيت التطبيق</span>
                  <span class="text-[9px] px-1.5 py-0.5 rounded bg-[#F2BE45] text-[#1C1426] font-bold">PWA</span>
                </div>
              }
            </button>
          </div>
        }
      </nav>
    </aside>
  `,
  styles: [`
    .active-nav-item {
      background-color: #F2BE45 !important;
      color: #1C1426 !important;
      font-weight: 700 !important;
      box-shadow: none !important;
    }
    .active-nav-item span {
      color: #1C1426 !important;
    }
    .active-nav-item svg {
      stroke: #1C1426 !important;
    }
  `]
})
export class SidebarComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly router = inject(Router);
  readonly pwa = inject(PwaService);
  readonly authService = inject(AuthService);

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
          route: '/returns',
          section: 'Sales',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"/></svg>'
        }
      ]
    },
    {
      title: 'المنتجات والمخزون',
      items: [
        {
          label: 'دليل المنتجات',
          route: '/products',
          section: 'Products',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>'
        },
        {
          label: 'التصنيفات',
          route: '/categories',
          section: 'Categories',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>'
        },
        {
          label: 'مراقبة المخزون',
          route: '/inventory',
          section: 'Inventory',
          iconSvg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2m0 10V7m6 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2"/></svg>'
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
  }

  getSafeSvg(svg: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  getRouterLinkActiveOptions(route: string): { exact: boolean } {
    // If another nav item has a path that starts with this route + '/', this route must use exact matching
    // to prevent both parent hub (e.g. /settings) and child hub (e.g. /settings/users) from activating simultaneously.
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
        return 'bg-[#78350F] text-[#FCD34D] border border-[#F59E0B]';
      case 'danger':
        return 'bg-[#7F1D1D] text-[#FCA5A5] border border-[#EF4444]';
      case 'info':
      default:
        return 'bg-[#30213D] text-[#F2BE45] border border-[#D99B32]';
    }
  }
}
