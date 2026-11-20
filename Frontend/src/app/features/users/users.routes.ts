import { Routes } from '@angular/router';
import { UsersManagementComponent } from './users-management.component';
import { UserCreateComponent } from './user-create.component';
import { UserEditComponent } from './user-edit.component';
import { UserPermissionsComponent } from './user-permissions.component';

export const USERS_ROUTES: Routes = [
  {
    path: '',
    component: UsersManagementComponent,
  },
  {
    path: 'create',
    component: UserCreateComponent,
  },
  {
    path: ':id/edit',
    component: UserEditComponent,
  },
  {
    path: ':id/permissions',
    component: UserPermissionsComponent,
  },
];
