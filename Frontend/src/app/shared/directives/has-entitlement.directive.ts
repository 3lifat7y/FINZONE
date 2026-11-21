import {
  Directive,
  Input,
  TemplateRef,
  ViewContainerRef,
  inject,
  effect
} from '@angular/core';
import { SubscriptionService } from '../../core/services/subscription.service';

/**
 * Structural directive (*hasEntitlement="'ai.invoice_ocr'")
 * Selectively renders DOM elements based on active store subscription capability.
 * Supports fallback templates via *hasEntitlement="'feature'; else lockedTemplate".
 */
@Directive({
  selector: '[hasEntitlement]',
  standalone: true
})
export class HasEntitlementDirective {
  private readonly templateRef = inject(TemplateRef<any>);
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly subscriptionService = inject(SubscriptionService);

  private featureCode: string | null = null;
  private fallbackTemplate: TemplateRef<any> | null = null;

  @Input() set hasEntitlement(code: string | null | undefined) {
    this.featureCode = code ?? null;
    this.updateView();
  }

  @Input() set hasEntitlementElse(templateRef: TemplateRef<any> | null) {
    this.fallbackTemplate = templateRef;
    this.updateView();
  }

  constructor() {
    effect(() => {
      // Re-evaluate whenever subscription signal updates
      this.subscriptionService.subscription();
      this.updateView();
    });
  }

  private updateView(): void {
    if (!this.featureCode) {
      this.renderTemplate(this.templateRef);
      return;
    }

    const isEntitled = this.subscriptionService.hasFeature(this.featureCode);

    if (isEntitled) {
      this.renderTemplate(this.templateRef);
    } else if (this.fallbackTemplate) {
      this.renderTemplate(this.fallbackTemplate);
    } else {
      this.viewContainer.clear();
    }
  }

  private renderTemplate(template: TemplateRef<any>): void {
    this.viewContainer.clear();
    this.viewContainer.createEmbeddedView(template);
  }
}
