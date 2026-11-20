import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificationContainerComponent } from '../notification/notification-container.component';

/**
 * Toast Container Host (Backward-Compatible Alias)
 * Proxies to NotificationContainerComponent.
 */
@Component({
  selector: 'app-toast-container',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, NotificationContainerComponent],
  template: `
    <app-notification-container />
  `
})
export class ToastContainerComponent {}
