import { Routes } from '@angular/router';
import { SettingsOverviewComponent } from './settings-overview.component';
import { UserProfileEditComponent } from './user-profile-edit.component';
import { adminGuard } from '../../core/guards/section.guard';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    component: SettingsOverviewComponent,
  },
  {
    path: 'profile',
    component: UserProfileEditComponent,
  },
  {
    path: 'users',
    canActivate: [adminGuard],
    loadChildren: () => import('../users/users.routes').then((m) => m.USERS_ROUTES),
  },
  {
    path: 'pin',
    redirectTo: '',
  },
];
