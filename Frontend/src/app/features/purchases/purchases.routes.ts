import { Routes } from '@angular/router';
import { PurchasesListComponent } from './purchases-list.component';
import { PurchaseCreateEditDraftComponent } from './purchase-create-edit-draft.component';
import { PurchaseDetailsComponent } from './purchase-details.component';
import { purchaseDraftDeactivateGuard } from '../../core/guards/purchase-draft-deactivate.guard';

export const PURCHASES_ROUTES: Routes = [
  {
    path: '',
    component: PurchasesListComponent,
  },
  {
    path: 'create',
    component: PurchaseCreateEditDraftComponent,
    canDeactivate: [purchaseDraftDeactivateGuard],
  },
  {
    path: ':id',
    component: PurchaseDetailsComponent,
  },
  {
    path: ':id/edit',
    component: PurchaseCreateEditDraftComponent,
    canDeactivate: [purchaseDraftDeactivateGuard],
  },
];
