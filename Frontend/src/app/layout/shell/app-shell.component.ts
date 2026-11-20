import { Component, signal, HostListener, inject, effect, OnInit, AfterViewInit, OnDestroy, ElementRef, viewChild, NgZone, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterOutlet, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { HeaderComponent } from '../topbar/header.component';
import { ActiveDraftsDrawerComponent } from '../../features/pos/active-drafts-drawer.component';
import { IosInstallModalComponent } from '../../shared/components/pwa/ios-install-modal.component';
import { PullToRefreshIndicatorComponent } from '../../shared/components/pull-to-refresh/pull-to-refresh-indicator.component';
import { PrinterSetupModalComponent } from '../../features/settings/printer-setup-modal.component';
import { PullToRefreshService } from '../../core/services/pull-to-refresh.service';
import { PwaService } from '../../core/services/pwa.service';
import { AuthService } from '../../core/services/auth.service';
import { PrintingConfigurationService } from '../../core/services/printing-configuration.service';

/**
 * Application Shell Component
 * Master authenticated layout shell housing the Sidebar, Header,
 * isolated scrollable Main Viewport (Deep Plum #100B18), and Toast container.
 * Seamlessly adapts layout width when the desktop sidebar collapses/expands.
 * Provides mobile slide-out drawer overlay navigation that auto-closes on route changes,
 * backdrop tap, or Escape key, without causing unwanted layout shifts or empty spaces.
 * Reference: Implementation-Plans/Frontend/05-SHARED-LAYOUT-AND-NAVIGATION/APPLICATION-SHELL-PLAN.md
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    ActiveDraftsDrawerComponent,
    IosInstallModalComponent,
    PullToRefreshIndicatorComponent,
    PrinterSetupModalComponent
  ],
  template: `
    <div class="h-full min-h-screen h-[100dvh] w-full bg-[#100B18] text-[#F4EFF8] flex overflow-hidden select-none" dir="rtl">
      <!-- First-Time Printer Setup & Hardware Reconfiguration Modal -->
      <app-printer-setup-modal
        [isOpen]="printingConfigService.isSetupModalOpen()"
        (closed)="printingConfigService.closeSetupModal()"
      />

      <!-- Persistent Desktop Sidebar -->
      <div class="hidden lg:flex flex-shrink-0">
        <app-sidebar [collapsed]="sidebarCollapsed()" (toggleCollapse)="toggleSidebar()" />
      </div>

      <!-- Mobile / Tablet Slide-out Drawer Sidebar (Overlay above content, no layout shift or reserved width) -->
      @if (mobileMenuOpen()) {
        <div
          class="fixed inset-0 z-50 lg:hidden bg-[#100B18]/80"
          (click)="closeMobileMenu()"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة التنقل الجانبية"
        >
          <div
            class="fixed inset-y-0 right-0 w-64 max-w-[85vw] bg-[#1C1426] border-l border-[#453157] z-50 shadow-md flex flex-col justify-between"
            (click)="$event.stopPropagation()"
          >
            <app-sidebar
              [collapsed]="false"
              [isMobileDrawer]="true"
              (toggleCollapse)="closeMobileMenu()"
              (navItemClick)="closeMobileMenu()"
            />
          </div>
        </div>
      }

      <!-- Main Operational Area (Header + Main Viewport Canvas - Adjusts automatically to sidebar width) -->
      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <!-- Persistent Topbar Header with Centered Date/Time & Mobile Hamburger -->
        <app-header
          (menuToggle)="toggleMobileMenu()"
          (draftsClick)="openDraftsDrawer()"
        />

        <!-- Global Offline Warning Banner -->
        @if (!pwa.isOnline()) {
          <div class="bg-[#EF4444] text-white px-4 py-2 text-xs sm:text-sm font-bold flex items-center justify-between shadow-md z-40 transition-all" role="alert">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 4.243a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.121-5.658m12.728 0a9 9 0 00-2.121-5.658M3 3l18 18" />
              </svg>
              <span>وضع عدم الاتصال بالإنترنت (Offline): يتم عرض واجهة النظام، بينما تتطلب العمليات المالية والمبيعات اتصالاً نشطاً.</span>
            </div>
            <span class="text-[10px] sm:text-xs bg-white/20 px-2 py-0.5 rounded font-mono">غير متصل</span>
          </div>
        }

        <!-- PWA Service Worker Update Banner -->
        @if (pwa.updateAvailable()) {
          <div class="bg-[#F2BE45] text-[#1C1426] px-4 py-2 text-xs sm:text-sm font-bold flex items-center justify-between shadow-sm z-40 animate-fade-in">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>تحديث جديد متوفر لنظام يونس POS! يرجى إعادة التحميل لتطبيق أحدث الميزات.</span>
            </div>
            <button
              type="button"
              (click)="pwa.activateUpdate()"
              class="px-3 py-1 bg-[#1C1426] text-[#F2BE45] hover:bg-[#30213D] rounded-lg text-xs font-bold transition-all shadow-sm"
            >
              تحديث الآن
            </button>
          </div>
        }

        <!-- Main Viewport Canvas (Deep Plum #100B18 with fluid touch scrolling and luxury desktop scrollbars) -->
        <main #mainViewport class="flex-1 overflow-y-auto px-2.5 pt-2.5 pb-24 sm:p-4 md:p-6 lg:p-8 bg-[#100B18] focus:outline-none touch-scroll safe-bottom relative">
          <!-- Mobile & PWA Pull-to-Refresh Indicator -->
          <app-pull-to-refresh-indicator />

          <router-outlet />
        </main>
      </div>

      <!-- Active Drafts Drawer Shell (F7) — Only rendered for operators with Sales permission -->
      @if (authService.hasSection('Sales')) {
        <app-active-drafts-drawer
          [isOpen]="draftsDrawerOpen()"
          (closed)="closeDraftsDrawer()"
          (selectDraft)="onResumeDraft($event)"
        />
      }
      

      <!-- iOS Add to Home Screen Instructions Modal -->
      <app-ios-install-modal
        [isOpen]="pwa.iosModalOpen()"
        (closed)="pwa.closeIosInstallInstructions()"
      />
    </div>
  `
})
export class AppShellComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  readonly pwa = inject(PwaService);
  private readonly ptr = inject(PullToRefreshService);
  readonly authService = inject(AuthService);
  readonly printingConfigService = inject(PrintingConfigurationService);
  private readonly ngZone = inject(NgZone);

  readonly sidebarCollapsed = signal<boolean>(false);
  readonly mobileMenuOpen = signal<boolean>(false);
  readonly draftsDrawerOpen = signal<boolean>(false);
  readonly mainViewportRef = viewChild<ElementRef<HTMLElement>>('mainViewport');
  private ptrTeardown?: () => void;
  private scrollTeardownFns: Array<() => void> = [];

  constructor() {
    // Automatically close mobile navigation drawer when route changes
    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => {
        if (this.mobileMenuOpen()) {
          this.closeMobileMenu();
        }
      });
  }

  ngOnInit(): void {
    // Run workstation printer setup workflow at shell startup (idempotent)
    this.printingConfigService.initializeSetupWorkflow();
  }

  ngAfterViewInit(): void {
    const el = this.mainViewportRef()?.nativeElement;
    if (el) {
      this.ptrTeardown = this.ptr.attach(el);
    }

    // Attach high-frequency wheel and touch delegation OUTSIDE Angular Zone
    // to prevent full application change detection cycles on every scroll tick/touch drag.
    if (typeof window !== 'undefined') {
      this.ngZone.runOutsideAngular(() => {
        const onWheel = (e: WheelEvent) => this.handleGlobalWheel(e);
        window.addEventListener('wheel', onWheel, { passive: true });
        this.scrollTeardownFns.push(() => window.removeEventListener('wheel', onWheel));

        const onTouchStart = (e: TouchEvent) => this.handleHeaderTouchStart(e);
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        this.scrollTeardownFns.push(() => window.removeEventListener('touchstart', onTouchStart));

        const onTouchMove = (e: TouchEvent) => this.handleHeaderTouchMove(e);
        window.addEventListener('touchmove', onTouchMove, { passive: true });
        this.scrollTeardownFns.push(() => window.removeEventListener('touchmove', onTouchMove));
      });
    }
  }

  ngOnDestroy(): void {
    if (this.ptrTeardown) {
      this.ptrTeardown();
    }
    this.scrollTeardownFns.forEach(fn => fn());
    this.scrollTeardownFns = [];
  }

  toggleSidebar(): void {
    this.sidebarCollapsed.update(prev => !prev);
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(prev => !prev);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  openDraftsDrawer(): void {
    if (this.authService.hasSection('Sales')) {
      this.draftsDrawerOpen.set(true);
    }
  }

  closeDraftsDrawer(): void {
    this.draftsDrawerOpen.set(false);
  }

  onResumeDraft(draftId: number): void {
    this.closeDraftsDrawer();
    this.router.navigate(['/pos', draftId]);
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboardShortcuts(event: KeyboardEvent): void {
    // F7 shortcut toggles active drafts drawer (only for authorized Sales operators)
    if (event.key === 'F7' && this.authService.hasSection('Sales')) {
      event.preventDefault();
      this.draftsDrawerOpen.update(open => !open);
      return;
    }

    // Escape closes mobile drawer or drafts drawer
    if (event.key === 'Escape') {
      if (this.mobileMenuOpen()) {
        this.closeMobileMenu();
        return;
      }
      if (this.draftsDrawerOpen()) {
        this.closeDraftsDrawer();
        return;
      }
    }
  }

  /**
   * Global wheel listener ensuring fixed headers, sidebars, and banners
   * never block normal vertical scrolling of the main operational viewport.
   * Registered outside Angular zone for high performance.
   */
  handleGlobalWheel(event: WheelEvent): void {
    if (this.isModalOrDrawerOpen()) return;

    const target = event.target as HTMLElement | null;
    if (!target) return;

    // If wheel event occurs inside the main scroll viewport, allow native scroll
    if (target.closest('main')) {
      return;
    }

    // If wheel event occurs over the sidebar
    const sidebarEl = target.closest('app-sidebar');
    if (sidebarEl) {
      const navEl = target.closest('nav');
      if (navEl) {
        const canScrollDown = event.deltaY > 0 && navEl.scrollTop + navEl.clientHeight < navEl.scrollHeight - 1;
        const canScrollUp = event.deltaY < 0 && navEl.scrollTop > 1;
        if (canScrollDown || canScrollUp) {
          // Allow internal sidebar navigation to scroll
          return;
        }
      }
    }

    // Fixed header, top banners, or non-scrollable sidebar regions: delegate scroll to main viewport
    const mainEl = this.mainViewportRef()?.nativeElement;
    if (mainEl) {
      mainEl.scrollBy({ top: event.deltaY, left: event.deltaX, behavior: 'auto' });
    }
  }

  private headerTouchStartY = 0;

  /**
   * Touch start on fixed header to enable natural touch-drag scrolling of page on mobile.
   * Registered outside Angular zone for high performance.
   */
  handleHeaderTouchStart(event: TouchEvent): void {
    if (this.isModalOrDrawerOpen()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('app-header') && event.touches.length === 1) {
      this.headerTouchStartY = event.touches[0].clientY;
    }
  }

  /**
   * Touch move on fixed header: smoothly scrolls main viewport so fixed header never blocks touch scrolling.
   * Registered outside Angular zone for high performance.
   */
  handleHeaderTouchMove(event: TouchEvent): void {
    if (this.isModalOrDrawerOpen()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('app-header') && event.touches.length === 1) {
      const currentY = event.touches[0].clientY;
      const deltaY = this.headerTouchStartY - currentY;
      this.headerTouchStartY = currentY;
      const mainEl = this.mainViewportRef()?.nativeElement;
      if (mainEl) {
        mainEl.scrollBy({ top: deltaY, behavior: 'auto' });
      }
    }
  }

  private isModalOrDrawerOpen(): boolean {
    if (typeof document === 'undefined') return false;
    const activeModal = document.querySelector(
      '[role="dialog"]:not([aria-hidden="true"]), .modal-backdrop, .modal-content-panel, .drawer-backdrop'
    );
    return !!activeModal;
  }
}
