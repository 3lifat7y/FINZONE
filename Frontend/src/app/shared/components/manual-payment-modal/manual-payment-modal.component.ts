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
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#17191C]/65 backdrop-blur-[2px] animate-fade-in" dir="rtl">
        <div class="relative w-full max-w-lg bg-[#FFFFFF] dark:bg-[#1C1F23] border border-[#E2E8E3] dark:border-[#2D3339] rounded-[28px] shadow-2xl overflow-hidden animate-scale-up">
          <!-- Header -->
          <div class="flex items-center justify-between p-5 md:p-6 border-b border-[#E2E8E3] dark:border-[#2D3339] bg-[#F3F5F3]/50 dark:bg-[#17191C]/50">
            <div>
              <h2 class="text-lg font-bold text-[#111315] dark:text-[#F3F5F3]">سداد الاشتراك وتأكيد التحويل</h2>
              <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mt-0.5">اختر طريقة الدفع المناسبة وأرسل تفاصيل التحويل للمراجعة والتفعيل</p>
            </div>
            <button
              type="button"
              (click)="close.emit()"
              class="w-10 h-10 rounded-full flex items-center justify-center text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#111315] dark:hover:text-[#F3F5F3] hover:bg-[#E9EFEB] dark:hover:bg-[#2C3036] transition-colors"
              title="إغلاق"
            >
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Body -->
          <div class="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            <!-- Method Tabs -->
            <div class="grid grid-cols-3 gap-2 p-1.5 bg-[#E9EFEB] dark:bg-[#24272C] rounded-full border border-[#D0DCD2] dark:border-[#2D3339]">
              @for (method of methods(); track method.methodCode) {
                <button
                  type="button"
                  (click)="selectedMethod.set(method)"
                  class="py-2 px-3 text-xs font-bold rounded-full transition-all text-center"
                  [ngClass]="{
                    'bg-[#FFFFFF] dark:bg-[#17191C] text-[#111315] dark:text-[#F3F5F3] shadow-sm': selectedMethod()?.methodCode === method.methodCode,
                    'text-[#5A6860] dark:text-[#9BAAA0] hover:text-[#111315] dark:hover:text-[#F3F5F3]': selectedMethod()?.methodCode !== method.methodCode
                  }"
                >
                  {{ method.methodCode === 'VodafoneCash' ? 'المحفظة الإلكترونية' : method.methodCode === 'InstaPay' ? 'انستاباي' : 'واتساب' }}
                </button>
              }
            </div>

            @if (selectedMethod(); as currentMethod) {
              <!-- WhatsApp Direct Mode -->
              @if (currentMethod.methodCode === 'WhatsApp') {
                <div class="p-5 rounded-2xl bg-[#ECFDF5] dark:bg-[#064E3B]/20 border border-[#A7F3D0] dark:border-[#059669]/40 text-center space-y-3">
                  <div class="w-12 h-12 mx-auto rounded-full bg-[#10B981]/20 flex items-center justify-center text-[#10B981]">
                    <svg class="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.312.045-.698.077-1.114-.055-.386-.123-.889-.283-1.528-.564-2.67-1.172-4.414-3.876-4.548-4.054-.133-.179-1.089-1.448-1.089-2.762s.69-1.959.934-2.228c.244-.269.533-.336.711-.336.178 0 .356.002.511.01.167.009.39-.064.611.467.222.533.755 1.844.822 1.977.067.133.111.289.022.467-.089.178-.133.289-.267.444-.133.156-.28.347-.399.467-.133.133-.272.278-.117.544.156.267.691 1.139 1.482 1.844 1.018.907 1.876 1.189 2.143 1.322.267.133.422.111.578-.067.156-.178.667-.778.844-1.044.178-.267.356-.222.6-.133.244.089 1.555.733 1.822.867.267.133.444.2.511.311.067.111.067.644-.077 1.049z"/>
                    </svg>
                  </div>
                  <div>
                    <h3 class="font-bold text-[#111315] dark:text-[#F3F5F3]">تواصل مباشر عبر واتساب</h3>
                    <p class="text-xs text-[#5A6860] dark:text-[#9BAAA0] mt-1">{{ currentMethod.instructions }}</p>
                  </div>
                  <button
                    type="button"
                    (click)="openWhatsApp()"
                    class="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-full font-bold text-xs bg-[#10B981] text-white hover:bg-[#059669] transition-all shadow-md active:scale-95"
                  >
                    فتح محادثة واتساب للتفعيل الفوري
                  </button>
                </div>
              } @else {
                <!-- Transfer Details Box -->
                <div class="p-4 rounded-2xl bg-[#F3F5F3] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] space-y-2">
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">الجهة المستلمة:</span>
                    <span class="font-bold text-[#111315] dark:text-[#F3F5F3]">{{ currentMethod.accountName }}</span>
                  </div>
                  <div class="flex items-center justify-between text-xs">
                    <span class="text-[#5A6860] dark:text-[#9BAAA0]">بيانات التحويل (رقم المحفظة / IPA):</span>
                    <span class="font-mono font-bold text-[#111315] dark:text-[#E9FF78] text-sm select-all bg-[#E9EFEB] dark:bg-[#1C1F23] px-2.5 py-0.5 rounded-lg border border-[#D0DCD2] dark:border-[#2D3339]">{{ currentMethod.accountIdentifier }}</span>
                  </div>
                  @if (invoiceAmount() > 0) {
                    <div class="flex items-center justify-between text-xs pt-2 border-t border-[#D0DCD2] dark:border-[#2D3339]">
                      <span class="text-[#5A6860] dark:text-[#9BAAA0]">المبلغ المطلوب سداده:</span>
                      <span class="font-mono font-bold text-[#111315] dark:text-[#F3F5F3]">{{ invoiceAmount().toLocaleString('en-US') }} جنيه</span>
                    </div>
                  }
                  <p class="text-[11px] text-[#5A6860] dark:text-[#9BAAA0] mt-2 pt-2 border-t border-[#D0DCD2]/50 dark:border-[#2D3339]/50">{{ currentMethod.instructions }}</p>
                </div>

                <!-- Proof Submission Form -->
                <form (ngSubmit)="submitProof()" class="space-y-4">
                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
                      {{ currentMethod.methodCode === 'VodafoneCash' ? 'رقم هاتف المحفظة المحول منها' : 'عنوان الدفع أو رقم الحساب المحول منه' }}
                      <span class="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="senderIdentifier"
                      name="senderIdentifier"
                      required
                      placeholder="مثال: 01012345678 أو handle@instapay"
                      class="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F3] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] text-sm text-[#111315] dark:text-[#F3F5F3] placeholder-[#8B9690] focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] font-mono transition-colors"
                    />
                  </div>

                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
                      رقم العملية المرجعي من رسالة التحويل / التطبيق
                      <span class="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="text"
                      [(ngModel)]="externalReference"
                      name="externalReference"
                      required
                      placeholder="مثال: VF-981240182 أو رقم العملية البنكية"
                      class="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F3] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] text-sm text-[#111315] dark:text-[#F3F5F3] placeholder-[#8B9690] focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] font-mono transition-colors"
                    />
                  </div>

                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
                      رابط صورة إيصال التحويل (Screenshot)
                      <span class="text-[#EF4444]">*</span>
                    </label>
                    <input
                      type="url"
                      [(ngModel)]="proofAttachmentUrl"
                      name="proofAttachmentUrl"
                      required
                      placeholder="https://..."
                      class="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F3] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] text-sm text-[#111315] dark:text-[#F3F5F3] placeholder-[#8B9690] focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] font-mono transition-colors"
                    />
                  </div>

                  <div>
                    <label class="block text-xs font-bold text-[#111315] dark:text-[#F3F5F3] mb-1.5">
                      ملاحظات إضافية (اختياري)
                    </label>
                    <textarea
                      [(ngModel)]="submissionNotes"
                      name="submissionNotes"
                      rows="2"
                      placeholder="أي تفاصيل تساعد في مطابقة التحويل بسرعة..."
                      class="w-full px-4 py-2.5 rounded-xl bg-[#F3F5F3] dark:bg-[#121417] border border-[#D0DCD2] dark:border-[#2D3339] text-sm text-[#111315] dark:text-[#F3F5F3] placeholder-[#8B9690] focus:outline-none focus:border-[#17191C] dark:focus:border-[#E9FF78] resize-none transition-colors"
                    ></textarea>
                  </div>

                  @if (errorMessage()) {
                    <div class="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] dark:border-[#EF4444]/40 text-[#991B1B] dark:text-[#FCA5A5] text-xs">
                      {{ errorMessage() }}
                    </div>
                  }

                  <button
                    type="submit"
                    [disabled]="isSubmitting() || !isFormValid()"
                    class="w-full h-11 px-5 rounded-full font-bold text-sm bg-[#E9FF78] text-[#111315] hover:bg-[#D7EE58] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md flex items-center justify-center"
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
