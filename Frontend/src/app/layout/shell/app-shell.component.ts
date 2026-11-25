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
import { PullToRefreshService } from '../../core/services/pull-to-refresh.service';
import { PwaService } from '../../core/services/pwa.service';
import { AuthService } from '../../core/services/auth.service';
import { IndustryContextService } from '../../core/services/industry-context.service';
import { TerminalLockModalComponent } from '../../features/pos/terminal-lock-modal.component';

/**
 * Application Shell Component
 * Master authenticated layout shell adhering strictly to Global-Frontend-UI-UX-Design-System.md:
 * - Layer 1: Viewport Outer Sage Frame (Deep Warm Sage #AAB8AF / Onyx Slate #0F1113).
 * - Layer 2: Floating Main Application Container (Warm Off-White #F3F5F3 / Dark Charcoal #1C1F23, Radius 28px).
 * - Layer 3: Floating Collapsible Sidebar (Deep Charcoal #17191C, Radius 24px, 64px collapsed default).
 * - Layer 4: Operational Content Viewport with header, responsive tables, drawers, and modal overlays.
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
    TerminalLockModalComponent
  ],
  template: `
    <!-- Full-Screen Application Shell Container (Edge-to-Edge Viewport, No Outer Frame) -->
    <div class="h-screen h-[100dvh] w-full bg-[#F3F5F3] dark:bg-[#1C1F23] text-[#111315] dark:text-[#F3F5F3] flex overflow-hidden relative select-none" dir="rtl">

      <!-- Persistent Desktop & Tablet Floating Sidebar (Rounded in both expanded and collapsed states) -->
      <div class="hidden min-[680px]:flex flex-shrink-0 my-2 mr-2 ml-1.5 md:my-2.5 md:mr-2.5 md:ml-2 lg:my-3 lg:mr-3 lg:ml-2 bg-transparent rounded-[24px]">
        <app-sidebar [collapsed]="sidebarCollapsed()" (toggleCollapse)="toggleSidebar()" />
      </div>

      <!-- Mobile / Small Tablet Slide-out Drawer Sidebar (Overlay above content) -->
      @if (mobileMenuOpen()) {
        <div
          class="fixed inset-0 z-50 min-[680px]:hidden bg-[#17191C]/80"
          (click)="closeMobileMenu()"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة التنقل الجانبية"
        >
          <div
            class="fixed inset-y-0 right-0 w-64 max-w-[85vw] bg-[#17191C] dark:bg-[#111315] border-l border-[#2D3339] z-50 shadow-2xl flex flex-col justify-between"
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

      <!-- Main Operational Area (Header + Main Viewport Canvas - Seamless Continuous Surface) -->
      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#F3F5F3] dark:bg-[#1C1F23]">
        <!-- Persistent Topbar Header with Centered Cairo Clock & Mobile Hamburger -->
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
            <span class="text-[10px] sm:text-xs bg-white/20 px-2 py-0.5 rounded-full font-mono">غير متصل</span>
          </div>
        }

        <!-- PWA Service Worker Update Banner -->
        @if (pwa.updateAvailable()) {
          <div class="bg-[#E9FF78] text-[#111315] px-4 py-2 text-xs sm:text-sm font-bold flex items-center justify-between shadow-sm z-40 animate-fade-in">
            <div class="flex items-center gap-2">
              <svg class="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>تحديث جديد متوفر لنظام MONO POS! يرجى إعادة التحميل لتطبيق أحدث الميزات.</span>
            </div>
            <button
              type="button"
              (click)="pwa.activateUpdate()"
              class="px-4 py-1 bg-[#17191C] text-[#E9FF78] hover:bg-[#2A2E33] rounded-full text-xs font-bold transition-all shadow-sm"
            >
              تحديث الآن
            </button>
          </div>
        }

        <!-- Main Viewport Canvas (Fluid touch scrolling and responsive padding) -->
        <main #mainViewport class="flex-1 overflow-y-auto px-2.5 pt-2.5 pb-24 sm:p-3.5 md:p-4.5 lg:p-6 bg-transparent focus:outline-none touch-scroll safe-bottom relative">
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

      <!-- Floating Terminal Lock & PIN Unlock Modal (Phase 04) -->
      <app-terminal-lock-modal />
    </div>
  `
})
export class AppShellComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  readonly pwa = inject(PwaService);
  private readonly ptr = inject(PullToRefreshService);
  readonly authService = inject(AuthService);
  private readonly industryContext = inject(IndustryContextService, { optional: true });
  private readonly ngZone = inject(NgZone);

  // Default to collapsed 64px on desktop as mandated by Global UI/UX Layout Standard
  readonly sidebarCollapsed = signal<boolean>(true);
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
    this.industryContext?.ensureLoaded();
  }

  ngAfterViewInit(): void {
    const el = this.mainViewportRef()?.nativeElement;
    if (el) {
      this.ptrTeardown = this.ptr.attach(el);
    }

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

  @HostListener('window:beforeunload')
  onBeforeUnload(): void {
    this.authService.lockTerminalOnShutdown();
  }

  @HostListener('window:pagehide')
  onPageHide(): void {
    this.authService.lockTerminalOnShutdown();
  }

  onResumeDraft(draftId: number): void {
    this.closeDraftsDrawer();
    this.router.navigate(['/pos', draftId]);
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboardShortcuts(event: KeyboardEvent): void {
    if (event.key === 'F7' && this.authService.hasSection('Sales')) {
      event.preventDefault();
      this.draftsDrawerOpen.update(open => !open);
      return;
    }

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

  handleGlobalWheel(event: WheelEvent): void {
    if (this.isModalOrDrawerOpen()) return;

    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('main')) {
      return;
    }

    const sidebarEl = target.closest('app-sidebar');
    if (sidebarEl) {
      const navEl = target.closest('nav');
      if (navEl) {
        const canScrollDown = event.deltaY > 0 && navEl.scrollTop + navEl.clientHeight < navEl.scrollHeight - 1;
        const canScrollUp = event.deltaY < 0 && navEl.scrollTop > 1;
        if (canScrollDown || canScrollUp) {
          return;
        }
      }
    }

    const mainEl = this.mainViewportRef()?.nativeElement;
    if (mainEl) {
      mainEl.scrollBy({ top: event.deltaY, left: event.deltaX, behavior: 'auto' });
    }
  }

  private headerTouchStartY = 0;

  handleHeaderTouchStart(event: TouchEvent): void {
    if (this.isModalOrDrawerOpen()) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('app-header') && event.touches.length === 1) {
      this.headerTouchStartY = event.touches[0].clientY;
    }
  }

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
