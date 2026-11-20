import {
  Component,
  inject,
  OnInit,
  signal,
  computed
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SettingsService } from '../../core/services/settings.service';
import { InactivityLockService } from '../../core/services/inactivity-lock.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { UserProfileDto } from '../../core/models/settings.models';

/**
 * Settings Overview Screen Component
 * Central navigation hub for system security and operational parameters.
 * Displays active system operator status (Admin), navigates to Shared System PIN mutation,
 * and provides configurable inactivity auto-lock duration management.
 * Reference: Implementation-Plans/Frontend/16-SETTINGS/SCREENS/SETTINGS-OVERVIEW-SCREEN.md
 */
@Component({
  selector: 'app-settings-overview',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="p-4 md:p-8 max-w-5xl mx-auto space-y-6" dir="rtl">
      <!-- Screen Header -->
      <div class="border-b border-[#453157] pb-4">
        <h1 class="text-xl md:text-2xl font-bold text-[#F4EFF8] flex items-center gap-2.5">
          <span class="text-[#F2BE45]">⚙️</span>
          <span>إعدادات النظام والأمان</span>
        </h1>
        <p class="text-xs md:text-sm text-[#B9AFC2] mt-1">
          إدارة إعدادات الأمان وضبط مدة القفل التلقائي للمحطة (يونس للعطور ومستحضرات التجميل)
        </p>
      </div>

      <!-- System Operator Status Card -->
      <div class="p-5 md:p-6 rounded-2xl bg-[#1C1426] border border-[#453157] shadow-xl space-y-4 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#453157]/60 pb-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#F2BE45] text-[#1C1426] flex items-center justify-center font-bold text-lg shadow-md">
              <svg class="w-5 h-5 text-[#1C1426]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
            </div>
            <div>
              <span class="text-[#B9AFC2] text-[11px]">جلسة العمل الحالية:</span>
              <div class="flex items-center gap-2 mt-0.5">
                <p class="text-base font-bold text-[#F4EFF8]">
                  {{ currentUser()?.fullName || currentUser()?.username || 'مشغل النظام (System Operator)' }}
                </p>
                <a
                  routerLink="/settings/profile"
                  class="px-2.5 py-1 rounded-lg bg-[#F2BE45]/15 text-[#F2BE45] hover:bg-[#F2BE45]/25 border border-[#F2BE45]/30 text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                  title="تعديل الاسم والبيانات الشخصية"
                >
                  <span>✏️</span>
                  <span>تعديل الاسم والبيانات</span>
                </a>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <span class="px-3 py-1 rounded-full bg-[#14532D] text-[#4ADE80] font-bold border border-[#22C55E]/40 flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse"></span>
              <span>متصل بالخادم (Online)</span>
            </span>
            <span class="px-3 py-1 rounded-full bg-[#78350F] text-[#FCD34D] font-bold border border-[#F59E0B]/40">
              صلاحية موحدة: {{ currentUser()?.role || 'Admin' }}
            </span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[#B9AFC2]">
          <div class="space-y-1">
            <span class="font-medium text-[#F4EFF8]">طريقة الدخول المعتمدة:</span>
            <p class="text-[11px] leading-relaxed">
              رقم الهاتف المحمول وكلمة المرور الشخصية للمشغل الحالي.
            </p>
          </div>
          <div class="space-y-1">
            <span class="font-medium text-[#F4EFF8]">نطاق الصلاحيات:</span>
            <p class="text-[11px] leading-relaxed">
              مشرف عام (Admin Role) - صلاحيات تشغيلية كاملة لنقاط البيع، المخزون، المشتريات، وسجل العملاء.
            </p>
          </div>
        </div>
      </div>

      <!-- Settings Navigation Cards Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <!-- Card 1: Super Admin / General Manager Profile (Admin Only) -->
        @if (isAdmin()) {
          <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] hover:border-[#F2BE45]/70 transition-all shadow-lg flex flex-col justify-between space-y-4">
            <div class="space-y-3">
              <div class="flex items-center gap-3">
                <span class="text-3xl p-2 rounded-xl bg-[#30213D] text-[#F2BE45]">👤</span>
                <div>
                  <h2 class="text-base font-bold text-[#F4EFF8]">بيانات المدير العام</h2>
                  <span class="text-[11px] text-[#D99B32] font-semibold">تعديل الاسم المعروض والحساب</span>
                </div>
              </div>
              <p class="text-xs text-[#B9AFC2] leading-relaxed">
                تعديل الاسم المعروض للمدير العام (Super Admin) ورقم هاتف الدخول وكلمة المرور من خلال صفحة إدارة مخصصة ومحمية.
              </p>
            </div>

            <div class="pt-2">
              <a
                [routerLink]="['/settings/users', currentUser()?.id || 1, 'edit']"
                class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-black transition-colors shadow-md cursor-pointer"
              >
                <span>تعديل بيانات المدير العام</span>
                <span>←</span>
              </a>
            </div>
          </div>
        }

        <!-- Card 2: Configurable Auto Lock Duration -->
        <div class="p-6 rounded-2xl bg-[#1C1426] border border-[#453157] hover:border-[#F2BE45]/70 transition-all shadow-lg flex flex-col justify-between space-y-4 auto-lock-card">
          <div class="space-y-4">
            <!-- Header -->
            <div class="flex items-center justify-between gap-3 flex-wrap">
              <div class="flex items-center gap-3">
                <span class="text-3xl p-2 rounded-xl bg-[#30213D] text-[#F2BE45]">⏱️</span>
                <div>
                  <h2 class="text-base font-bold text-[#F4EFF8]">مدة القفل التلقائي بعد عدم النشاط</h2>
                  <span class="text-[11px] text-[#D99B32] font-semibold">حماية محطة نقطة البيع</span>
                </div>
              </div>
              <span class="active-duration-badge px-2.5 py-1 rounded-full bg-[#F2BE45]/15 text-[#F2BE45] text-xs font-bold border border-[#F2BE45]/30">
                المدة النشطة: {{ activeDuration() }} دقيقة
              </span>
            </div>

            <p class="text-xs text-[#B9AFC2] leading-relaxed">
              تحديد مدة عدم النشاط المطلوبة لقفل المحطة تلقائياً. يتم إعادة تشغيل المؤقت فوراً وتطبيقه على جميع الشاشات.
            </p>

            <!-- Predefined Duration Pills -->
            <div class="space-y-2">
              <label class="block text-[11px] font-semibold text-[#B9AFC2]">
                اختر مدة جاهزة (بالدقائق):
              </label>
              <div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
                @for (d of predefinedDurations; track d) {
                  <button
                    type="button"
                    (click)="selectPredefined(d)"
                    [class.bg-[#F2BE45]]="selectedDuration() === d"
                    [class.text-[#1C1426]]="selectedDuration() === d"
                    [class.font-black]="selectedDuration() === d"
                    [class.border-[#F2BE45]]="selectedDuration() === d"
                    [class.shadow-md]="selectedDuration() === d"
                    [class.bg-[#30213D]]="selectedDuration() !== d"
                    [class.text-[#F4EFF8]]="selectedDuration() !== d"
                    [class.border-[#453157]]="selectedDuration() !== d"
                    class="py-2 px-2.5 rounded-xl border text-xs font-bold transition-all text-center hover:border-[#F2BE45]/60 cursor-pointer duration-pill"
                    [attr.data-duration]="d"
                  >
                    {{ d }} د
                  </button>
                }
              </div>
            </div>

            <!-- Custom Duration Input -->
            <div class="space-y-1.5">
              <label for="customLockDuration" class="block text-[11px] font-semibold text-[#B9AFC2]">
                أو أدخل مدة مخصصة (1 إلى 180 دقيقة):
              </label>
              <div class="relative flex items-center">
                <input
                  id="customLockDuration"
                  type="number"
                  min="1"
                  max="180"
                  [value]="selectedDuration()"
                  (input)="onCustomInputChange($event)"
                  placeholder="مثال: 45"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-[#100B18] border border-[#453157] text-[#F4EFF8] text-xs font-bold focus:border-[#F2BE45] focus:outline-none transition-colors"
                />
                <span class="absolute left-3 text-xs text-[#B9AFC2] pointer-events-none">دقيقة</span>
              </div>
              @if (validationError()) {
                <p class="validation-error-msg text-[11px] text-[#EF4444] font-medium flex items-center gap-1">
                  <span>⚠️</span>
                  <span>{{ validationError() }}</span>
                </p>
              }
            </div>
          </div>

          <!-- Save Button -->
          <div class="pt-2">
            <button
              type="button"
              (click)="saveAutoLockDuration()"
              [disabled]="isSaving() || !!validationError()"
              class="btn-save-duration w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              @if (isSaving()) {
                <span class="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                <span>جاري الحفظ...</span>
              } @else {
                <span>حفظ وتفعيل المدة</span>
                
              }
            </button>
          </div>
        </div>
      </div>
    </div>
  `
})
export class SettingsOverviewComponent implements OnInit {
  private readonly settingsService = inject(SettingsService);
  private readonly inactivityLockService = inject(InactivityLockService);
  private readonly toastService = inject(ToastService);
  private readonly authService = inject(AuthService);

  readonly currentUser = this.settingsService.currentUser;
  readonly isAdmin = computed(() => this.authService.isAdmin());
  readonly activeDuration = computed(() => this.inactivityLockService.timeoutMinutes());

  readonly predefinedDurations = [5, 10, 15, 20, 25, 30];
  readonly selectedDuration = signal<number>(this.inactivityLockService.timeoutMinutes());
  readonly validationError = signal<string | null>(null);
  readonly isSaving = signal<boolean>(false);

  ngOnInit(): void {
    this.settingsService.getCurrentUser().subscribe();
    this.selectedDuration.set(this.inactivityLockService.timeoutMinutes());

    // Sync latest from backend if available
    this.settingsService.getAutoLockSetting().subscribe({
      next: (setting) => {
        if (setting?.autoLockTimeoutMinutes) {
          this.selectedDuration.set(setting.autoLockTimeoutMinutes);
          this.inactivityLockService.updateDuration(setting.autoLockTimeoutMinutes, true);
        }
      },
      error: () => {
        // Fallback to active duration
      }
    });
  }

  selectPredefined(minutes: number): void {
    this.validationError.set(null);
    this.selectedDuration.set(minutes);
  }

  onCustomInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = parseInt(input.value, 10);

    if (isNaN(value) || input.value.trim() === '') {
      this.validationError.set('يرجى إدخال مدة صحيحة بالدقائق');
      return;
    }

    if (value < 1 || value > 180) {
      this.validationError.set('يجب أن تكون مدة القفل التلقائي بين 1 و 180 دقيقة');
      this.selectedDuration.set(value);
      return;
    }

    this.validationError.set(null);
    this.selectedDuration.set(value);
  }

  saveAutoLockDuration(): void {
    const duration = this.selectedDuration();
    if (duration < 1 || duration > 180) {
      this.validationError.set('يجب أن تكون مدة القفل التلقائي بين 1 و 180 دقيقة');
      return;
    }

    this.isSaving.set(true);
    this.settingsService.updateAutoLockSetting(duration).subscribe({
      next: (res) => {
        const savedMinutes = res?.autoLockTimeoutMinutes || duration;
        this.inactivityLockService.updateDuration(savedMinutes, true);
        this.selectedDuration.set(savedMinutes);
        this.isSaving.set(false);
        this.toastService.showSuccess(`تم حفظ وتفعيل مدة القفل التلقائي (${savedMinutes} دقيقة) بنجاح`);
      },
      error: () => {
        this.isSaving.set(false);
        this.toastService.showError('تعذر حفظ إعداد القفل التلقائي في الخادم. يرجى المحاولة مرة أخرى.');
      }
    });
  }
}
