import { Routes } from '@angular/router';
import { InventoryListComponent } from './inventory-list.component';
import { ProductStockDetailsComponent } from './product-stock-details.component';

export const INVENTORY_ROUTES: Routes = [
  {
    path: '',
    component: InventoryListComponent,
  },
  {
    path: ':productId',
    component: ProductStockDetailsComponent,
  },
];
