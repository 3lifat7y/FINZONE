import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NotificationContainerComponent } from './shared/components/notification/notification-container.component';
import { ConfirmationDialogComponent } from './shared/components/confirmation-dialog/confirmation-dialog.component';
import { InputDialogComponent } from './shared/components/input-dialog/input-dialog.component';

/**
 * Root Application Component
 * Hosts the global RouterOutlet, unified Notification Container,
 * Confirmation Dialog host, and Input Dialog host across all routes.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    NotificationContainerComponent,
    ConfirmationDialogComponent,
    InputDialogComponent
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss'
})
export class AppComponent {
  readonly title = 'Younes Perfumes & Cosmetics POS';
}
