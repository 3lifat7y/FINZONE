import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { UsersService } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmationService } from '../../core/services/confirmation.service';
import { UserSummaryDto, SectionMetadataDto } from '../../core/models/users.models';

@Component({
  selector: 'app-user-permissions',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="max-w-4xl mx-auto space-y-6 pb-12" dir="rtl">
      <!-- Breadcrumb Navigation Bar -->
      <nav class="flex items-center gap-2 text-xs text-[#B9AFC2] select-none" aria-label="مسار التنقل">
        <a routerLink="/dashboard" class="hover:text-[#F2BE45] transition-colors">الرئيسية</a>
        <span>/</span>
        <a routerLink="/settings" class="hover:text-[#F2BE45] transition-colors">إعدادات النظام</a>
        <span>/</span>
        <a routerLink="/settings/users" class="hover:text-[#F2BE45] transition-colors">إدارة المستخدمين</a>
        <span>/</span>
        <span class="text-[#F2BE45] font-semibold">صلاحيات الأقسام</span>
      </nav>

      <!-- Page Header Card -->
      <div class="flex flex-wrap items-center justify-between gap-4 p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
        <div class="flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-[#F2BE45]/15 border border-[#F2BE45]/30 flex items-center justify-center text-[#F2BE45]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          </div>
          <div>
            <h1 class="text-xl font-bold text-[#F4EFF8] font-sans">
              صلاحيات الوصول لأقسام النظام
            </h1>
            <p class="text-xs text-[#B9AFC2] mt-1">
              تحديد الأقسام التي تظهر في القائمة الجانبية ويُسمح لهذا المستخدم باستخدام كافة إمكانياتها
            </p>
          </div>
        </div>

        <button
          type="button"
          (click)="onCancel()"
          class="min-h-[40px] px-4 py-2 rounded-xl border border-[#453157] hover:bg-white/5 text-[#B9AFC2] hover:text-[#F4EFF8] text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-2 cursor-pointer"
        >
          <svg class="w-4 h-4 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>العودة لقائمة المستخدمين</span>
        </button>
      </div>

      <!-- Loading State -->
      @if (isLoading()) {
        <div class="p-16 text-center text-[#B9AFC2] bg-[#1C1426] border border-[#453157] rounded-2xl shadow-xl flex flex-col items-center justify-center gap-3">
          <div class="w-8 h-8 border-3 border-[#F2BE45] border-t-transparent rounded-full animate-spin"></div>
          <p class="text-sm">جاري تحميل بيانات المستخدم والصلاحيات...</p>
        </div>
      } @else if (loadFailed()) {
        <div class="p-12 text-center text-[#B9AFC2] bg-[#1C1426] border border-[#EF4444]/40 rounded-2xl shadow-xl flex flex-col items-center justify-center gap-3">
          <div class="w-12 h-12 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/30 flex items-center justify-center text-[#EF4444]">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <p class="text-sm font-bold text-[#F4EFF8]">تعذر العثور على المستخدم المطلوب</p>
          <p class="text-xs text-[#B9AFC2]">قد يكون المستخدم قد حُذف أو أن المعرف غير صحيح.</p>
          <button
            type="button"
            routerLink="/settings/users"
            class="mt-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#F2BE45] text-[#1C1426] text-xs sm:text-sm font-bold cursor-pointer"
          >
            الرجوع إلى إدارة المستخدمين
          </button>
        </div>
      } @else {
        <!-- User Info Strip -->
        <div class="p-5 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-3.5">
            <div
              [ngClass]="user()?.role === 'Admin' ? 'bg-[#F2BE45]/20 text-[#F2BE45] border-[#F2BE45]/40' : 'bg-[#453157]/40 text-[#F4EFF8] border-[#453157]'"
              class="w-12 h-12 rounded-2xl border flex items-center justify-center font-bold text-base shrink-0"
            >
              {{ user()?.fullName?.charAt(0) || 'م' }}
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="text-base font-bold text-[#F4EFF8]">{{ user()?.fullName }}</span>
                <span class="text-xs font-mono text-[#B9AFC2]" dir="ltr">({{ user()?.phoneNumber }})</span>
              </div>
              <div class="flex items-center gap-2 mt-1">
                @if (user()?.role === 'Admin') {
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F2BE45]/15 text-[#F2BE45] border border-[#F2BE45]/30">
                    <svg class="w-3.5 h-3.5 text-[#F2BE45]" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                    <span>مشرف عام</span>
                  </span>
                } @else {
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0284C7]/15 text-[#0369A1] dark:text-[#38BDF8] border border-[#0284C7]/30">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                    <span>مشغل / كاشير</span>
                  </span>
                }

                @if (user()?.isActive) {
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                    نشط
                  </span>
                } @else {
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30">
                    معطل
                  </span>
                }
              </div>
            </div>
          </div>

          <a
            [routerLink]="['/settings/users', user()?.id, 'edit']"
            class="min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#30213D] hover:bg-[#453157] text-[#B9AFC2] hover:text-[#F4EFF8] border border-[#453157] transition-all inline-flex items-center gap-2 cursor-pointer"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            <span>تعديل الاسم ورقم الهاتف</span>
          </a>
        </div>

        <!-- Error Message -->
        @if (errorMessage()) {
          <div class="p-4 rounded-xl bg-[#EF4444]/15 border border-[#EF4444] text-xs text-[#EF4444] flex items-center gap-2.5">
            <svg class="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span class="font-medium">{{ errorMessage() }}</span>
          </div>
        }

        <!-- Permissions Container -->
        <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#453157]/60">
            <div>
              <h2 class="text-sm font-bold text-[#F4EFF8] flex items-center gap-2">
                <span>أقسام النظام المتاحة للتعيين</span>
                <span class="text-xs px-2 py-0.5 rounded-full bg-[#F2BE45]/20 text-[#F2BE45] font-bold">
                  {{ selectedSections().length }} قسم محدد
                </span>
              </h2>
              <p class="text-xs text-[#B9AFC2] mt-0.5">
                تحديد أي قسم يمنح المستخدم كامل الصلاحيات والإمكانيات بداخله، ويظهره في القائمة الجانبية فور تسجيل الدخول.
              </p>
            </div>

            @if (user()?.role !== 'Admin') {
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="selectAllSections()"
                  class="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#F2BE45] bg-[#F2BE45]/10 hover:bg-[#F2BE45]/20 border border-[#F2BE45]/30 transition-colors cursor-pointer"
                >
                  تحديد الكل
                </button>
                <button
                  type="button"
                  (click)="deselectAllSections()"
                  class="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#B9AFC2] bg-white/5 hover:bg-white/10 border border-[#453157] transition-colors cursor-pointer"
                >
                  إلغاء التحديد
                </button>
              </div>
            }
          </div>

          <!-- If Admin -->
          @if (user()?.role === 'Admin') {
            <div class="p-6 rounded-xl bg-[#D99B32]/15 border border-[#D99B32]/40 text-xs text-[#F2BE45] space-y-2">
              <div class="flex items-center gap-2 font-bold text-sm">
                <svg class="w-4 h-4 text-[#F2BE45] shrink-0" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                <span>المشرف العام يمتلك وصولاً كاملاً وتلقائياً لكافة الأقسام</span>
              </div>
              <p class="text-[#B9AFC2] leading-relaxed">
                حسابات المشرف العام تتجاوز فحص الأقسام المحدد وتمنح الوصول الكامل لجميع أجزاء النظام (المبيعات، المخزون، الإعدادات، وإدارة المستخدمين) كسياسة أمان مركزية.
              </p>
            </div>
          } @else {
            <!-- Sections Grid -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              @for (sec of sections(); track sec.key) {
                <label
                  [for]="'section-perm-checkbox-' + sec.key"
                  [ngClass]="isSectionSelected(sec.key)
                    ? 'border-[#F2BE45] bg-[#F2BE45]/15 ring-1 ring-[#F2BE45]/40 shadow-md'
                    : 'border-[#453157] bg-[#120B1A] hover:border-[#F2BE45]/40'"
                  class="p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-3.5 select-none"
                >
                  <input
                    type="checkbox"
                    [id]="'section-perm-checkbox-' + sec.key"
                    [name]="'section_' + sec.key"
                    [checked]="isSectionSelected(sec.key)"
                    (change)="toggleSection(sec.key)"
                    class="w-5 h-5 mt-0.5 accent-[#F2BE45] rounded cursor-pointer shrink-0"
                  />
                  <div class="flex-1">
                    <div class="flex items-center justify-between">
                      <span class="text-sm font-bold text-[#F4EFF8]">{{ sec.title }}</span>
                      @if (isSectionSelected(sec.key)) {
                        <span class="text-[10px] px-2 py-0.5 rounded-full bg-[#F2BE45]/20 text-[#F2BE45] font-bold flex items-center gap-1">
                          <svg class="w-3 h-3 text-[#F2BE45]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                          <span>مُفعل</span>
                        </span>
                      }
                    </div>
                    <p class="text-xs text-[#B9AFC2] mt-1 leading-relaxed">{{ sec.description }}</p>
                  </div>
                </label>
              }
            </div>

            <!-- Empty selection alert -->
            @if (selectedSections().length === 0) {
              <div class="p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#EF4444] flex items-center gap-2">
                <svg class="w-4 h-4 text-[#EF4444] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                <span>لم يتم اختيار أي قسم لهذا المستخدم. لن يتمكن من رؤية أي صفحات تشغيلية عند تسجيل الدخول.</span>
              </div>
            }
          }
        </div>

        <!-- Save Actions Bar -->
        <div class="flex items-center justify-end gap-3 p-4 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl">
          <button
            type="button"
            (click)="onCancel()"
            [disabled]="isSubmitting()"
            class="min-h-[40px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-[#B9AFC2] hover:text-[#F4EFF8] hover:bg-white/5 transition-colors cursor-pointer"
          >
            إلغاء والعودة
          </button>

          <button
            type="button"
            (click)="onSave()"
            [disabled]="isSubmitting() || user()?.role === 'Admin'"
            class="min-h-[40px] px-6 py-2 rounded-xl text-xs sm:text-sm font-bold text-[#1C1426] bg-[#F2BE45] hover:bg-[#D99B32] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-[#F2BE45]/20 inline-flex items-center gap-2 cursor-pointer"
          >
            @if (isSubmitting()) {
              <div class="w-4 h-4 border-2 border-[#1C1426] border-t-transparent rounded-full animate-spin"></div>
              <span>جاري حفظ الصلاحيات...</span>
            } @else {
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
              <span>حفظ الصلاحيات المحددة</span>
            }
          </button>
        </div>
      }
    </div>
  `
})
export class UserPermissionsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly usersService = inject(UsersService);
  private readonly toast = inject(ToastService);
  private readonly confirmationService = inject(ConfirmationService);

  readonly isLoading = signal<boolean>(true);
  readonly loadFailed = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string>('');
  readonly user = signal<UserSummaryDto | null>(null);
  readonly sections = signal<SectionMetadataDto[]>([]);
  readonly selectedSections = signal<string[]>([]);

  private initialSelectedSections: string[] = [];
  userId!: number;

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (!idParam || isNaN(Number(idParam))) {
      this.loadFailed.set(true);
      this.isLoading.set(false);
      return;
    }

    this.userId = Number(idParam);
    this.loadData();
  }

  private loadData(): void {
    this.isLoading.set(true);
    this.loadFailed.set(false);

    // 1. Load sections metadata
    this.usersService.getSections().subscribe({
      next: (secData) => {
        if (secData && secData.length > 0) {
          this.sections.set(secData);
        } else {
          this.sections.set(this.getDefaultSections());
        }
        // 2. Load user details
        this.loadUserDetails();
      },
      error: () => {
        this.sections.set(this.getDefaultSections());
        this.loadUserDetails();
      }
    });
  }

  private loadUserDetails(): void {
    this.usersService.getUserById(this.userId).subscribe({
      next: (userData) => {
        this.user.set(userData);
        const assigned = userData.assignedSections || [];
        this.selectedSections.set([...assigned]);
        this.initialSelectedSections = [...assigned];
        this.isLoading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.isLoading.set(false);
        this.toast.showError('تعذر تحميل بيانات المستخدم المطلوب');
      }
    });
  }

  private getDefaultSections(): SectionMetadataDto[] {
    return [
      { key: 'Dashboard', title: 'لوحة التحكم', description: 'مؤشرات الأداء اليومية، حجم المبيعات، ومخططات التدفق المالي.' },
      { key: 'Sales', title: 'المبيعات ونقاط البيع', description: 'نقطة البيع (الكاشير)، سجل المبيعات، فواتير الأجل، والمرتجعات.' },
      { key: 'Products', title: 'دليل المنتجات والباركود', description: 'قائمة المنتجات والأسعار، توليد وطباعة الباركود، وبطاقات الأصناف.' },
      { key: 'Inventory', title: 'مراقبة المخزون والتنبيهات', description: 'تتبع كميات المخزون، تنبيهات النواقص، وجرد المستودع.' },
      { key: 'Purchases', title: 'المشتريات والتوريد', description: 'أوامر التوريد، فواتير الشراء، ومتابعة التوريدات للمستودع.' },
      { key: 'Suppliers', title: 'سجل الموردين', description: 'دليل الموردين المعتمدين، بيانات الاتصال، والعناوين.' },
      { key: 'Categories', title: 'التصنيفات والماركات', description: 'هيكلة أصناف العطور ومستحضرات التجميل والماركات.' },
      { key: 'Customers', title: 'سجل العملاء والأرصدة', description: 'بيانات العملاء، متابعة المديونيات، وسجل الحركات المالية.' },
      { key: 'Settings', title: 'إعدادات النظام', description: 'تكوينات النظام العامة، إدارة المستخدمين، وتغيير رمز PIN.' }
    ];
  }

  isSectionSelected(key: string): boolean {
    return this.selectedSections().includes(key);
  }

  toggleSection(key: string): void {
    if (this.user()?.role === 'Admin') return;
    const current = this.selectedSections();
    if (current.includes(key)) {
      this.selectedSections.set(current.filter(k => k !== key));
    } else {
      this.selectedSections.set([...current, key]);
    }
  }

  selectAllSections(): void {
    if (this.user()?.role === 'Admin') return;
    this.selectedSections.set(this.sections().map(s => s.key));
  }

  deselectAllSections(): void {
    if (this.user()?.role === 'Admin') return;
    this.selectedSections.set([]);
  }

  private isDirty(): boolean {
    const cur = [...this.selectedSections()].sort();
    const init = [...this.initialSelectedSections].sort();
    return JSON.stringify(cur) !== JSON.stringify(init);
  }

  async onCancel(): Promise<void> {
    if (this.isDirty()) {
      const confirmLeave = await this.confirmationService.confirm({
        title: 'تأكيد إلغاء تعديل الصلاحيات',
        message: 'هل أنت متأكد من إلغاء تعديل الصلاحيات غير المحفوظة؟',
        confirmText: 'نعم، ألغِ التعديلات',
        cancelText: 'البقاء',
        variant: 'warning'
      });
      if (!confirmLeave) return;
    }
    this.router.navigate(['/settings/users']);
  }

  onSave(): void {
    if (this.isSubmitting() || this.user()?.role === 'Admin') return;

    this.isSubmitting.set(true);
    this.errorMessage.set('');

    this.usersService.updateSections(this.userId, this.selectedSections()).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toast.showSuccess('تم تحديث صلاحيات أقسام المستخدم بنجاح');
        this.router.navigate(['/settings/users']);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const detail = err.error?.detail || err.error?.message || 'حدث خطأ أثناء حفظ الصلاحيات.';
        this.errorMessage.set(detail);
        this.toast.showError(detail);
      }
    });
  }
}
