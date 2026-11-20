import { Routes } from '@angular/router';
import { ProductsListComponent } from './products-list.component';
import { ProductCreateComponent } from './product-create.component';
import { ProductDetailsComponent } from './product-details.component';
import { ProductEditComponent } from './product-edit.component';

export const PRODUCTS_ROUTES: Routes = [
  {
    path: '',
    component: ProductsListComponent,
  },
  {
    path: 'create',
    component: ProductCreateComponent,
  },
  {
    path: ':id',
    component: ProductDetailsComponent,
  },
  {
    path: ':id/edit',
    component: ProductEditComponent,
  },
];
