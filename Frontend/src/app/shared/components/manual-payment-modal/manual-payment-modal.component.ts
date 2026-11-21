import { Component, input, output, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SubscriptionService } from '../../../core/services/subscription.service';
import { ManualPaymentConfigurationDto, PaymentTransactionDto } from '../../../core/models/subscription.models';

@Component({
  selector: 'app-manual-payment-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  template: `
    @if (isOpen()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
        <div class="relative w-full max-w-lg bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden animate-scale-up">
          <!-- Header -->
          <div class="flex items-center justify-between p-5 border-b border-border">
            <div>
              <h2 class="text-lg font-bold text-text-primary">سداد الاشتراك وتأكيد التحويل</h2>
              <p class="text-xs text-text-muted mt-0.5">اختر طريقة الدفع المناسبة وأرسل تفاصيل التحويل للمراجعة والتفعيل</p>
            </div>
            <button
              type="button"
              (click)="close.emit()"
              class="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-tertiary transition-colors"
            >
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body -->
          <div class="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            <!-- Method Tabs -->
            <div class="grid grid-cols-3 gap-2 p-1 bg-surface-tertiary rounded-xl border border-border">
              @for (method of methods(); track method.methodCode) {
                <button
                  type="button"
                  (click)="selectedMethod.set(method)"
                  class="py-2 px-3 text-xs font-bold rounded-lg transition-all text-center"
                  [ngClass]="{
                    'bg-surface text-text-primary shadow-sm': selectedMethod()?.methodCode === method.methodCode,
                    'text-text-secondary hover:text-text-primary': selectedMethod()?.methodCode !== method.methodCode
                  }"
                >
                  {{ method.methodCode === 'VodafoneCash' ? 'فودافون كاش' : method.methodCode === 'InstaPay' ? 'انستاباي' : 'واتساب' }}
                </button>
              }
            </div>

            @if (selectedMethod(); as currentMethod) {
              <!-- WhatsApp Direct Mode -->
              @if (currentMethod.methodCode === 'WhatsApp') {
                <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
                  <div class="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-500">
                    <svg class="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.312.045-.698.077-1.114-.055-.386-.123-.889-.283-1.528-.564-2.67-1.172-4.414-3.876-4.548-4.054-.133-.179-1.089-1.448-1.089-2.762s.69-1.959.934-2.228c.244-.269.533-.336.711-.336.178 0 .356.002.511.01.167.009.39-.064.611.467.222.533.755 1.844.822 1.977.067.133.111.289.022.467-.089.178-.133.289-.267.444-.133.156-.28.347-.399.467-.133.133-.272.278-.117.544.156.267.691 1.139 1.482 1.844 1.018.907 1.876 1.189 2.143 1.322.267.133.422.111.578-.067.156-.178.667-.778.844-1.044.178-.267.356-.222.6-.133.244.089 1.555.733 1.822.867.267.133.444.2.511.311.067.111.067.644-.077 1.049z"/>
                    </svg>
                  </div>
                  <div>
                    <h3 class="font-bold text-text-primary">تواصل مباشر عبر واتساب</h3>
                    <p class="text-xs text-text-secondary mt-1">{{ currentMethod.instructions }}</p>
                  </div>
                  <button
                    type="button"
                    (click)="openWhatsApp()"
                    class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 text-white hover:bg-emerald-500 transition-all shadow-md active:scale-95"
                  >
                    فتح محادثة واتساب للتفعيل الفوري
                  </button>
                </div>
              } @else {
                <!-- Transfer Details Box -->
                <div class="p-4 rounded-xl bg-surface-secondary border border-border space-y-2">
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-text-muted">الجهة المستلمة:</span>
                    <span class="font-bold text-text-primary">{{ currentMethod.accountName }}</span>
                  </div>
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-text-muted">بيانات التحويل (رقم المحفظة / IPA):</span>
                    <span class="font-mono font-bold text-primary text-sm select-all">{{ currentMethod.accountIdentifier }}</span>
                  </div>
                  @if (invoiceAmount() > 0) {
                    <div class="flex items-center justify-between text-xs pt-2 border-t border-border">
                      <span class="text-text-muted">المبلغ المطلوب سداده:</span>
                      <span class="font-mono font-bold text-text-primary">{{ invoiceAmount().toLocaleString('en-US') }} جنيه</span>
                    </div>
                  }
                  <p class="text-[11px] text-text-muted mt-2 pt-2 border-t border-border/50">{{ currentMethod.instructions }}</p>
                </div>

                <!-- Proof Submission Form -->
                <form (ngSubmit)="submitProof()" class="space-y-4">
                  <div>
                    <label class="block text-xs font-semibold text-text-secondary mb-1">
                      {{ currentMethod.methodCode === 'VodafoneCash' ? 'رقم هاتف المحفظة المحول منها' : 'عنوان الدفع أو رقم الحساب المحول منه' }}
                      <span class="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="senderIdentifier"
                      name="senderIdentifier"
                      required
                      placeholder="مثال: 01012345678 أو handle@instapay"
                      class="w-full px-3.5 py-2 rounded-xl bg-surface-tertiary border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary font-mono"
                    />
                  </div>

                  <div>
                    <label class="block text-xs font-semibold text-text-secondary mb-1">
                      رقم العملية المرجعي من رسالة التحويل / التطبيق
                      <span class="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="externalReference"
                      name="externalReference"
                      required
                      placeholder="مثال: VF-981240182 أو رقم العملية البنكية"
                      class="w-full px-3.5 py-2 rounded-xl bg-surface-tertiary border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary font-mono"
                    />
                  </div>

                  <div>
                    <label class="block text-xs font-semibold text-text-secondary mb-1">
                      رابط صورة إيصال التحويل (Screenshot)
                      <span class="text-rose-500">*</span>
                    </label>
                    <input
                      type="url"
                      [(ngModel)]="proofAttachmentUrl"
                      name="proofAttachmentUrl"
                      required
                      placeholder="https://..."
                      class="w-full px-3.5 py-2 rounded-xl bg-surface-tertiary border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary font-mono"
                    />
                  </div>

                  <div>
                    <label class="block text-xs font-semibold text-text-secondary mb-1">
                      ملاحظات إضافية (اختياري)
                    </label>
                    <textarea
                      [(ngModel)]="submissionNotes"
                      name="submissionNotes"
                      rows="2"
                      placeholder="أي تفاصيل تساعد في مطابقة التحويل بسرعة..."
                      class="w-full px-3.5 py-2 rounded-xl bg-surface-tertiary border border-border text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary resize-none"
                    ></textarea>
                  </div>

                  @if (errorMessage()) {
                    <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
                      {{ errorMessage() }}
                    </div>
                  }

                  <button
                    type="submit"
                    [disabled]="isSubmitting() || !isFormValid()"
                    class="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-primary text-primary-contrast hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
                  >
                    @if (isSubmitting()) {
                      جاري إرسال الإثبات...
                    } @else {
                      تأكيد إرسال إثبات السداد للمراجعة
                    }
                  </button>
                </form>
              }
            }
          </div>
        </div>
      </div>
    }
  `
})
export class ManualPaymentModalComponent {
  private readonly subscriptionService = inject(SubscriptionService);

  isOpen = input<boolean>(false);
  methods = input<ManualPaymentConfigurationDto[]>([]);
  invoiceId = input<string>('');
  invoiceAmount = input<number>(0);
  planCode = input<string>('Starter');

  close = output<void>();
  proofSubmitted = output<PaymentTransactionDto>();

  selectedMethod = signal<ManualPaymentConfigurationDto | null>(null);
  senderIdentifier = '';
  externalReference = '';
  proofAttachmentUrl = '';
  submissionNotes = '';
  isSubmitting = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    if (this.methods().length > 0) {
      this.selectedMethod.set(this.methods()[0]);
    }
  }

  isFormValid(): boolean {
    return (
      this.senderIdentifier.trim().length > 0 &&
      this.externalReference.trim().length > 0 &&
      this.proofAttachmentUrl.trim().length > 0
    );
  }

  openWhatsApp(): void {
    this.subscriptionService.getWhatsAppInquiry(this.planCode()).subscribe({
      next: res => {
        window.open(res.deepLinkUrl, '_blank');
      },
      error: err => {
        this.errorMessage.set(err?.error?.detail || 'تعذر توليد رابط محادثة واتساب');
      }
    });
  }

  submitProof(): void {
    if (!this.isFormValid() || !this.selectedMethod() || !this.invoiceId()) return;

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    // 1. Initiate manual payment transaction
    this.subscriptionService.initiatePayment(this.invoiceId(), this.selectedMethod()!.methodCode).subscribe({
      next: txn => {
        // 2. Submit payment proof
        this.subscriptionService.submitPaymentProof(txn.transactionReference, {
          senderIdentifier: this.senderIdentifier.trim(),
          externalReference: this.externalReference.trim(),
          proofAttachmentUrl: this.proofAttachmentUrl.trim(),
          submissionNotes: this.submissionNotes.trim() || null
        }).subscribe({
          next: updatedTxn => {
            this.isSubmitting.set(false);
            this.proofSubmitted.emit(updatedTxn);
            this.close.emit();
          },
          error: err => {
            this.isSubmitting.set(false);
            this.errorMessage.set(err?.error?.detail || err?.message || 'فشل إرسال إثبات السداد');
          }
        });
      },
      error: err => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.detail || err?.message || 'فشل بدء عملية السداد');
      }
    });
  }
}
