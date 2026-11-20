import { Routes } from '@angular/router';
import { SalesHistoryListComponent } from './sales-history-list.component';
import { SalesInvoiceDetailsComponent } from './sales-invoice-details.component';
import { OutstandingInvoicesListComponent } from './outstanding-invoices-list.component';
import { OutstandingPaymentCollectionComponent } from './outstanding-payment-collection.component';

export const SALES_ROUTES: Routes = [
  {
    path: '',
    component: SalesHistoryListComponent,
  },
  {
    path: 'credit',
    children: [
      {
        path: '',
        component: OutstandingInvoicesListComponent,
      },
      {
        path: ':id/pay',
        component: OutstandingPaymentCollectionComponent,
      },
    ],
  },
  {
    path: ':id',
    component: SalesInvoiceDetailsComponent,
  },
];
