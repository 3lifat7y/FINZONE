import { Injectable, inject, signal, OnDestroy } from '@angular/core';
import { Subject, Subscription, of, Observable } from 'rxjs';
import { debounceTime, switchMap, catchError, tap } from 'rxjs/operators';
import { PurchasesService } from './purchases.service';
import { TenantStateService } from './tenant-state.service';
import {
  PurchaseDraftSnapshot,
  PurchaseDraftLineItem,
  CreatePurchaseInvoiceRequest,
  UpdatePurchaseInvoiceRequest,
  PurchaseInvoiceDto,
  PurchaseInvoiceSummaryDto
} from '../models/purchase.models';

export type AutoSaveState = 'UNSAVED' | 'SAVING' | 'SAVED' | 'SAVE_FAILED' | 'LOCAL_ONLY' | 'IDLE' | 'ERROR';

/**
 * Purchase Draft Persistence & Auto-Save Service
 * Manages active purchase draft state, resilient localStorage/sessionStorage snapshot caching,
 * and debounced auto-save engine preventing data loss on navigation or refresh.
 * Scoped by TenantId to prevent cross-store purchase draft bleed.
 */
@Injectable({
  providedIn: 'root'
})
export class PurchaseDraftService implements OnDestroy {
  private readonly purchasesService = inject(PurchasesService);
  private readonly tenantState = inject(TenantStateService, { optional: true });

  private readonly snapshotStorageKey = 'finzone_purchase_draft_snapshot';
  private readonly legacySnapshotStorageKey = 'younes_purchase_draft_snapshot';
  private readonly multiDraftStorageKey = 'finzone_purchase_drafts_multi_v1';
  private readonly legacyMultiDraftStorageKey = 'younes_purchase_drafts_multi_v1';

  readonly activeDraftId = signal<number | null>(null);
  readonly activeDraftInvoiceNumber = signal<string | null>(null);
  readonly isAutoSaving = signal<boolean>(false);
  readonly autoSaveStatus = signal<AutoSaveState>('IDLE');
  readonly lastSavedAt = signal<Date | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly hasUnsavedChanges = signal<boolean>(false);
  readonly latestSnapshot = signal<PurchaseDraftSnapshot | null>(this.loadSnapshotFromStorage());

  private readonly autoSaveTrigger$ = new Subject<{ snapshot: PurchaseDraftSnapshot; version: number }>();
  private readonly subscriptions = new Subscription();

  private currentVersion = 0;
  private isSaveInFlight = false;
  private pendingSnapshotToSave: { snapshot: PurchaseDraftSnapshot; version: number; isExplicitSave: boolean } | null = null;
  private onDraftCreatedCallback?: (draft: PurchaseInvoiceDto) => void;

  constructor() {
    this.initDraftFromStorage();
    this.setupAutoSavePipeline();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  /**
   * Register a callback invoked when a new draft is first created on the backend
   * (e.g. to update the router URL silently to /purchases/:id/edit).
   */
  setOnDraftCreated(callback: (draft: PurchaseInvoiceDto) => void): void {
    this.onDraftCreatedCallback = callback;
  }

  private getActiveTenantId(): string | null {
    const fromSignal = this.tenantState?.currentTenantId();
    if (fromSignal) return fromSignal.trim();
    if (typeof window !== 'undefined') {
      try {
        const rawUser = sessionStorage.getItem('finzone_pos_user_info') || localStorage.getItem('finzone_pos_user_info');
        if (rawUser) {
          const parsed = JSON.parse(rawUser);
          if (parsed?.tenantId) return String(parsed.tenantId).trim();
        }
      } catch {
        // Fallback
      }
    }
    return null;
  }

  private getSnapshotStorageKey(): string {
    const tid = this.getActiveTenantId();
    return tid ? `${this.snapshotStorageKey}_${tid}` : this.snapshotStorageKey;
  }

  private getMultiDraftStorageKey(): string {
    const tid = this.getActiveTenantId();
    return tid ? `${this.multiDraftStorageKey}_${tid}` : this.multiDraftStorageKey;
  }

  /**
   * Load snapshot from storage on startup.
   */
  private loadSnapshotFromStorage(): PurchaseDraftSnapshot | null {
    if (typeof window === 'undefined') return null;
    try {
      const scopedKey = this.getSnapshotStorageKey();
      const raw = sessionStorage.getItem(scopedKey)
        || localStorage.getItem(scopedKey)
        || sessionStorage.getItem(this.snapshotStorageKey)
        || localStorage.getItem(this.snapshotStorageKey)
        || sessionStorage.getItem(this.legacySnapshotStorageKey)
        || localStorage.getItem(this.legacySnapshotStorageKey);
      if (!raw) return null;
      return JSON.parse(raw) as PurchaseDraftSnapshot;
    } catch {
      return null;
    }
  }

  private initDraftFromStorage(): void {
    const snapshot = this.loadSnapshotFromStorage();
    if (snapshot) {
      if (snapshot.draftId) {
        this.activeDraftId.set(snapshot.draftId);
      }
      if (snapshot.invoiceNumber) {
        this.activeDraftInvoiceNumber.set(snapshot.invoiceNumber);
      }
      this.currentVersion = snapshot.version || 0;
    }
  }

  /**
   * Notify the service of in-progress modifications.
   * Immediately saves locally for crash resilience, then queues debounced server auto-save.
   */
  notifyChange(
    draftId: number | null,
    invoiceNumber: string,
    supplierId: number | null,
    invoiceDate: string,
    items: PurchaseDraftLineItem[]
  ): void {
    this.currentVersion++;
    const version = this.currentVersion;

    const snapshot: PurchaseDraftSnapshot = {
      draftId: draftId ?? this.activeDraftId(),
      invoiceNumber: invoiceNumber ? invoiceNumber.trim() : '',
      supplierId,
      invoiceDate: invoiceDate || new Date().toISOString().substring(0, 10),
      items: items.map((it) => ({ ...it })),
      savedAtUtc: new Date().toISOString(),
      version
    };

    this.saveWorkingSnapshotLocally(snapshot);
    this.hasUnsavedChanges.set(true);
    this.autoSaveStatus.set('UNSAVED');

    // Queue server auto-save
    this.autoSaveTrigger$.next({ snapshot, version });
  }

  private getMultiDraftMap(): Record<string, PurchaseDraftSnapshot> {
    if (typeof window === 'undefined') return {};
    try {
      const scopedKey = this.getMultiDraftStorageKey();
      const raw = sessionStorage.getItem(scopedKey)
        || localStorage.getItem(scopedKey)
        || sessionStorage.getItem(this.multiDraftStorageKey)
        || localStorage.getItem(this.multiDraftStorageKey)
        || sessionStorage.getItem(this.legacyMultiDraftStorageKey)
        || localStorage.getItem(this.legacyMultiDraftStorageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private saveMultiDraftMap(map: Record<string, PurchaseDraftSnapshot>): void {
    if (typeof window === 'undefined') return;
    try {
      const serialized = JSON.stringify(map);
      const scopedKey = this.getMultiDraftStorageKey();
      sessionStorage.setItem(scopedKey, serialized);
      localStorage.setItem(scopedKey, serialized);
    } catch {
      // Fallback
    }
  }

  /**
   * Save working snapshot to sessionStorage and localStorage synchronously.
   */
  saveWorkingSnapshotLocally(snapshot: PurchaseDraftSnapshot): void {
    this.latestSnapshot.set(snapshot);
    if (snapshot.draftId) {
      this.activeDraftId.set(snapshot.draftId);
    }
    if (snapshot.invoiceNumber) {
      this.activeDraftInvoiceNumber.set(snapshot.invoiceNumber);
    }

    if (typeof window !== 'undefined') {
      try {
        const serialized = JSON.stringify(snapshot);
        const scopedKey = this.getSnapshotStorageKey();
        sessionStorage.setItem(scopedKey, serialized);
        localStorage.setItem(scopedKey, serialized);

        // Update multi-draft store without overwriting other drafts
        const draftKey = snapshot.draftId
          ? `id_${snapshot.draftId}`
          : (snapshot.invoiceNumber && snapshot.invoiceNumber.trim() ? `num_${snapshot.invoiceNumber.trim()}` : 'temp_current');
        const map = this.getMultiDraftMap();
        map[draftKey] = snapshot;
        this.saveMultiDraftMap(map);
      } catch {
        // Fallback for restricted storage environments
      }
    }
  }

  /**
   * Get all cached local draft snapshots.
   */
  getAllLocalDraftSnapshots(): PurchaseDraftSnapshot[] {
    const map = this.getMultiDraftMap();
    return Object.values(map);
  }

  /**
   * Retrieve cached local draft snapshot by ID.
   */
  getDraftSnapshotById(id: number): PurchaseDraftSnapshot | null {
    const map = this.getMultiDraftMap();
    return map[`id_${id}`] || null;
  }

  /**
   * Retrieve the current local working snapshot if any exists.
   */
  getWorkingSnapshot(): PurchaseDraftSnapshot | null {
    return this.latestSnapshot() || this.loadSnapshotFromStorage();
  }

  /**
   * Check if there is an active draft that has meaningful entered data.
   */
  hasResumableDraft(): boolean {
    const snap = this.getWorkingSnapshot();
    if (!snap) return false;
    const hasItems = snap.items && snap.items.length > 0;
    const hasSupplier = snap.supplierId !== null && snap.supplierId !== undefined;
    const hasInvoiceNumber = !!(snap.invoiceNumber && snap.invoiceNumber.trim().length > 0);
    return hasItems || hasSupplier || hasInvoiceNumber || snap.draftId !== null;
  }

  /**
   * Set the active draft ID explicitly (e.g. when opening a draft for editing).
   */
  setActiveDraft(id: number | null, invoiceNumber?: string | null): void {
    this.activeDraftId.set(id);
    this.activeDraftInvoiceNumber.set(invoiceNumber ?? null);
    const snap = this.getWorkingSnapshot();
    if (snap) {
      snap.draftId = id;
      if (invoiceNumber) snap.invoiceNumber = invoiceNumber;
      this.saveWorkingSnapshotLocally(snap);
    }
  }

  /**
   * Setup debounced auto-save pipeline (800ms debounce) with sequence tracking.
   */
  private setupAutoSavePipeline(): void {
    const sub = this.autoSaveTrigger$
      .pipe(
        debounceTime(800),
        switchMap(({ snapshot, version }) => {
          // If a newer version has already arrived, skip this request
          if (version < this.currentVersion) {
            return of(null);
          }

          return this.executeServerSave(snapshot, version);
        })
      )
      .subscribe();

    this.subscriptions.add(sub);
  }

  /**
   * Execute immediate server save (bypassing debounce, e.g. for "Save as Draft" button).
   */
  saveNow(
    draftId: number | null,
    invoiceNumber: string,
    supplierId: number,
    invoiceDate: string,
    items: PurchaseDraftLineItem[]
  ): Observable<PurchaseInvoiceDto | null> {
    this.currentVersion++;
    const version = this.currentVersion;

    const snapshot: PurchaseDraftSnapshot = {
      draftId: draftId ?? this.activeDraftId(),
      invoiceNumber: invoiceNumber ? invoiceNumber.trim() : '',
      supplierId,
      invoiceDate: invoiceDate || new Date().toISOString().substring(0, 10),
      items: items.map((it) => ({ ...it })),
      savedAtUtc: new Date().toISOString(),
      version
    };

    this.saveWorkingSnapshotLocally(snapshot);
    return this.executeServerSave(snapshot, version, true);
  }

  /**
   * Flush pending auto-save operations immediately before navigation or unmount.
   */
  flushPendingSave(
    draftId: number | null,
    invoiceNumber: string,
    supplierId: number,
    invoiceDate: string,
    items: PurchaseDraftLineItem[]
  ): Observable<PurchaseInvoiceDto | null> {
    this.isSaveInFlight = false;
    this.pendingSnapshotToSave = null;
    return this.saveNow(draftId, invoiceNumber, supplierId, invoiceDate, items);
  }

  /**
   * Execute server save logic for both debounced auto-save and explicit manual save.
   * Serializes requests and ensures race-condition-free updates (Requirement 9).
   */
  private executeServerSave(snapshot: PurchaseDraftSnapshot, version: number, isExplicitSave = false): Observable<PurchaseInvoiceDto | null> {
    // Validate minimum requirements for backend persistence:
    // Requires supplierId, at least 1 item with quantity > 0
    const hasValidItems = snapshot.items.length > 0 && snapshot.items.every((it) => it.quantity !== null && it.quantity > 0);
    const hasSupplier = snapshot.supplierId !== null && snapshot.supplierId > 0;

    if (!hasSupplier || !hasValidItems) {
      // Retain locally without reporting server error
      this.autoSaveStatus.set('LOCAL_ONLY');
      this.isAutoSaving.set(false);
      return of(null);
    }

    if (this.isSaveInFlight) {
      if (!isExplicitSave) {
        this.pendingSnapshotToSave = { snapshot, version, isExplicitSave };
        this.autoSaveStatus.set('SAVING');
      }
      return of(null);
    }

    // Auto-generate a fallback draft reference if invoice number is not provided yet
    const resolvedInvoiceNumber = snapshot.invoiceNumber.trim() || `DFT-${Date.now().toString().slice(-6)}`;

    this.isSaveInFlight = true;
    this.isAutoSaving.set(true);
    this.autoSaveStatus.set('SAVING');
    this.saveError.set(null);

    const itemsPayload = snapshot.items.map((it) => {
      const serials = it.serialNumbersText
        ? it.serialNumbersText.split(/[\r\n,]+/).map((s) => s.trim().toUpperCase()).filter((s) => s.length > 0)
        : [];
      return {
        productId: it.productId,
        quantity: it.quantity!,
        actualPurchasePricePerUnit: it.actualPurchasePricePerUnit,
        productVariantId: it.productVariantId ?? null,
        batchNumber: it.batchNumber?.trim() || null,
        expiryDate: it.expiryDate?.trim() || null,
        serialNumbers: serials.length > 0 ? serials : null
      };
    });

    const save$ = snapshot.draftId
      ? this.purchasesService.updatePurchase(snapshot.draftId, {
          supplierId: snapshot.supplierId!,
          invoiceDate: new Date(snapshot.invoiceDate).toISOString(),
          items: itemsPayload,
          invoiceNumber: resolvedInvoiceNumber
        })
      : this.purchasesService.createPurchase({
          invoiceNumber: resolvedInvoiceNumber,
          supplierId: snapshot.supplierId!,
          invoiceDate: new Date(snapshot.invoiceDate).toISOString(),
          items: itemsPayload
        });

    return save$.pipe(
      tap((res) => {
        this.isSaveInFlight = false;
        const isInitialCreate = !snapshot.draftId;
        if (version >= this.currentVersion || isExplicitSave) {
          this.handleSaveSuccess(res, snapshot, version);
          if (isInitialCreate && this.onDraftCreatedCallback) {
            this.onDraftCreatedCallback(res);
          }
        }
        this.processNextPendingSave();
      }),
      catchError((err) => {
        this.isSaveInFlight = false;
        this.handleSaveError(err, version);
        this.processNextPendingSave();
        return of(null);
      })
    );
  }

  private processNextPendingSave(): void {
    if (this.pendingSnapshotToSave) {
      const next = this.pendingSnapshotToSave;
      this.pendingSnapshotToSave = null;
      this.executeServerSave(next.snapshot, next.version, next.isExplicitSave).subscribe();
    }
  }

  private handleSaveSuccess(dto: PurchaseInvoiceDto, snapshot: PurchaseDraftSnapshot, version: number): void {
    this.isAutoSaving.set(false);
    this.autoSaveStatus.set('SAVED');
    this.lastSavedAt.set(new Date());
    this.saveError.set(null);
    this.hasUnsavedChanges.set(false);

    this.activeDraftId.set(dto.id);
    this.activeDraftInvoiceNumber.set(dto.invoiceNumber);

    // Update local snapshot with stable ID
    snapshot.draftId = dto.id;
    snapshot.invoiceNumber = dto.invoiceNumber;
    snapshot.version = version;
    this.saveWorkingSnapshotLocally(snapshot);
  }

  private handleSaveError(err: any, version: number): void {
    this.isAutoSaving.set(false);
    this.autoSaveStatus.set('SAVE_FAILED');
    const msg = err?.parsedError?.detail || err?.message || 'تعذر الحفظ على السيرفر - التغييرات محفوظة محلياً';
    this.saveError.set(msg);
  }

  /**
   * Clear local draft snapshot and active working state
   * (e.g. when invoice is received, deleted, or user starts a fresh new invoice).
   */
  clearWorkingDraft(draftId?: number | null): void {
    const targetId = draftId ?? this.activeDraftId();
    this.activeDraftId.set(null);
    this.activeDraftInvoiceNumber.set(null);
    this.latestSnapshot.set(null);
    this.autoSaveStatus.set('IDLE');
    this.lastSavedAt.set(null);
    this.saveError.set(null);
    this.hasUnsavedChanges.set(false);

    if (typeof window !== 'undefined') {
      try {
        const scopedKey = this.getSnapshotStorageKey();
        sessionStorage.removeItem(scopedKey);
        localStorage.removeItem(scopedKey);
        sessionStorage.removeItem(this.snapshotStorageKey);
        localStorage.removeItem(this.snapshotStorageKey);
        sessionStorage.removeItem(this.legacySnapshotStorageKey);
        localStorage.removeItem(this.legacySnapshotStorageKey);

        if (targetId) {
          const map = this.getMultiDraftMap();
          delete map[`id_${targetId}`];
          this.saveMultiDraftMap(map);
        }
      } catch {
        // Fallback
      }
    }
  }

  /**
   * Purge all local purchase draft caches across tenants.
   */
  clearAllDraftCaches(): void {
    if (typeof window === 'undefined') return;
    try {
      const cleanStorage = (storage: Storage) => {
        const keysToRemove: string[] = [];
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k && (k.startsWith('finzone_purchase_draft') || k.startsWith('younes_purchase_draft'))) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach(k => storage.removeItem(k));
      };
      cleanStorage(sessionStorage);
      cleanStorage(localStorage);
    } catch {
      // Fallback
    }
  }

  /**
   * Fetch all open draft invoices from the backend.
   */
  getOpenDrafts() {
    return typeof this.purchasesService.getPendingDrafts === 'function'
      ? this.purchasesService.getPendingDrafts()
      : this.purchasesService.getPurchases({ status: 'Draft' });
  }
}
