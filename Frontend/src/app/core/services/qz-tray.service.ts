import { Injectable, signal, computed, OnDestroy, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import * as qz from 'qz-tray';
import { environment } from '../../../environments/environment';
import {
  QzConnectionStatus,
  QzConnectionState
} from '../models/printing.models';

/**
 * Centralized QZ Tray WebSocket Connection & Security Manager
 * Younes Perfumes & Cosmetics POS System
 *
 * Responsibilities:
 * - Singleton Angular service managing a single shared connection state machine:
 *   'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'.
 * - Eliminates duplicate concurrent connection attempts across all components via shared promise.
 * - Reuses healthy active WebSocket connections without unnecessary disconnect/reconnect cycles.
 * - Caches public X.509 PEM certificate in-memory to prevent handshake timeouts and anonymous fallbacks.
 * - Configures QZ Tray cryptographic certificate and SHA-512 signing promises via .NET backend.
 * - Handles WebSocket close events and reconnects safely.
 * - Keeps certificate and digital signature configuration strictly enforced (rejectOnFailure = true).
 */
@Injectable({
  providedIn: 'root'
})
export class QzTrayService implements OnDestroy {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly printingApiUrl = `${environment.apiBaseUrl}/printing`;

  private connectPromise: Promise<boolean> | null = null;
  private cachedCertificate: string | null = null;
  private isDestroyed = false;
  private lastSecurityStage: 'websocket' | 'certificate' | 'signing' = 'websocket';
  private securityErrorDetail: string | null = null;

  readonly status = signal<QzConnectionStatus>('disconnected');
  readonly connectionState = signal<QzConnectionState>({
    status: 'disconnected',
    messageAr: 'خدمة الطباعة غير متصلة'
  });

  readonly isConnected = computed(() => this.status() === 'connected');
  readonly isConnecting = computed(() => this.status() === 'connecting' || this.status() === 'reconnecting');
  readonly isReconnecting = computed(() => this.status() === 'reconnecting');
  readonly hasError = computed(() => this.status() === 'error');
  readonly statusMessage = computed(() => this.connectionState().messageAr);

  constructor() {
    this.setupQzSecurity();
    this.setupQzEventCallbacks();
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    if (this.isActive()) {
      try {
        qz.websocket.disconnect().catch(() => {});
      } catch {
        // Safe shutdown
      }
    }
  }

  /**
   * Determine whether QZ Tray WebSocket connection is currently active.
   */
  isActive(): boolean {
    try {
      return typeof qz !== 'undefined' && !!qz.websocket && qz.websocket.isActive();
    } catch {
      return false;
    }
  }

  /**
   * Safe execution wrapper with a strict timeout limit.
   */
  private async executeWithTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    timeoutErrorMsg: string
  ): Promise<T> {
    let timer: any;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(timeoutErrorMsg));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Fetch public X.509 PEM certificate from .NET backend.
   * Caches certificate in memory to avoid repetitive HTTP calls during subsequent connections.
   */
  async fetchCertificate(forceRefresh = false): Promise<string> {
    if (!forceRefresh && this.cachedCertificate && this.cachedCertificate.trim().length > 0) {
      return this.cachedCertificate;
    }

    if (!this.http) return '';
    try {
      const cert = await firstValueFrom(
        this.http.get(`${this.printingApiUrl}/certificate`, {
          responseType: 'text',
          headers: { 'ngsw-bypass': 'true' }
        }).pipe(timeout(15000))
      );

      if (cert && cert.trim().length > 0) {
        this.cachedCertificate = cert.trim();
      }
      return this.cachedCertificate || '';
    } catch (err) {
      console.error('Failed to retrieve signing certificate within timeout:', err);
      throw err;
    }
  }

  /**
   * Invalidate cached certificate (e.g. if certificate was rotated on server).
   */
  invalidateCertificateCache(): void {
    this.cachedCertificate = null;
  }

  /**
   * Request backend to sign a message using its RSA private key (SHA-512).
   */
  async signPayload(toSign: string): Promise<string> {
    if (!this.http) return '';
    try {
      const res = await firstValueFrom(
        this.http.post<{ signature: string }>(
          `${this.printingApiUrl}/sign`,
          { toSign },
          { headers: { 'ngsw-bypass': 'true' } }
        ).pipe(timeout(15000))
      );
      return res.signature;
    } catch (err) {
      console.error('Failed to sign payload within timeout:', err);
      throw err;
    }
  }

  /**
   * Configure cryptographic signing and certificate validation promises with QZ Tray.
   * Strictly configured with rejectOnFailure: true to prevent anonymous fallbacks.
   */
  setupQzSecurity(): void {
    if (!this.http) {
      return;
    }
    try {
      if (typeof qz !== 'undefined' && qz.security) {
        qz.security.setSignatureAlgorithm('SHA512');

        // Set certificate retrieval promise with strict security (never fall back to unsigned)
        qz.security.setCertificatePromise(
          (resolve, reject) => {
            this.lastSecurityStage = 'certificate';
            this.fetchCertificate()
              .then(cert => {
                if (!cert || cert.trim().length === 0) {
                  this.securityErrorDetail = 'CERT_EMPTY';
                  reject(new Error('الشهادة الرقمية فارغة أو غير متوفرة من الخادم'));
                } else {
                  this.securityErrorDetail = null;
                  resolve(cert.trim());
                }
              })
              .catch(err => {
                console.error('Failed to retrieve signing certificate from backend:', err);
                this.securityErrorDetail = 'CERT_FETCH_FAILED';
                reject(err);
              });
          },
          { rejectOnFailure: true }
        );

        // Set signature calculation factory
        qz.security.setSignaturePromise((toSign: string) => {
          return (resolve: (signature: string) => void, reject: (err: any) => void) => {
            this.lastSecurityStage = 'signing';
            this.signPayload(toSign)
              .then(signature => {
                if (!signature || signature.trim().length === 0) {
                  this.securityErrorDetail = 'SIGN_EMPTY';
                  reject(new Error('التوقيع الرقمي فارغ أو غير صالح'));
                } else {
                  this.securityErrorDetail = null;
                  resolve(signature.trim());
                }
              })
              .catch(err => {
                console.error('Cryptographic signing request failed:', err);
                this.securityErrorDetail = 'SIGN_FETCH_FAILED';
                reject(err);
              });
          };
        });
      }
    } catch (e) {
      console.warn('Failed to configure QZ Tray cryptographic security:', e);
    }
  }

  /**
   * Connect to local QZ Tray WebSocket server.
   * Reuses ongoing connection promise or active connection to prevent duplicate requests.
   */
  async connect(): Promise<boolean> {
    // 1. If already active and healthy, reuse existing connection immediately
    if (this.isActive()) {
      if (this.status() !== 'connected') {
        this.status.set('connected');
        this.connectionState.set({
          status: 'connected',
          detailStage: 'ready',
          messageAr: 'خدمة الطباعة متصلة (QZ Tray)',
          version: qz.version,
          connectedAt: this.connectionState().connectedAt || new Date()
        });
      }
      return true;
    }

    // 2. If a connection attempt is already in-flight, return the shared promise
    if (this.connectPromise) {
      return this.connectPromise;
    }

    // 3. Initiate single managed connection
    if (this.status() !== 'reconnecting') {
      this.status.set('connecting');
      this.connectionState.set({
        status: 'connecting',
        messageAr: 'جاري الاتصال بخدمة الطباعة...'
      });
    }

    this.connectPromise = this.executeConnect();
    try {
      return await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  /**
   * Disconnect the active QZ Tray WebSocket session cleanly.
   */
  async disconnect(): Promise<void> {
    try {
      if (this.isActive()) {
        await qz.websocket.disconnect();
      }
    } catch (err) {
      console.warn('QZ Tray disconnect error:', err);
    } finally {
      this.status.set('disconnected');
      this.connectionState.set({
        status: 'disconnected',
        messageAr: 'خدمة الطباعة غير متصلة'
      });
    }
  }

  /**
   * Safely reconnect to QZ Tray.
   * Manages transition state to 'reconnecting' and avoids duplicate teardown cycles.
   */
  async reconnect(): Promise<boolean> {
    if (this.status() === 'reconnecting' && this.connectPromise) {
      return this.connectPromise;
    }

    this.status.set('reconnecting');
    this.connectionState.set({
      status: 'reconnecting',
      messageAr: 'جاري إعادة الاتصال بخدمة الطباعة...'
    });

    try {
      if (this.isActive()) {
        await qz.websocket.disconnect();
      }
    } catch (err) {
      console.warn('QZ Tray disconnect during reconnect warning:', err);
    }

    return this.connect();
  }

  /**
   * Direct access to the official QZ Tray client object for subsequent phases (discovery, print).
   */
  getQz(): typeof qz {
    return qz;
  }

  private setupQzEventCallbacks(): void {
    try {
      if (typeof qz !== 'undefined' && qz.websocket) {
        qz.websocket.setClosedCallbacks((evt?: any) => {
          if (this.isDestroyed) return;
          // If in reconnecting transition, do not clobber reconnect state
          if (this.status() === 'reconnecting') return;

          this.status.set('disconnected');
          this.connectionState.set({
            status: 'disconnected',
            messageAr: 'خدمة الطباعة غير متصلة (انقطع الاتصال)',
            errorMessage: evt?.reason || 'WebSocket connection closed'
          });
        });

        qz.websocket.setErrorCallbacks((err?: any) => {
          if (this.isDestroyed) return;
          console.warn('QZ Tray WebSocket error event:', err);
        });
      }
    } catch (e) {
      console.warn('Failed to register QZ Tray event callbacks:', e);
    }
  }

  private async executeConnect(): Promise<boolean> {
    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';

    const connectOptions: qz.ConnectOptions = {
      host: 'localhost',
      usingSecure: isHttps,
      port: {
        insecure: [8182],
        secure: [8181]
      },
      retries: 0,
      keepAlive: 60
    };

    this.lastSecurityStage = 'websocket';
    this.securityErrorDetail = null;

    try {
      // Proactively ensure security promises are registered prior to handshake
      this.setupQzSecurity();

      await this.executeWithTimeout(
        qz.websocket.connect(connectOptions),
        5000,
        'استغرق الاتصال بخدمة الطباعة (QZ Tray) وقتاً أطول من المتوقع.'
      );

      this.status.set('connected');
      this.connectionState.set({
        status: 'connected',
        detailStage: 'ready',
        messageAr: 'خدمة الطباعة متصلة (QZ Tray)',
        version: qz.version,
        connectedAt: new Date()
      });
      return true;
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      this.status.set('error');

      let userMsg = 'تعذر الاتصال بخدمة الطباعة. يرجى التأكد من تشغيل برنامج QZ Tray على هذا الجهاز';
      let stage: 'websocket' | 'certificate' | 'signing' = 'websocket';
      const stageObserved = this.lastSecurityStage as 'websocket' | 'certificate' | 'signing';

      if (stageObserved === 'certificate' || this.securityErrorDetail === 'CERT_FETCH_FAILED') {
        stage = 'certificate';
        userMsg = 'برنامج QZ Tray يعمل محلياً، ولكن تعذر استرجاع شهادة التوقيع الرقمي من الخادم السحابي (خطأ في استجابة الخادم).';
      } else if (this.securityErrorDetail === 'CERT_EMPTY') {
        stage = 'certificate';
        userMsg = 'برنامج QZ Tray يعمل محلياً، ولكن شهادة التوقيع المستلمة من الخادم فارغة.';
      } else if (stageObserved === 'signing' || this.securityErrorDetail === 'SIGN_FETCH_FAILED') {
        stage = 'signing';
        userMsg = 'برنامج QZ Tray متصل، ولكن تعذر التوقيع الرقمي لحزم الطباعة عبر الخادم.';
      }

      this.connectionState.set({
        status: 'error',
        detailStage: stage,
        messageAr: userMsg,
        errorMessage: errMsg
      });
      return false;
    }
  }
}
