import { Routes } from '@angular/router';
import { CustomersListComponent } from './customers-list.component';
import { CustomerDetailsComponent } from './customer-details.component';

export const CUSTOMERS_ROUTES: Routes = [
  {
    path: '',
    component: CustomersListComponent,
  },
  {
    path: ':id',
    component: CustomerDetailsComponent,
  },
];
