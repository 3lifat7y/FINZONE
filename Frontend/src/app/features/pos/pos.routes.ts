import { Routes } from '@angular/router';
import { PosCashierRegisterComponent } from './pos-cashier-register.component';

export const POS_ROUTES: Routes = [
  {
    path: '',
    component: PosCashierRegisterComponent,
  },
  {
    path: ':draftId',
    component: PosCashierRegisterComponent,
  },
];
