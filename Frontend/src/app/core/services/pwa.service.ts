import { Injectable, inject, signal, NgZone, OnDestroy } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs/operators';
import { ToastService } from './toast.service';

/**
 * PWA & Service Worker Manager Service
 * Manages Progressive Web App lifecycle:
 * - Cross-platform installation detection (Windows, macOS, Android, iOS/iPadOS).
 * - Native beforeinstallprompt deferral and user prompt triggering.
 * - iOS Add to Home Screen detection and modal guidance.
 * - Real-time online/offline network boundary detection with financial safety enforcement.
 * - Safe Angular Service Worker update checking and instant activation.
 * Security Note: Strictly ensures zero caching of financial transactions, POS cart data,
 * payments, or customer balances while offline.
 */
@Injectable({
  providedIn: 'root'
})
export class PwaService implements OnDestroy {
  private readonly ngZone = inject(NgZone);
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly toast = inject(ToastService);

  // Network Connectivity State
  readonly isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Installation States
  readonly canInstall = signal<boolean>(false);
  readonly isInstalled = signal<boolean>(false);
  readonly isStandalone = signal<boolean>(false);
  readonly iosModalOpen = signal<boolean>(false);

  // Service Worker Update State
  readonly updateAvailable = signal<boolean>(false);

  private deferredPrompt: any = null;
  private unlistenFns: Array<() => void> = [];

  constructor() {
    this.checkStandaloneState();
    this.initNetworkListeners();
    this.initInstallPromptListeners();
    this.initServiceWorkerUpdates();
  }

  ngOnDestroy(): void {
    this.unlistenFns.forEach(fn => fn());
    this.unlistenFns = [];
  }

  /**
   * Check if running in standalone display mode (installed desktop or mobile PWA)
   */
  private checkStandaloneState(): void {
    if (typeof window === 'undefined') {
      return;
    }

    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    const isWindowStandalone = (window.navigator as any).standalone === true || standaloneMedia.matches;
    this.isStandalone.set(isWindowStandalone);

    const onMediaChange = (e: MediaQueryListEvent) => {
      this.isStandalone.set(e.matches);
    };

    if (standaloneMedia.addEventListener) {
      standaloneMedia.addEventListener('change', onMediaChange);
      this.unlistenFns.push(() => standaloneMedia.removeEventListener('change', onMediaChange));
    }
  }

  /**
   * Listen to global online/offline events outside Angular zone
   */
  private initNetworkListeners(): void {
    if (typeof window === 'undefined') {
      return;
    }

    this.ngZone.runOutsideAngular(() => {
      const onOnline = () => {
        this.ngZone.run(() => {
          this.isOnline.set(true);
          this.toast.showSuccess('تمت استعادة الاتصال بالإنترنت بنجاح. النظام جاهز للعمليات البيعية.');
        });
      };

      const onOffline = () => {
        this.ngZone.run(() => {
          this.isOnline.set(false);
          this.toast.showWarning('انقطع الاتصال بالإنترنت (وضع غير متصل). تم إيقاف عمليات البيع للحفاظ على دقة الأرصدة والمخزون.');
        });
      };

      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);

      this.unlistenFns.push(() => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      });
    });
  }

  /**
   * Listen to browser PWA install prompt triggers
   */
  private initInstallPromptListeners(): void {
    if (typeof window === 'undefined') {
      return;
    }

    this.ngZone.runOutsideAngular(() => {
      const onBeforeInstallPrompt = (e: Event) => {
        e.preventDefault();
        this.deferredPrompt = e;
        this.ngZone.run(() => {
          this.canInstall.set(true);
        });
      };

      const onAppInstalled = () => {
        this.ngZone.run(() => {
          this.isInstalled.set(true);
          this.canInstall.set(false);
          this.deferredPrompt = null;
          this.toast.showSuccess('تم تثبيت تطبيق يونس للعطور ومستحضرات التجميل بنجاح!');
        });
      };

      window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.addEventListener('appinstalled', onAppInstalled);

      this.unlistenFns.push(() => {
        window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
        window.removeEventListener('appinstalled', onAppInstalled);
      });
    });
  }

  /**
   * Monitor Angular Service Worker version updates
   */
  private initServiceWorkerUpdates(): void {
    if (!this.swUpdate || !this.swUpdate.isEnabled) {
      return;
    }

    this.swUpdate.versionUpdates
      .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
      .subscribe(() => {
        this.updateAvailable.set(true);
      });
  }

  /**
   * Check if running on iOS/iPadOS Safari
   */
  isIos(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return false;
    }
    const ua = navigator.userAgent || '';
    const isAppleDevice = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMSStream = !!(window as any).MSStream;
    return isAppleDevice && !isMSStream;
  }

  /**
   * Trigger application installation prompt or open iOS instructions modal
   */
  async promptInstall(): Promise<boolean> {
    if (this.isIos() && !this.isStandalone()) {
      this.openIosInstallInstructions();
      return true;
    }

    if (!this.deferredPrompt) {
      return false;
    }

    try {
      await this.deferredPrompt.prompt();
      const choice = await this.deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        this.canInstall.set(false);
        this.deferredPrompt = null;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Activate downloaded service worker version and refresh page
   */
  async activateUpdate(): Promise<void> {
    if (!this.swUpdate || !this.swUpdate.isEnabled) {
      window.location.reload();
      return;
    }

    try {
      await this.swUpdate.activateUpdate();
      window.location.reload();
    } catch {
      window.location.reload();
    }
  }

  async reloadToUpdate(): Promise<void> {
    return this.activateUpdate();
  }

  openIosInstallInstructions(): void {
    this.iosModalOpen.set(true);
  }

  closeIosInstallInstructions(): void {
    this.iosModalOpen.set(false);
  }
}
