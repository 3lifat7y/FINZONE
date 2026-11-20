import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ModalComponent } from '../modal/modal.component';

/**
 * iOS / Safari PWA Add to Home Screen Instructions Modal
 * Provides visual, step-by-step guidance for iPhone and iPad users to install
 * the application to their home screen as a standalone app.
 */
@Component({
  selector: 'app-ios-install-modal',
  standalone: true,
  imports: [CommonModule, ModalComponent],
  template: `
    <app-modal
      [isOpen]="isOpen()"
      title="تثبيت تطبيق يونس على الشاشة الرئيسية (iOS)"
      size="md"
      [hasFooter]="true"
      (closed)="closed.emit()"
    >
      <div class="space-y-4 text-[#F4EFF8] text-xs sm:text-sm select-none" dir="rtl">
        <!-- App Header Snapshot -->
        <div class="flex items-center gap-3 p-3 rounded-xl bg-[#1C1426] border border-[#453157]">
          <img
            src="icons/icon-96x96.png"
            alt="أيقونة يونس"
            class="w-12 h-12 rounded-xl border border-[#F2BE45]/60 shadow-md flex-shrink-0"
          />
          <div>
            <h3 class="font-bold text-sm text-[#F4EFF8]">يونس للعطور ومستحضرات التجميل</h3>
            <p class="text-[11px] text-[#D99B32] font-mono">YOUNES POS PWA</p>
          </div>
        </div>

        <p class="text-[#B9AFC2] leading-relaxed">
          يمكنك تشغيل هذا النظام كتطبيق مستقل على جهازك بدون أشرطة متصفح Safari عبر الخطوات التالية:
        </p>

        <!-- Step 1 -->
        <div class="flex items-start gap-3 p-3 rounded-xl bg-[#1C1426]/70 border border-[#453157]/60">
          <div class="w-7 h-7 rounded-lg bg-[#30213D] border border-[#F2BE45] text-[#F2BE45] font-black flex items-center justify-center flex-shrink-0 text-xs">
            1
          </div>
          <div class="space-y-1">
            <p class="font-bold text-[#F4EFF8] flex items-center gap-1.5">
              <span>اضغط على زر المشاركة</span>
              <span class="inline-flex items-center justify-center p-1 rounded bg-[#30213D] text-[#F2BE45]">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
              </span>
            </p>
            <p class="text-[11px] text-[#B9AFC2]">في شريط أدوات Safari بالأسفل (أو بالأعلى على أجهزة iPad).</p>
          </div>
        </div>

        <!-- Step 2 -->
        <div class="flex items-start gap-3 p-3 rounded-xl bg-[#1C1426]/70 border border-[#453157]/60">
          <div class="w-7 h-7 rounded-lg bg-[#30213D] border border-[#F2BE45] text-[#F2BE45] font-black flex items-center justify-center flex-shrink-0 text-xs">
            2
          </div>
          <div class="space-y-1">
            <p class="font-bold text-[#F4EFF8] flex items-center gap-1.5">
              <span>اختر "إضافة إلى الصفحة الرئيسية"</span>
              <span class="text-[11px] font-mono text-[#D99B32]">(Add to Home Screen)</span>
            </p>
            <p class="text-[11px] text-[#B9AFC2]">مرر قائمة الخيارات لأسفل حتى تجد أيقونة المربع وعلامة (+).</p>
          </div>
        </div>

        <!-- Step 3 -->
        <div class="flex items-start gap-3 p-3 rounded-xl bg-[#1C1426]/70 border border-[#453157]/60">
          <div class="w-7 h-7 rounded-lg bg-[#30213D] border border-[#F2BE45] text-[#F2BE45] font-black flex items-center justify-center flex-shrink-0 text-xs">
            3
          </div>
          <div class="space-y-1">
            <p class="font-bold text-[#F4EFF8] flex items-center gap-1.5">
              <span>اضغط على كلمة "إضافة" (Add)</span>
            </p>
            <p class="text-[11px] text-[#B9AFC2]">في الزاوية العلوية للشاشة، وسيظهر التطبيق فوراً على شاشتك الرئيسية.</p>
          </div>
        </div>
      </div>

      <div modal-footer>
        <button
          type="button"
          (click)="closed.emit()"
          class="px-5 py-2.5 rounded-xl bg-[#F2BE45] hover:bg-[#D99B32] text-[#1C1426] text-xs font-bold transition-all shadow-md cursor-pointer"
        >
          حسناً، فهمت ذلك
        </button>
      </div>
    </app-modal>
  `
})
export class IosInstallModalComponent {
  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();
}
