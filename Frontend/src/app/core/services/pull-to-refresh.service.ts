import { Injectable, signal } from '@angular/core';

/**
 * Pull-To-Refresh Service
 * Provides smooth, touch-driven mobile and PWA pull-to-refresh for FINZONE POS.
 * Works seamlessly inside inner scroll containers (AppShell <main>) and root containers.
 * Preserves the current active route, URL parameters, authentication state, and POS working cart.
 * Prevents conflicts with horizontal swipes, deep scrolling, and active modal dialogs.
 */
@Injectable({
  providedIn: 'root'
})
export class PullToRefreshService {
  readonly pullDistance = signal<number>(0);
  readonly pullProgress = signal<number>(0);
  readonly isPulling = signal<boolean>(false);
  readonly isThresholdReached = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);

  private readonly thresholdPx = 55;
  private readonly maxPullPx = 80;

  private startY = 0;
  private startX = 0;
  private isTracking = false;
  private currentElement: HTMLElement | null = null;

  /**
   * Attaches pull-to-refresh gesture tracking to a scrollable element.
   * Returns a teardown function that detaches all event listeners.
   */
  attach(element: HTMLElement): () => void {
    this.currentElement = element;

    const onTouchStart = (e: TouchEvent) => this.handleTouchStart(e, element);
    const onTouchMove = (e: TouchEvent) => this.handleTouchMove(e, element);
    const onTouchEnd = (e: TouchEvent) => this.handleTouchEnd(e);
    const onTouchCancel = (e: TouchEvent) => this.handleTouchEnd(e);

    element.addEventListener('touchstart', onTouchStart, { passive: true });
    element.addEventListener('touchmove', onTouchMove, { passive: false });
    element.addEventListener('touchend', onTouchEnd, { passive: true });
    element.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      element.removeEventListener('touchstart', onTouchStart);
      element.removeEventListener('touchmove', onTouchMove);
      element.removeEventListener('touchend', onTouchEnd);
      element.removeEventListener('touchcancel', onTouchCancel);
      if (this.currentElement === element) {
        this.currentElement = null;
        this.reset();
      }
    };
  }

  /**
   * Manually triggers a page reload with the refreshing state and haptic feedback.
   */
  triggerReload(): void {
    if (this.isRefreshing()) return;
    this.isRefreshing.set(true);
    this.pullDistance.set(55);

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(25);
      } catch {
        // Fallback if vibration permission is denied
      }
    }

    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    }, 150);
  }

  private handleTouchStart(e: TouchEvent, element: HTMLElement): void {
    if (this.isRefreshing()) return;
    if (e.touches.length !== 1) return;

    // Do not track if element is already scrolled down
    if (element.scrollTop > 1) {
      this.isTracking = false;
      return;
    }

    // Do not track if any modal dialog or drawer is open
    if (this.isModalOrDrawerOpen()) {
      this.isTracking = false;
      return;
    }

    this.startY = e.touches[0].clientY;
    this.startX = e.touches[0].clientX;
    this.isTracking = true;
  }

  private handleTouchMove(e: TouchEvent, element: HTMLElement): void {
    if (!this.isTracking || this.isRefreshing()) return;
    if (e.touches.length !== 1) return;

    // If container scrolled down during gesture, abort tracking immediately
    if (element.scrollTop > 1) {
      this.reset();
      this.isTracking = false;
      return;
    }

    const currentY = e.touches[0].clientY;
    const currentX = e.touches[0].clientX;
    const deltaY = currentY - this.startY;
    const deltaX = currentX - this.startX;

    // If horizontal movement exceeds vertical movement, ignore (swipe gesture)
    if (Math.abs(deltaX) > Math.abs(deltaY) && !this.isPulling()) {
      this.isTracking = false;
      return;
    }

    // If moving upwards, let normal scrolling handle it
    if (deltaY <= 0) {
      if (this.isPulling()) {
        this.reset();
      }
      return;
    }

    // Downward pull strictly at top of container: apply damped calculation
    if (deltaY > 15 && element.scrollTop <= 0) {
      // Prevent native rubber-banding or duplicate handling only when actively pulling
      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(this.maxPullPx, Math.pow(deltaY, 0.82) * 1.35);
      const reached = damped >= this.thresholdPx;

      this.isPulling.set(true);
      this.pullDistance.set(damped);
      this.pullProgress.set(Math.min(1, damped / this.thresholdPx));
      this.isThresholdReached.set(reached);
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (!this.isTracking || this.isRefreshing()) {
      this.isTracking = false;
      return;
    }

    this.isTracking = false;

    if (this.isThresholdReached()) {
      this.triggerReload();
    } else {
      this.reset();
    }
  }

  private reset(): void {
    this.pullDistance.set(0);
    this.pullProgress.set(0);
    this.isPulling.set(false);
    this.isThresholdReached.set(false);
  }

  private isModalOrDrawerOpen(): boolean {
    if (typeof document === 'undefined') return false;
    const activeModal = document.querySelector(
      '[role="dialog"]:not([aria-hidden="true"]), .modal-backdrop, .modal-content-panel, .drawer-backdrop'
    );
    return !!activeModal;
  }
}
