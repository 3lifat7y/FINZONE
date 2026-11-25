import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IndustryContextService } from '../../core/services/industry-context.service';

export interface IndustryModuleRouteData {
  title: string;
  subtitle: string;
  icon: string;
  phaseNote: string;
  features: string[];
  primaryActionLabel?: string;
  primaryActionRoute?: string;
}

/**
 * Specialized Industry Module Landing Workspace (Phase 01 Navigation Shell)
 * Provides dedicated, industry-guarded routes for specialized vertical sections
 * prepared for deep CRUD & Domain expansion in Phases 02–04.
 */
@Component({
  selector: 'app-industry-module-hub',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="max-w-4xl mx-auto space-y-6 select-none" dir="rtl">
      <div class="p-6 rounded-2xl bg-white dark:bg-[#1C1F23] border border-[#D0DCD2] dark:border-[#2D3339] shadow-sm space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAEFEA] dark:border-[#2D3339] pb-4">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-2xl bg-[#F3F5F3] dark:bg-[#25292E] border border-[#D0DCD2] dark:border-[#2D3339] flex items-center justify-center text-2xl">
              {{ data.icon }}
            </div>
            <div>
              <span class="text-[11px] font-bold text-amber-700 dark:text-[#E9FF78]">
                قسم مخصص لنشاط: {{ industryContext.industryNameAr() }}
              </span>
              <h1 class="text-xl font-extrabold text-[#111315] dark:text-white mt-0.5">
                {{ data.title }}
              </h1>
              <p class="text-xs sm:text-sm text-[#555E57] dark:text-[#9DA4A0] mt-0.5">
                {{ data.subtitle }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            @if (data.primaryActionRoute) {
              <a
                [routerLink]="data.primaryActionRoute"
                class="min-h-[40px] px-4 py-2 rounded-xl bg-[#E9FF78] hover:bg-[#d8f060] text-[#111315] text-xs sm:text-sm font-bold shadow-sm transition-colors inline-flex items-center gap-1.5"
              >
                <span>{{ data.primaryActionLabel || 'الانتقال للتنفيذ' }}</span>
              </a>
            }
            <a
              routerLink="/pos"
              class="min-h-[40px] px-4 py-2 rounded-xl bg-[#F3F5F3] dark:bg-[#25292E] hover:bg-[#E4ECE5] dark:hover:bg-[#2D3339] text-[#111315] dark:text-[#F3F5F3] text-xs sm:text-sm font-bold border border-[#D0DCD2] dark:border-[#2D3339] inline-flex items-center"
            >
              العودة لنقطة البيع
            </a>
          </div>
        </div>

        <div class="space-y-3">
          <h2 class="text-sm font-bold text-[#111315] dark:text-[#F3F5F3]">نطاق التشغيل المخطط لهذا القسم:</h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            @for (feat of data.features; track feat) {
              <div class="p-3 rounded-xl bg-[#F8FAF8] dark:bg-[#25292E]/70 border border-[#D0DCD2] dark:border-[#2D3339] text-xs font-semibold text-[#111315] dark:text-[#F3F5F3] flex items-center gap-2">
                <span class="text-emerald-600 dark:text-[#4ADE80] font-bold">✓</span>
                <span>{{ feat }}</span>
              </div>
            }
          </div>
        </div>

        <div class="p-3.5 rounded-xl bg-amber-50/70 dark:bg-[#25292E] border border-amber-200 dark:border-amber-800/50 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 flex-wrap">
          <span>{{ data.phaseNote }}</span>
          <a routerLink="/products" class="font-bold underline hover:text-amber-700 dark:hover:text-[#E9FF78]">
            فتح {{ industryContext.catalogTitle() }}
          </a>
        </div>
      </div>
    </div>
  `
})
export class IndustryModuleHubComponent {
  private readonly route = inject(ActivatedRoute);
  readonly industryContext = inject(IndustryContextService);

  readonly data: IndustryModuleRouteData = (this.route.snapshot.data as IndustryModuleRouteData) || {
    title: 'قسم تخصصي',
    subtitle: 'إدارة العمليات التخصصية للنشاط التجاري',
    icon: '🏪',
    phaseNote: 'تم تفعيل المسار والحماية الخاصة بهذا النشاط ضمن المرحلة الأولى.',
    features: []
  };
}
